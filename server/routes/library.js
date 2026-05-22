import { Router } from 'express';
import { nanoid } from 'nanoid';
import db from '../db.js';
import { domainOf, productHandleOf } from '../workers/shopifyWorker.js';
import { computeHeat, buildPageStats } from '../heatScore.js';
import { ALLOWED_CATEGORIES } from '../llm/prompts.js';
import { analyzeAd, getCachedAnalysis } from '../workers/analyzer.js';
import { suggestKeywords } from '../workers/keywordSuggester.js';
import { getUserLLM } from './settings.js';

const router = Router();

// 把 conditions 对象编译成 WHERE 子句 + 参数。user_id 必传(隔离)
function compileConditions(c = {}, userId) {
  const where = [];
  const args = [];

  // 用户隔离
  if (userId) {
    where.push('a.user_id = ?');
    args.push(userId);
  }

  if (typeof c.is_active === 'boolean') {
    where.push('a.is_active = ?');
    args.push(c.is_active ? 1 : 0);
  }
  if (typeof c.is_video === 'boolean') {
    where.push('a.is_video = ?');
    args.push(c.is_video ? 1 : 0);
  }
  if (typeof c.total_active_seconds_gte === 'number') {
    where.push('COALESCE(a.total_active_seconds, 0) >= ?');
    args.push(c.total_active_seconds_gte);
  }
  if (typeof c.total_active_seconds_lte === 'number') {
    where.push('COALESCE(a.total_active_seconds, 0) <= ?');
    args.push(c.total_active_seconds_lte);
  }
  // 如果广告已停,要求 stop_time >= now - N 天;is_active=1 的不受此约束
  if (typeof c.stopped_within_days_gte === 'number') {
    const cutoff = new Date(Date.now() - c.stopped_within_days_gte * 86400_000).toISOString().slice(0, 10);
    where.push('(a.is_active = 1 OR a.delivery_stop_time IS NULL OR a.delivery_stop_time >= ?)');
    args.push(cutoff);
  }
  if (c.has_landing_url) {
    where.push("a.link_url IS NOT NULL AND a.link_url <> ''");
  }
  if (c.country) {
    where.push("a.countries LIKE ?");
    args.push(`%"${c.country}"%`);
  }
  if (c.keyword) {
    where.push('a.keyword = ?');
    args.push(c.keyword);
  }
  if (c.task_id) {
    where.push('a.task_id = ?');
    args.push(c.task_id);
  }
  if (c.q) {
    where.push('(a.page_name LIKE ? OR a.body_text LIKE ?)');
    args.push(`%${c.q}%`, `%${c.q}%`);
  }
  if (Array.isArray(c.category) && c.category.length > 0) {
    where.push(`t.category IN (${c.category.map(() => '?').join(',')})`);
    args.push(...c.category.map(String));
  }
  if (Array.isArray(c.creative_type) && c.creative_type.length > 0) {
    where.push(`t.creative_type IN (${c.creative_type.map(() => '?').join(',')})`);
    args.push(...c.creative_type.map(String));
  }
  if (Array.isArray(c.price_range) && c.price_range.length > 0) {
    where.push(`t.price_range IN (${c.price_range.map(() => '?').join(',')})`);
    args.push(...c.price_range.map(String));
  }
  if (c.has_tags === true) where.push('t.ad_id IS NOT NULL');
  if (c.has_tags === false) where.push('t.ad_id IS NULL');
  if (Array.isArray(c.ad_ids) && c.ad_ids.length > 0) {
    where.push(`a.ad_id IN (${c.ad_ids.map(() => '?').join(',')})`);
    args.push(...c.ad_ids.map(String));
  }

  // 注:platform 等 landing 筛选不在 SQL 里做(没冗余 domain 列),
  // 由 routes 层在内存里 post-filter。详情在 listAds handler。
  return { where, args };
}

const ALLOWED_SORT = new Set(['total_active_seconds', 'updated_at', 'created_at', 'delivery_start_time', 'heat_score']);

