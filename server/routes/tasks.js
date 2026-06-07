import { Router } from 'express';
import { nanoid } from 'nanoid';
import db from '../db.js';
import { enqueueUserTask, bus, TASK_EVT, LOG_EVT, registerAbort, abortTask, clearAbort, isAborted, trySseConnect, sseDisconnect } from '../queue.js';
import { runSearchTask } from '../workers/searchWorker.js';
import { tagTaskAds } from '../workers/llmTagger.js';
import { scrapeTaskLandings, domainOf } from '../workers/shopifyWorker.js';
import { getUserKey, getUserLLM } from './settings.js';
import { rebuildHeatForUser } from '../heatRebuild.js';

const router = Router();

// 提交任务  body: { name, keywords:[], country, active_status, media_type, per_keyword_limit, api_key }
router.post('/', (req, res) => {
  const {
    name,
    keywords,
    country = 'US',
    active_status = 'ACTIVE',
    media_type = 'ALL',
    per_keyword_limit = 60,
    api_key: bodyApiKey,
    auto_tag = false,
    llm_provider,
    llm_key: bodyLlmKey,
    gemini_key,
    auto_scrape_landing = false,
    source: bodySource,
  } = req.body || {};

  const SOURCE_MAP = {
    metapi:    { keyField: 'metapi_key',    label: 'metapi.io' },
    meta:      { keyField: 'meta_token',    label: 'Meta Ad Library (官方)' },
    searchapi: { keyField: 'searchapi_key', label: 'SearchApi.io' },
  };
  const source = SOURCE_MAP[bodySource] ? bodySource : 'searchapi';
  const { keyField, label: sourceLabel } = SOURCE_MAP[source];
  // 优先 user_settings,body 传的当兜底(支持旧前端 / 调试)
  const apiKey = getUserKey(req.user.id, keyField) || bodyApiKey;
  const llm = auto_tag ? (getUserLLM(req.user.id, llm_provider) || (bodyLlmKey || gemini_key ? { provider: llm_provider || 'gemini', key: bodyLlmKey || gemini_key } : null)) : null;

  if (!apiKey) {
    return res.status(400).json({ error: { code: 'MISSING_KEY', message: `请先在 Settings 配 ${sourceLabel} API Key` } });
  }
  if (auto_tag && !llm) {
    return res.status(400).json({ error: { code: 'MISSING_LLM_KEY', message: '勾选自动打标需要先在 Settings 配任一 LLM Key' } });
  }
  console.log(`[POST /api/tasks] user=${req.user.email} keywords=${(keywords || []).length} auto_tag=${auto_tag} llm=${llm?.provider || '-'}`);
  const kwList = Array.isArray(keywords)
    ? keywords.map((s) => String(s).trim()).filter(Boolean)
    : [];
  if (kwList.length === 0) {
    return res.status(400).json({ error: { code: 'NO_KEYWORDS', message: '至少一个关键词' } });
  }
  if (kwList.length > 200) {
    return res.status(400).json({ error: { code: 'TOO_MANY', message: '单任务最多 200 关键词' } });
  }

  const id = nanoid(12);
  const now = Date.now();
  db.prepare(`
    INSERT INTO tasks (id, user_id, name, keywords, country, active_status, media_type, per_keyword_limit, status, progress_total, created_at, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).run(
    id,
    req.user.id,
    name || `任务-${new Date(now).toISOString().slice(0, 16).replace('T', ' ')}`,
    JSON.stringify(kwList),
    country,
    active_status,
    media_type,
    Math.max(1, Math.min(500, Number(per_keyword_limit) || 60)),
    kwList.length,
    now,
    source,
  );

  registerAbort(id);
  enqueueUserTask(req.user.id, async () => {
    try {
      await runSearchTask(id, apiKey, source);
      if (isAborted(id)) throw new Error('aborted');
      if (auto_tag && llm) {
        await tagTaskAds({ taskId: id, provider: llm.provider, apiKey: llm.key, onlyMissing: true });
        if (isAborted(id)) throw new Error('aborted');
      }
      if (auto_scrape_landing) {
        await scrapeTaskLandings({ taskId: id });
      }
      // 重算 heat
      try { rebuildHeatForUser(req.user.id); } catch {}
    } catch (e) {
      const isAbort = e.message === 'aborted' || isAborted(id);
      db.prepare(`UPDATE tasks SET status=?, error=?, finished_at=? WHERE id=?`).run(
        isAbort ? 'failed' : 'failed',
        isAbort ? '用户中止' : (e.message || String(e)),
        Date.now(),
        id,
      );
      const row = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
      bus.emit(TASK_EVT, {
        id: row.id,
        status: row.status,
        progress_done: row.progress_done,
        progress_total: row.progress_total,
        ads_count: row.ads_count,
        ads_new: row.ads_new,
        error: row.error,
      });
    } finally {
      clearAbort(id);
    }
  });

  const task = db.prepare('SELECT * FROM tasks WHERE id=?').get(id);
  res.json(serialize(task));
});

// 列表(带打标/landing 进度)
router.get('/', (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const rows = db.prepare(`SELECT * FROM tasks WHERE user_id=? ORDER BY created_at DESC LIMIT ?`).all(req.user.id, limit);
  const enriched = rows.map((t) => ({ ...serialize(t), ...progressOf(t.id) }));
  res.json({ data: enriched });
});

// 详情
router.get('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });
  res.json({ ...serialize(row), ...progressOf(row.id) });
});

// 任务下的广告(分页)
router.get('/:id/ads', (req, res) => {
  const exists = db.prepare('SELECT id FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!exists) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const ads = db
    .prepare(`SELECT * FROM ads WHERE task_id=? ORDER BY updated_at DESC LIMIT ? OFFSET ?`)
    .all(req.params.id, limit, offset);
  const total = db.prepare('SELECT COUNT(*) AS n FROM ads WHERE task_id=?').get(req.params.id).n;
  res.json({ data: ads.map(adRowOut), total, offset, limit });
});

// 中止运行中的任务
router.post('/:id/cancel', (req, res) => {
  const exists = db.prepare('SELECT id FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!exists) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });
  const ok = abortTask(req.params.id);
  if (!ok) return res.status(404).json({ error: { code: 'NOT_RUNNING', message: '该任务未在运行' } });
  res.json({ ok: true, queued_abort: true });
});

// 删除任务 + 其下所有 ads(ad_tags 外键 CASCADE)
// 删除前先尝试中止;如果任务在跑,给 1s 让 worker 退出再删
router.delete('/:id', async (req, res) => {
  const exists = db.prepare('SELECT id, status FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!exists) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });

  if (exists.status === 'running' || exists.status === 'pending') {
    abortTask(req.params.id);
    await new Promise((r) => setTimeout(r, 1000));
  }

  const txn = db.transaction((id) => {
    const ads = db.prepare('SELECT ad_id FROM ads WHERE task_id=?').all(id);
    const adIds = ads.map((a) => a.ad_id);
    if (adIds.length > 0) {
      const placeholders = adIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM ad_tags WHERE ad_id IN (${placeholders})`).run(...adIds);
      db.prepare(`DELETE FROM ads WHERE ad_id IN (${placeholders})`).run(...adIds);
    }
    db.prepare('DELETE FROM tasks WHERE id=?').run(id);
    return { ads_deleted: adIds.length };
  });
  const r = txn(req.params.id);
  res.json({ ok: true, ...r });
});

// 对已存在任务重新/补充打标
router.post('/:id/retag', (req, res) => {
  const { llm_provider, llm_key: bodyKey, gemini_key, only_missing = true } = req.body || {};
  const llm = getUserLLM(req.user.id, llm_provider) || ((bodyKey || gemini_key) ? { provider: llm_provider || 'gemini', key: bodyKey || gemini_key } : null);
  if (!llm) {
    return res.status(400).json({ error: { code: 'MISSING_LLM_KEY', message: '请先在 Settings 配任一 LLM Key' } });
  }
  const exists = db.prepare('SELECT id FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!exists) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });

  enqueueUserTask(req.user.id, async () => {
    try {
      await tagTaskAds({ taskId: req.params.id, provider: llm.provider, apiKey: llm.key, onlyMissing: !!only_missing });
      try { rebuildHeatForUser(req.user.id); } catch {}
    } catch (e) {
      const { bus: b, LOG_EVT: L } = await import('../queue.js');
      b.emit(L, { id: req.params.id, msg: `retag 失败: ${e.message}`, level: 'error', ts: Date.now() });
    }
  });

  res.json({ ok: true, queued: true });
});

// 对已存在任务触发落地页(Shopify)抓取
router.post('/:id/scrape-landings', (req, res) => {
  const { force = false } = req.body || {};
  const exists = db.prepare('SELECT id FROM tasks WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!exists) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'task not found' } });

  enqueueUserTask(req.user.id, async () => {
    try {
      await scrapeTaskLandings({ taskId: req.params.id, force: !!force });
      try { rebuildHeatForUser(req.user.id); } catch {}
    } catch (e) {
      const { bus: b, LOG_EVT: L } = await import('../queue.js');
      b.emit(L, { id: req.params.id, msg: `落地页抓取失败: ${e.message}`, level: 'error', ts: Date.now() });
    }
  });

  res.json({ ok: true, queued: true });
});

// SSE 进度推送(订阅 task:update 和 task:log)
router.get('/:id/stream', (req, res) => {
  const taskId = req.params.id;
  if (!trySseConnect(req.user.id)) {
    return res.status(429).json({ error: { code: 'SSE_LIMIT', message: '同时打开的实时连接太多,关闭一些 tab 再试' } });
  }
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  let closed = false;
  // 幂等清理:无论是客户端断开、终态结束、还是 write 失败,都只跑一次
  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(ping);
    bus.off(TASK_EVT, onTask);
    bus.off(LOG_EVT, onLog);
    sseDisconnect(req.user.id);
    try { res.end(); } catch { /* already ended */ }
  };
  // 安全写:连接已关 / write-after-end 不再抛未捕获异常拖垮进程
  const safeWrite = (chunk) => {
    if (closed || res.writableEnded) return;
    try { res.write(chunk); } catch { cleanup(); }
  };

  const snapshot = db.prepare('SELECT * FROM tasks WHERE id=? AND user_id=?').get(taskId, req.user.id);
  if (!snapshot) {
    res.write(`event: error\ndata: ${JSON.stringify({ msg: 'task not found' })}\n\n`);
    return res.end();
  }

  const onTask = (p) => {
    if (p.id !== taskId) return;
    safeWrite(`event: progress\ndata: ${JSON.stringify(p)}\n\n`);
    if (p.status === 'done' || p.status === 'failed') {
      // 让客户端能收到末状态再断,然后幂等清理
      setTimeout(cleanup, 50);
    }
  };
  const onLog = (p) => {
    if (p.id !== taskId) return;
    safeWrite(`event: log\ndata: ${JSON.stringify(p)}\n\n`);
  };

  bus.on(TASK_EVT, onTask);
  bus.on(LOG_EVT, onLog);

  const ping = setInterval(() => safeWrite(': ping\n\n'), 25_000);
  res.write(`event: snapshot\ndata: ${JSON.stringify(serialize(snapshot))}\n\n`);
  req.on('close', cleanup);
});

function progressOf(taskId) {
  const ad = db.prepare('SELECT COUNT(*) AS n FROM ads WHERE task_id=?').get(taskId).n;
  const tagged = db.prepare(`
    SELECT COUNT(*) AS n FROM ad_tags WHERE ad_id IN (SELECT ad_id FROM ads WHERE task_id=?)
  `).get(taskId).n;

  const linkRows = db.prepare('SELECT DISTINCT link_url FROM ads WHERE task_id=? AND link_url IS NOT NULL').all(taskId);
  const domains = Array.from(new Set(linkRows.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingScraped = 0;
  if (domains.length > 0) {
    const placeholders = domains.map(() => '?').join(',');
    landingScraped = db.prepare(`SELECT COUNT(*) AS n FROM landing_pages WHERE domain IN (${placeholders})`).get(...domains).n;
  }
  return {
    tag_progress: { done: tagged, total: ad },
    landing_progress: { done: landingScraped, total: domains.length },
  };
}

function serialize(t) {
  return {
    id: t.id,
    name: t.name,
    keywords: safeJSON(t.keywords, []),
    country: t.country,
    active_status: t.active_status,
    media_type: t.media_type,
    per_keyword_limit: t.per_keyword_limit,
    status: t.status,
    progress_done: t.progress_done,
    progress_total: t.progress_total,
    ads_count: t.ads_count,
    ads_new: t.ads_new,
    error: t.error,
    created_at: t.created_at,
    started_at: t.started_at,
    finished_at: t.finished_at,
    source: t.source || 'searchapi',
  };
}

function adRowOut(a) {
  return {
    ad_id: a.ad_id,
    task_id: a.task_id,
    keyword: a.keyword,
    page_id: a.page_id,
    page_name: a.page_name,
    link_url: a.link_url,
    image_url: a.image_url,
    video_url: a.video_url,
    display_format: a.display_format,
    cta_text: a.cta_text,
    cta_type: a.cta_type,
    is_active: !!a.is_active,
    is_video: !!a.is_video,
    total_active_seconds: a.total_active_seconds,
    delivery_start_time: a.delivery_start_time,
    delivery_stop_time: a.delivery_stop_time,
    publisher_platforms: safeJSON(a.publisher_platforms, []),
    countries: safeJSON(a.countries, []),
    body_text: a.body_text,
  };
}

function safeJSON(s, def) {
  if (!s) return def;
  try {
    return JSON.parse(s);
  } catch {
    return def;
  }
}

export default router;