function compileSort(sortBy) {
  if (!sortBy) return 'a.updated_at DESC';
  const [field, dir] = String(sortBy).split(':');
  const f = ALLOWED_SORT.has(field) ? field : 'updated_at';
  const d = String(dir || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return `a.${f} ${d} NULLS LAST`;
}

// 把 page 统计算所需的字段一次性拿出来(任务级或全库),给每行附 _product_handle
function loadPageStats(taskId, userId) {
  const rows = taskId
    ? db.prepare('SELECT page_id, total_active_seconds, image_url, video_url, keyword, link_url FROM ads WHERE task_id = ? AND user_id = ?').all(taskId, userId)
    : db.prepare('SELECT page_id, total_active_seconds, image_url, video_url, keyword, link_url FROM ads WHERE user_id = ?').all(userId);
  for (const r of rows) r._product_handle = productHandleOf(r.link_url);
  return buildPageStats(rows);
}

router.get('/ads', (req, res) => {
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 60));

  const conditions = {
    is_active: req.query.is_active === 'true' ? true : req.query.is_active === 'false' ? false : undefined,
    is_video: req.query.is_video === 'true' ? true : req.query.is_video === 'false' ? false : undefined,
    total_active_seconds_gte: req.query.tas_gte ? Number(req.query.tas_gte) : undefined,
    total_active_seconds_lte: req.query.tas_lte ? Number(req.query.tas_lte) : undefined,
    stopped_within_days_gte: req.query.stopped_within_days ? Number(req.query.stopped_within_days) : undefined,
    has_landing_url: req.query.has_landing_url === 'true' ? true : undefined,
    country: req.query.country || undefined,
    keyword: req.query.keyword || undefined,
    task_id: req.query.task_id || undefined,
    q: req.query.q || undefined,
    category: req.query.category ? String(req.query.category).split(',').filter(Boolean) : undefined,
    creative_type: req.query.creative_type ? String(req.query.creative_type).split(',').filter(Boolean) : undefined,
    price_range: req.query.price_range ? String(req.query.price_range).split(',').filter(Boolean) : undefined,
    has_tags:
      req.query.has_tags === 'true' ? true : req.query.has_tags === 'false' ? false : undefined,
    ad_ids: req.query.ad_ids
      ? String(req.query.ad_ids).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined,
  };

  // landing 维度的筛选(应用层做)
  const platformFilter = req.query.platform
    ? String(req.query.platform).split(',').filter(Boolean)
    : null;
  const newWindowDays = req.query.new_window_days ? Number(req.query.new_window_days) : null;
  const newCountGte = req.query.new_count_gte ? Number(req.query.new_count_gte) : null;

  // heat 维度
  const heatGte = req.query.heat_gte ? Number(req.query.heat_gte) : null;
  const heatLevels = req.query.heat_level
    ? String(req.query.heat_level).split(',').filter(Boolean)
    : null;

  let sortByRaw = String(req.query.sort_by || '');
  // 旧前端可能传 'heat:desc',改成 'heat_score:desc' 走 SQL 列排序
  if (sortByRaw.startsWith('heat:')) sortByRaw = sortByRaw.replace(/^heat:/, 'heat_score:');
  if (sortByRaw === 'heat') sortByRaw = 'heat_score:desc';
  const sortByHeat = false;  // 不再走 post-sort

  const { where, args } = compileConditions(conditions, req.user.id);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const orderBy = compileSort(sortByRaw);

  // 没有 landing/heat 筛选/排序时走简单分页;有的话先全取(走 limit/offset 不准),取 cap=2000 内 post-filter
  const needsPostFilter = !!platformFilter || newCountGte !== null || heatGte !== null || heatLevels !== null || sortByHeat;
  const fetchLimit = needsPostFilter ? 2000 : limit;
  const fetchOffset = needsPostFilter ? 0 : offset;

  const rows = db
    .prepare(`
      SELECT a.*,
             t.category, t.creative_type, t.selling_point, t.price_range, t.confidence,
             t.llm_provider, t.llm_model, t.llm_at
      FROM ads a
      LEFT JOIN ad_tags t ON t.ad_id = a.ad_id
      ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `)
    .all(...args, fetchLimit, fetchOffset);

  // 批量补 landing
  const domains = Array.from(
    new Set(rows.map((r) => domainOf(r.link_url)).filter(Boolean)),
  );
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const placeholders = domains.map(() => '?').join(',');
    const lps = db
      .prepare(`SELECT * FROM landing_pages WHERE domain IN (${placeholders})`)
      .all(...domains);
    landingByDomain = new Map(lps.map((l) => [l.domain, l]));
  }

  // 算 page 统计(用于 heat S4),范围:筛选了 task_id 就只算该任务,否则全库
  const pageStats = loadPageStats(conditions.task_id, req.user.id);

  let enriched = rows.map((r) => {
    const d = domainOf(r.link_url);
    const landing = d ? landingByDomain.get(d) || null : null;
    if (landing && landing.products_map && !landing._products_map) {
      try {
        landing._products_map = JSON.parse(landing.products_map);
      } catch {
        landing._products_map = {};
      }
    }
    const adWithHandle = { ...r, _product_handle: productHandleOf(r.link_url) };
    const pageStat = r.page_id ? pageStats.get(r.page_id) : null;
    const heat = computeHeat({ ad: adWithHandle, landing, pageStat });
    return { row: r, landing, heat };
  });

  // 应用层 post-filter
  if (platformFilter) {
    enriched = enriched.filter((e) =>
      e.landing && e.landing.platform && platformFilter.includes(e.landing.platform),
    );
  }
  if (newCountGte !== null && newWindowDays) {
    const col = newWindowDays >= 90 ? 'new_90d' : newWindowDays >= 30 ? 'new_30d' : 'new_7d';
    enriched = enriched.filter((e) => (e.landing?.[col] || 0) >= newCountGte);
  }
  if (heatGte !== null) {
    enriched = enriched.filter((e) => e.heat.score >= heatGte);
  }
  if (heatLevels) {
    enriched = enriched.filter((e) => heatLevels.includes(e.heat.level));
  }
  if (sortByHeat) {
    const dir = sortByRaw.endsWith(':asc') ? 1 : -1;
    enriched.sort((a, b) => dir * (a.heat.score - b.heat.score));
  }

  const total = needsPostFilter
    ? enriched.length
    : db
        .prepare(`
          SELECT COUNT(*) AS n FROM ads a
          LEFT JOIN ad_tags t ON t.ad_id = a.ad_id
          ${whereSql}
        `)
        .get(...args).n;

  const slice = needsPostFilter ? enriched.slice(offset, offset + limit) : enriched;

  res.json({
    data: slice.map(({ row, landing, heat }) => adRowOut(row, landing, heat)),
    total,
    offset,
    limit,
  });
});

router.get('/presets', (req, res) => {
  const rows = db.prepare('SELECT * FROM filter_presets WHERE user_id=? ORDER BY is_builtin DESC, created_at ASC').all(req.user.id);
  res.json({
    data: rows.map((r) => ({
      id: r.id,
      name: r.name,
      is_builtin: !!r.is_builtin,
      conditions: JSON.parse(r.conditions),
      sort_by: r.sort_by,
      created_at: r.created_at,
      updated_at: r.updated_at,
    })),
  });
});

router.post('/presets', (req, res) => {
  const { name, conditions, sort_by } = req.body || {};
  if (!name || typeof conditions !== 'object') {
    return res.status(400).json({ error: { code: 'BAD_REQUEST', message: 'name + conditions 必填' } });
  }
  const id = `preset-${nanoid(8)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO filter_presets (id, user_id, name, is_builtin, conditions, sort_by, created_at, updated_at)
    VALUES (?, ?, ?, 0, ?, ?, ?, ?)
  `).run(id, req.user.id, String(name).slice(0, 60), JSON.stringify(conditions), sort_by || null, now, now);
  res.json({ id });
});

router.delete('/presets/:id', (req, res) => {
  const row = db.prepare('SELECT is_builtin FROM filter_presets WHERE id=? AND user_id=?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'preset not found' } });
  if (row.is_builtin) {
    return res.status(400).json({ error: { code: 'BUILTIN', message: '内置预设不能删除' } });
  }
  db.prepare('DELETE FROM filter_presets WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

// 暴露品类/创意/价格段的取值集合,前端做多选下拉
// LLM 关键词建议(基于库里高分广告)
router.post('/keyword-suggestions', async (req, res, next) => {
  try {
    const { llm_provider, llm_key: bodyKey } = req.body || {};
    const llm = getUserLLM(req.user.id, llm_provider) || (bodyKey ? { provider: llm_provider || 'gemini', key: bodyKey } : null);
    if (!llm) return res.status(400).json({ error: { code: 'MISSING_LLM_KEY', message: '请先在 Settings 配任一 LLM Key' } });
    const r = await suggestKeywords({ provider: llm.provider, apiKey: llm.key, userId: req.user.id });
    res.json(r);
  } catch (e) {
    next(e);
  }
});

function adBelongsToUser(adId, userId) {
  return !!db.prepare('SELECT 1 FROM ads WHERE ad_id=? AND user_id=?').get(adId, userId);
}

// 读取已缓存的深度分析(若有)
router.get('/ads/:id/analysis', (req, res) => {
  if (!adBelongsToUser(req.params.id, req.user.id)) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
  const r = getCachedAnalysis(req.params.id);
  if (!r) return res.status(404).json({ error: { code: 'NO_CACHE', message: '尚未分析' } });
  res.json(r);
});

// 触发深度分析(同步,返回 JSON 结果)
router.post('/ads/:id/analyze', async (req, res, next) => {
  try {
    if (!adBelongsToUser(req.params.id, req.user.id)) return res.status(404).json({ error: { code: 'NOT_FOUND' } });
    const { llm_provider, llm_key: bodyKey, force = false } = req.body || {};
    const llm = getUserLLM(req.user.id, llm_provider) || (bodyKey ? { provider: llm_provider || 'gemini', key: bodyKey } : null);
    if (!llm) return res.status(400).json({ error: { code: 'MISSING_LLM_KEY', message: '请先在 Settings 配任一 LLM Key' } });
    const r = await analyzeAd({ adId: req.params.id, provider: llm.provider, apiKey: llm.key, force });
    res.json(r);
  } catch (e) {
    if (e.message === 'ad not found') return res.status(404).json({ error: { code: 'NOT_FOUND', message: e.message } });
    next(e);
  }
});

// 导出选中广告为 Markdown 报告(含 heat / tag / landing / 深度分析)
router.post('/ads/export-md', (req, res) => {
  const ids = Array.isArray(req.body?.ad_ids) ? req.body.ad_ids.map(String).filter(Boolean) : [];
  if (ids.length === 0) return res.status(400).json({ error: { code: 'NO_IDS', message: '缺少 ad_ids' } });

  const ph = ids.map(() => '?').join(',');
  const ads = db.prepare(`
    SELECT a.*, t.category, t.creative_type, t.selling_point, t.price_range, t.confidence,
      an.analysis AS analysis_json
    FROM ads a
    LEFT JOIN ad_tags t ON t.ad_id = a.ad_id
    LEFT JOIN ad_analyses an ON an.ad_id = a.ad_id
    WHERE a.ad_id IN (${ph}) AND a.user_id=?
  `).all(...ids, req.user.id);

  const domains = Array.from(new Set(ads.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const ph2 = domains.map(() => '?').join(',');
    const lps = db.prepare(`SELECT * FROM landing_pages WHERE domain IN (${ph2})`).all(...domains);
    landingByDomain = new Map(lps.map((l) => [l.domain, l]));
  }

  const now = new Date();
  let md = `# 广告情报报告\n\n生成时间:${now.toLocaleString()}\n共 ${ads.length} 条广告\n\n---\n\n`;

  for (const ad of ads) {
    const landing = domainOf(ad.link_url) ? landingByDomain.get(domainOf(ad.link_url)) : null;
    let analysis = null;
    if (ad.analysis_json) {
      try { analysis = JSON.parse(ad.analysis_json); } catch {}
    }
    md += `## ${ad.page_name || '(unknown page)'} — 热度 ${ad.heat_score || '?'}\n\n`;
    md += `- 关键词:\`${ad.keyword || '-'}\`\n`;
    md += `- 状态:${ad.is_active ? '活跃' : '已停'} · ${ad.is_video ? '视频' : '图片'} · 投放 ${ad.total_active_seconds ? Math.floor(ad.total_active_seconds / 86400) + '天' : '?'}\n`;
    md += `- 落地页:${ad.link_url || '-'}\n`;
    if (ad.cta_text) md += `- CTA:${ad.cta_text}\n`;
    if (ad.body_text) md += `\n> ${ad.body_text.slice(0, 400).replace(/\n/g, '\n> ')}\n\n`;
    if (ad.category) {
      md += `**标签**:\`${ad.category}\` · \`${ad.creative_type}\` · \`${ad.price_range}\``;
      if (ad.selling_point && ad.selling_point !== 'unclear') md += ` · ${ad.selling_point}`;
      md += `\n\n`;
    }
    if (landing?.platform === 'shopify' && landing.product_count != null) {
      md += `**店铺**:Shopify · ${landing.product_count} SKU · $${landing.price_min}-${landing.price_max} (中位 $${landing.price_median?.toFixed(0)}) · 新品 ${landing.new_30d}/30d · 断货 ${((landing.oos_rate || 0) * 100).toFixed(0)}%\n\n`;
    }
    if (analysis) {
      md += `### 🧠 深度分析\n\n`;
      md += `**产品**(${analysis.product_assessment.selling_potential}潜力):${analysis.product_assessment.summary}\n\n`;
      md += `${analysis.product_assessment.reasoning}\n\n`;
      md += `**创意拆解**:\n`;
      md += `- 钩子:${analysis.creative_breakdown.hook}\n`;
      md += `- 价值主张:${analysis.creative_breakdown.value_prop}\n`;
      md += `- CTA:${analysis.creative_breakdown.cta_strength}\n\n`;
      if (analysis.creative_breakdown.what_works?.length) {
        md += `✅ 可借鉴:\n` + analysis.creative_breakdown.what_works.map((x) => `- ${x}`).join('\n') + '\n\n';
      }
      if (analysis.creative_breakdown.what_to_improve?.length) {
        md += `⚠️ 可改进:\n` + analysis.creative_breakdown.what_to_improve.map((x) => `- ${x}`).join('\n') + '\n\n';
      }
      md += `**店铺评估**(${analysis.store_assessment.maturity}):${analysis.store_assessment.specialization} · ${analysis.store_assessment.follow_worthy ? '⭐值得跟踪' : '不必跟'}\n\n`;
      md += `${analysis.store_assessment.notes}\n\n`;
      md += `**🎯 给你的机会** ${analysis.opportunity_for_you.should_copy ? '(建议借鉴)' : '(不建议跟)'}:\n\n`;
      md += `${analysis.opportunity_for_you.angle_to_differentiate}\n\n`;
      if (analysis.opportunity_for_you.next_steps?.length) {
        md += `下一步:\n` + analysis.opportunity_for_you.next_steps.map((x) => `- ${x}`).join('\n') + '\n\n';
      }
      if (analysis.red_flags?.length) {
        md += `🚩 红旗:\n` + analysis.red_flags.map((x) => `- ${x}`).join('\n') + '\n\n';
      }
    }
    md += `---\n\n`;
  }

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ad-spy-report-${Date.now()}.md"`);
  res.send(md);
});

// 按关键词清除该关键词召回的全部广告(级联 ad_tags / ad_analyses)
router.post('/ads/delete-by-keyword', (req, res) => {
  const kw = String(req.body?.keyword || '').trim();
  if (!kw) return res.status(400).json({ error: { code: 'NO_KEYWORD', message: '缺少 keyword' } });
  const txn = db.transaction(() => {
    const ads = db.prepare('SELECT ad_id FROM ads WHERE keyword=? AND user_id=?').all(kw, req.user.id);
    const adIds = ads.map((a) => a.ad_id);
    if (adIds.length === 0) return { ads_deleted: 0, tags_deleted: 0 };
    const placeholders = adIds.map(() => '?').join(',');
    const t = db.prepare(`DELETE FROM ad_tags WHERE ad_id IN (${placeholders})`).run(...adIds);
    const a = db.prepare(`DELETE FROM ads WHERE ad_id IN (${placeholders})`).run(...adIds);
    return { ads_deleted: a.changes, tags_deleted: t.changes };
  });
  res.json({ ok: true, keyword: kw, ...txn() });
});

// 批量删除广告(级联删 ad_tags)
router.post('/ads/delete-bulk', (req, res) => {
  const ids = Array.isArray(req.body?.ad_ids) ? req.body.ad_ids.map(String).filter(Boolean) : [];
  if (ids.length === 0) {
    return res.status(400).json({ error: { code: 'NO_IDS', message: '缺少 ad_ids' } });
  }
  const placeholders = ids.map(() => '?').join(',');
  const txn = db.transaction(() => {
    // 只删属于当前用户的
    const owned = db.prepare(`SELECT ad_id FROM ads WHERE ad_id IN (${placeholders}) AND user_id=?`).all(...ids, req.user.id);
    const ownedIds = owned.map((o) => o.ad_id);
    if (ownedIds.length === 0) return { tags_deleted: 0, ads_deleted: 0 };
    const ownedPh = ownedIds.map(() => '?').join(',');
    const t = db.prepare(`DELETE FROM ad_tags WHERE ad_id IN (${ownedPh})`).run(...ownedIds);
    const a = db.prepare(`DELETE FROM ads WHERE ad_id IN (${ownedPh})`).run(...ownedIds);
    return { tags_deleted: t.changes, ads_deleted: a.changes };
  });
  const r = txn();
  res.json({ ok: true, ...r });
});

// 清理打标:删除 category 不在固定清单里的旧打标(发散文本),让用户重打
router.post('/cleanup-divergent-tags', (req, res) => {
  const placeholders = ALLOWED_CATEGORIES.map(() => '?').join(',');
  const stats = db.prepare(`SELECT COUNT(*) AS n FROM ad_tags WHERE user_id=? AND category NOT IN (${placeholders})`).get(req.user.id, ...ALLOWED_CATEGORIES);
  const r = db.prepare(`DELETE FROM ad_tags WHERE user_id=? AND category NOT IN (${placeholders})`).run(req.user.id, ...ALLOWED_CATEGORIES);
  res.json({ deleted: r.changes, was: stats.n });
});

// === 关键词收藏(待跑队列)===
router.get('/planned-keywords', (req, res) => {
  const rows = db.prepare(`SELECT * FROM planned_keywords WHERE user_id=? ORDER BY added_at DESC`).all(req.user.id);
  res.json({ data: rows });
});

router.post('/planned-keywords', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  if (items.length === 0) return res.status(400).json({ error: { code: 'EMPTY' } });
  const ins = db.prepare(`
    INSERT OR IGNORE INTO planned_keywords (id, user_id, keyword, note, priority, status, added_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?)
  `);
  const now = Date.now();
  let added = 0;
  const txn = db.transaction(() => {
    for (const it of items) {
      const kw = String(it.keyword || '').trim();
      if (!kw) continue;
      const r = ins.run(`pk_${nanoid(8)}`, req.user.id, kw, it.note || null, it.priority || 'medium', now);
      if (r.changes > 0) added++;
    }
  });
  txn();
  res.json({ added });
});

router.delete('/planned-keywords/:id', (req, res) => {
  db.prepare('DELETE FROM planned_keywords WHERE id=? AND user_id=?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

// 每关键词的效果聚合(用来决定下一个该深挖哪些关键词)
router.get('/keywords-analytics', (req, res) => {
  const adsAll = db.prepare(`SELECT * FROM ads WHERE user_id=? AND keyword IS NOT NULL AND keyword <> ''`).all(req.user.id);
  for (const r of adsAll) r._product_handle = productHandleOf(r.link_url);
  const pageStats = buildPageStats(adsAll);

  const domains = Array.from(new Set(adsAll.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const placeholders = domains.map(() => '?').join(',');
    const lps = db.prepare(`SELECT * FROM landing_pages WHERE domain IN (${placeholders})`).all(...domains);
    landingByDomain = new Map(lps.map((l) => {
      try { l._products_map = l.products_map ? JSON.parse(l.products_map) : null; } catch { l._products_map = null; }
      return [l.domain, l];
    }));
  }

  const tagsAll = db.prepare(`SELECT * FROM ad_tags WHERE user_id=?`).all(req.user.id);
  const tagByAd = new Map(tagsAll.map((t) => [t.ad_id, t]));

  // 按关键词分组
  const byKw = new Map();
  for (const ad of adsAll) {
    const d = domainOf(ad.link_url);
    const landing = d ? landingByDomain.get(d) || null : null;
    const pageStat = ad.page_id ? pageStats.get(ad.page_id) : null;
    const heat = computeHeat({ ad, landing, pageStat });
    const tag = tagByAd.get(ad.ad_id);

    let g = byKw.get(ad.keyword);
    if (!g) {
      g = {
        keyword: ad.keyword,
        ads_count: 0,
        pages: new Set(),
        shopify_count: 0,
        tagged_count: 0,
        scores: [],
        max_heat: 0,
        max_heat_page: null,
        max_heat_score: 0,
        category_count: new Map(),
        active_count: 0,
      };
      byKw.set(ad.keyword, g);
    }
    g.ads_count++;
    if (ad.page_id) g.pages.add(ad.page_id);
    if (landing?.platform === 'shopify') g.shopify_count++;
    if (tag) {
      g.tagged_count++;
      const c = tag.category || 'unknown';
      g.category_count.set(c, (g.category_count.get(c) || 0) + 1);
    }
    if (ad.is_active) g.active_count++;
    g.scores.push(heat.score);
    if (heat.score > g.max_heat_score) {
      g.max_heat_score = heat.score;
      g.max_heat_page = ad.page_name || '-';
    }
  }

  const rows = Array.from(byKw.values()).map((g) => {
    const avg = g.scores.length ? Math.round(g.scores.reduce((a, b) => a + b, 0) / g.scores.length) : 0;
    let topCategory = null, topCategoryCount = 0;
    for (const [c, n] of g.category_count) {
      if (n > topCategoryCount) { topCategory = c; topCategoryCount = n; }
    }
    return {
      keyword: g.keyword,
      ads_count: g.ads_count,
      pages_count: g.pages.size,
      shopify_count: g.shopify_count,
      shopify_pct: g.ads_count ? g.shopify_count / g.ads_count : 0,
      tagged_count: g.tagged_count,
      active_count: g.active_count,
      avg_heat: avg,
      max_heat: g.max_heat_score,
      max_heat_page: g.max_heat_page,
      top_category: topCategory,
    };
  });

  // 默认按 avg_heat 降序
  rows.sort((a, b) => b.avg_heat - a.avg_heat);

  res.json({ data: rows });
});

// Dashboard 缓存(per-user,5 分钟 TTL)
const _dashboardCache = new Map();
const DASHBOARD_TTL_MS = 5 * 60_000;

// Dashboard 聚合(全库,scoped to user)
router.get('/dashboard', (req, res) => {
  const cached = _dashboardCache.get(req.user.id);
  if (cached && Date.now() - cached.ts < DASHBOARD_TTL_MS) {
    return res.json({ ...cached.data, _cached: true });
  }
  const adsAll = db.prepare(`SELECT * FROM ads WHERE user_id=?`).all(req.user.id);
  for (const r of adsAll) r._product_handle = productHandleOf(r.link_url);
  const pageStats = buildPageStats(adsAll);

  const domains = Array.from(new Set(adsAll.map((r) => domainOf(r.link_url)).filter(Boolean)));
  let landingByDomain = new Map();
  if (domains.length > 0) {
    const placeholders = domains.map(() => '?').join(',');
    const lps = db.prepare(`SELECT * FROM landing_pages WHERE domain IN (${placeholders})`).all(...domains);
    landingByDomain = new Map(lps.map((l) => {
      try { l._products_map = l.products_map ? JSON.parse(l.products_map) : null; } catch { l._products_map = null; }
      return [l.domain, l];
    }));
  }

  const tagsAll = db.prepare(`SELECT * FROM ad_tags WHERE user_id=?`).all(req.user.id);
  const tagByAd = new Map(tagsAll.map((t) => [t.ad_id, t]));

  let burning = 0, hot = 0, warm = 0, cold = 0;
  const scores = [];
  const platformCount = new Map();
  const categoryCount = new Map();
  const creativeCount = new Map();
  const priceCount = new Map();
  const pageMaxHeat = new Map();    // page_id => { page_name, ad_count, max_heat, platform }
  const landingAdCount = new Map(); // domain => count
  const now = Date.now();
  let recent7 = 0;

  for (const ad of adsAll) {
    const d = domainOf(ad.link_url);
    const landing = d ? landingByDomain.get(d) || null : null;
    const pageStat = ad.page_id ? pageStats.get(ad.page_id) : null;
    const heat = computeHeat({ ad, landing, pageStat });

    scores.push(heat.score);
    if (heat.level === 'burning') burning++;
    else if (heat.level === 'hot') hot++;
    else if (heat.level === 'warm') warm++;
    else cold++;

    const plat = landing?.platform || (d ? 'unknown' : 'no-url');
    platformCount.set(plat, (platformCount.get(plat) || 0) + 1);

    const tag = tagByAd.get(ad.ad_id);
    if (tag) {
      categoryCount.set(tag.category, (categoryCount.get(tag.category) || 0) + 1);
      creativeCount.set(tag.creative_type, (creativeCount.get(tag.creative_type) || 0) + 1);
      priceCount.set(tag.price_range, (priceCount.get(tag.price_range) || 0) + 1);
    }

    if (ad.page_id) {
      const cur = pageMaxHeat.get(ad.page_id) || {
        page_id: ad.page_id,
        page_name: ad.page_name || '(unknown)',
        ad_count: 0,
        max_heat: 0,
        platform: landing?.platform || 'unknown',
      };
      cur.ad_count++;
      if (heat.score > cur.max_heat) cur.max_heat = heat.score;
      pageMaxHeat.set(ad.page_id, cur);
    }

    if (d && landing) {
      landingAdCount.set(d, (landingAdCount.get(d) || 0) + 1);
    }

    if (ad.updated_at && now - ad.updated_at < 7 * 86400_000) recent7++;
  }

  scores.sort((a, b) => a - b);
  const heatAvg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
  const heatMedian = scores.length ? scores[Math.floor(scores.length / 2)] : 0;

  const sortDescBy = (m, take) =>
    Array.from(m.entries())
      .map(([k, v]) => ({ v: k, n: v }))
      .sort((a, b) => b.n - a.n)
      .slice(0, take);

  const topPages = Array.from(pageMaxHeat.values())
    .sort((a, b) => (b.max_heat - a.max_heat) || (b.ad_count - a.ad_count))
    .slice(0, 15);

  const topLandings = Array.from(landingAdCount.entries())
    .map(([domain, ad_count]) => {
      const lp = landingByDomain.get(domain);
      return {
        domain,
        ad_count,
        platform: lp?.platform || null,
        product_count: lp?.product_count || null,
        new_30d: lp?.new_30d || null,
        oos_rate: lp?.oos_rate || null,
      };
    })
    .sort((a, b) => b.ad_count - a.ad_count)
    .slice(0, 15);

  const payload = {
    totals: {
      ads: adsAll.length,
      pages: pageMaxHeat.size,
      tagged: tagsAll.length,
      landings: landingByDomain.size,
      shopify_landings: Array.from(landingByDomain.values()).filter((l) => l.platform === 'shopify').length,
      recent_7d: recent7,
    },
    heat: {
      avg: heatAvg,
      median: heatMedian,
      distribution: { burning, hot, warm, cold },
    },
    facets: {
      platforms: sortDescBy(platformCount, 20),
      categories: sortDescBy(categoryCount, 15),
      creative_types: sortDescBy(creativeCount, 10),
      price_ranges: sortDescBy(priceCount, 10),
    },
    top_pages: topPages,
    top_landings: topLandings,
  };
  _dashboardCache.set(req.user.id, { ts: Date.now(), data: payload });
  res.json(payload);
});

router.get('/facets', (req, res) => {
  const uid = req.user.id;
  const facets = {
    categories: db
      .prepare(`SELECT category AS v, COUNT(*) AS n FROM ad_tags WHERE user_id=? AND category IS NOT NULL GROUP BY category ORDER BY n DESC LIMIT 50`)
      .all(uid),
    creative_types: db
      .prepare(`SELECT creative_type AS v, COUNT(*) AS n FROM ad_tags WHERE user_id=? AND creative_type IS NOT NULL GROUP BY creative_type ORDER BY n DESC`)
      .all(uid),
    price_ranges: db
      .prepare(`SELECT price_range AS v, COUNT(*) AS n FROM ad_tags WHERE user_id=? AND price_range IS NOT NULL GROUP BY price_range ORDER BY n DESC`)
      .all(uid),
    keywords: db
      .prepare(`SELECT keyword AS v, COUNT(*) AS n FROM ads WHERE user_id=? AND keyword IS NOT NULL GROUP BY keyword ORDER BY n DESC LIMIT 100`)
      .all(uid),
    // platforms 是从 landing_pages(共享),但只统计本用户的 ads 命中的
    platforms: db
      .prepare(`SELECT lp.platform AS v, COUNT(*) AS n FROM ads a JOIN landing_pages lp ON instr(a.link_url, lp.domain) > 0 WHERE a.user_id=? AND lp.platform IS NOT NULL GROUP BY lp.platform ORDER BY n DESC`)
      .all(uid),
  };
  res.json(facets);
});

function adRowOut(a, landing = null, heat = null) {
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
    tag: a.category
      ? {
          category: a.category,
          creative_type: a.creative_type,
          selling_point: a.selling_point,
          price_range: a.price_range,
          confidence: a.confidence,
          provider: a.llm_provider,
          model: a.llm_model,
          tagged_at: a.llm_at,
        }
      : null,
    landing: landing
      ? {
          domain: landing.domain,
          platform: landing.platform,
          product_count: landing.product_count,
          price_min: landing.price_min,
          price_max: landing.price_max,
          price_median: landing.price_median,
          price_currency: landing.price_currency,
          new_7d: landing.new_7d,
          new_30d: landing.new_30d,
          new_90d: landing.new_90d,
          oos_rate: landing.oos_rate,
          top_product: safeJSON(landing.top_product, null),
          scraped_at: landing.scraped_at,
          error: landing.error,
        }
      : null,
    heat,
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
