import db from '../db.js';
import { bus, TASK_EVT, LOG_EVT, isAborted } from '../queue.js';
import { extractAdRow } from './adExtractor.js';
import { extractMetapiAdRow } from './metapiExtractor.js';
import { extractMetaAdRow } from './metaExtractor.js';
import { createTask as metapiCreateTask, waitForTask as metapiWaitForTask, fetchResults as metapiFetchResults } from './metapiClient.js';

const SEARCHAPI_BASE = process.env.SEARCHAPI_BASE || 'https://www.searchapi.io/api/v1/search';
const META_API_BASE = process.env.META_API_BASE || 'https://graph.facebook.com/v19.0';
const META_FIELDS = [
  'id', 'page_id', 'page_name',
  'ad_creative_bodies', 'ad_creative_link_titles', 'ad_creative_link_captions', 'ad_creative_link_descriptions',
  'ad_snapshot_url',
  'ad_delivery_start_time', 'ad_delivery_stop_time',
  'publisher_platforms', 'languages', 'bylines',
].join(',');
const PAGE_DELAY_MS = 800; // 避免短时间打满限流

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const upsertAdStmt = () =>
  db.prepare(`
INSERT INTO ads (
  ad_id, user_id, task_id, keyword, page_id, page_name,
  link_url, image_url, video_url, display_format, cta_text, cta_type,
  is_active, is_video, total_active_seconds,
  delivery_start_time, delivery_stop_time,
  publisher_platforms, countries, body_text, raw, created_at, updated_at
) VALUES (
  @ad_id, @user_id, @task_id, @keyword, @page_id, @page_name,
  @link_url, @image_url, @video_url, @display_format, @cta_text, @cta_type,
  @is_active, @is_video, @total_active_seconds,
  @delivery_start_time, @delivery_stop_time,
  @publisher_platforms, @countries, @body_text, @raw, @now, @now
)
ON CONFLICT(ad_id) DO UPDATE SET
  task_id              = excluded.task_id,
  keyword              = COALESCE(ads.keyword, excluded.keyword),
  page_name            = excluded.page_name,
  link_url             = excluded.link_url,
  image_url            = COALESCE(ads.image_url, excluded.image_url),
  video_url            = COALESCE(ads.video_url, excluded.video_url),
  display_format       = excluded.display_format,
  cta_text             = excluded.cta_text,
  cta_type             = excluded.cta_type,
  is_active            = excluded.is_active,
  is_video             = excluded.is_video,
  total_active_seconds = excluded.total_active_seconds,
  delivery_start_time  = COALESCE(ads.delivery_start_time, excluded.delivery_start_time),
  delivery_stop_time   = excluded.delivery_stop_time,
  body_text            = excluded.body_text,
  raw                  = excluded.raw,
  updated_at           = excluded.updated_at
`);

function pushTaskState(task) {
  if (!task) return; // 任务可能已被删除,SELECT 返 undefined,别再 emit
  bus.emit(TASK_EVT, {
    id: task.id,
    status: task.status,
    progress_done: task.progress_done,
    progress_total: task.progress_total,
    ads_count: task.ads_count,
    ads_new: task.ads_new,
    error: task.error || null,
  });
}

function log(taskId, msg, level = 'info') {
  bus.emit(LOG_EVT, { id: taskId, msg, level, ts: Date.now() });
}

async function fetchSearchApiPage({ apiKey, keyword, country, activeStatus, mediaType, nextToken }) {
  const params = new URLSearchParams();
  params.set('engine', 'meta_ad_library');
  params.set('q', keyword);
  if (country) params.set('country', String(country).toLowerCase());
  params.set('active_status', String(activeStatus || 'ACTIVE').toLowerCase());
  if (mediaType && mediaType !== 'ALL') {
    params.set('media_type', mediaType === 'IMAGE' ? 'image_and_meme' : 'video');
  }
  if (nextToken) params.set('next_page_token', nextToken);

  const url = `${SEARCHAPI_BASE}?${params.toString()}`;
  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = body?.error || body?.message || `SearchApi.io ${res.status}`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return body;
  } finally {
    clearTimeout(to);
  }
}

// 单关键词抓取 — searchapi 同步分页
async function runKeywordSearchApi({ apiKey, keyword, country, activeStatus, mediaType, perKeywordLimit, taskId, onPage }) {
  let collected = 0;
  let nextToken = undefined;
  while (collected < perKeywordLimit) {
    if (isAborted(taskId)) break;
    const body = await fetchSearchApiPage({ apiKey, keyword, country, activeStatus, mediaType, nextToken });
    const ads = Array.isArray(body.ads) ? body.ads : [];
    if (ads.length === 0) break;
    const slice = ads.slice(0, perKeywordLimit - collected);
    onPage(slice, extractAdRow, (item) => item?.ad_archive_id);
    collected += slice.length;
    nextToken = body?.pagination?.next_page_token;
    if (!nextToken) break;
    await sleep(PAGE_DELAY_MS);
  }
  return collected;
}

// 单页 — Meta 官方 Ad Library API(graph.facebook.com/v19.0/ads_archive)
async function fetchMetaPage({ apiKey, keyword, country, activeStatus, mediaType, after, pageSize }) {
  const params = new URLSearchParams();
  params.set('access_token', apiKey);
  params.set('fields', META_FIELDS);
  // ad_reached_countries 必须是 JSON 数组字符串
  params.set('ad_reached_countries', JSON.stringify([country || 'DE']));
  params.set('search_terms', keyword);
  params.set('ad_active_status', String(activeStatus || 'ACTIVE').toUpperCase());
  // ad_type=ALL 才能拿到普通商业广告(默认 POLITICAL_AND_ISSUE_ADS 只看政治类)
  params.set('ad_type', 'ALL');
  if (mediaType && mediaType !== 'ALL') {
    // Meta 官方 media_type 枚举:ALL/IMAGE/MEME/VIDEO/NONE
    params.set('media_type', mediaType);
  }
  params.set('limit', String(pageSize));
  if (after) params.set('after', after);

  const url = `${META_API_BASE}/ads_archive?${params.toString()}`;
  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), 30_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = body?.error || {};
      // 常见错误码人话化
      const codeMsg = (() => {
        if (err.code === 190) return 'Token 失效或已过期,请到 Settings 重新填一个';
        if (err.code === 10 || err.error_subcode === 2332002) return 'Token 缺少 ads_read 权限或 Ad Library API 未授权(去 facebook.com/ads/library/api 申请)';
        if (err.code === 4 || err.code === 17 || err.code === 32 || err.code === 613) return 'Meta API 速率限制,稍后再试';
        return err.message || `Meta API ${res.status}`;
      })();
      throw new Error(codeMsg);
    }
    return body;
  } finally {
    clearTimeout(to);
  }
}

// 单关键词抓取 — meta 官方 API
async function runKeywordMeta({ apiKey, keyword, country, activeStatus, mediaType, perKeywordLimit, taskId, onPage }) {
  let collected = 0;
  let after = undefined;
  const pageSize = Math.min(50, perKeywordLimit);
  while (collected < perKeywordLimit) {
    if (isAborted(taskId)) break;
    const body = await fetchMetaPage({ apiKey, keyword, country, activeStatus, mediaType, after, pageSize });
    const ads = Array.isArray(body?.data) ? body.data : [];
    if (ads.length === 0) break;
    const slice = ads.slice(0, perKeywordLimit - collected);
    onPage(slice, extractMetaAdRow, (item) => item?.id);
    collected += slice.length;
    after = body?.paging?.cursors?.after;
    if (!after) break;
    await sleep(PAGE_DELAY_MS);
  }
  return collected;
}

// 单关键词抓取 — metapi 异步任务模式
async function runKeywordMetapi({ apiKey, keyword, country, activeStatus, mediaType, perKeywordLimit, taskId, onPage }) {
  const uuid = await metapiCreateTask({
    apiKey, keyword, country, activeStatus, mediaType,
    count: perKeywordLimit,
  });
  await metapiWaitForTask({ apiKey, uuid, isAborted: () => isAborted(taskId) });

  let collected = 0;
  let offset = 0;
  const pageSize = 100;
  while (collected < perKeywordLimit) {
    if (isAborted(taskId)) break;
    const { ads, hasMore } = await metapiFetchResults({ apiKey, uuid, offset, limit: Math.min(pageSize, perKeywordLimit - collected) });
    if (ads.length === 0) break;
    onPage(ads, extractMetapiAdRow, (item) => item?.provider_id || item?.id);
    collected += ads.length;
    offset += ads.length;
    if (!hasMore) break;
    await sleep(PAGE_DELAY_MS);
  }
  return collected;
}

export async function runSearchTask(taskId, apiKey, source = 'searchapi') {
  const taskRow = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  if (!taskRow) throw new Error(`Task ${taskId} not found`);
  const userId = taskRow.user_id;

  const keywords = JSON.parse(taskRow.keywords);
  const country = taskRow.country;
  const activeStatus = taskRow.active_status;
  const mediaType = taskRow.media_type;
  const perKeywordLimit = taskRow.per_keyword_limit || 60;

  const upsert = upsertAdStmt();

  db.prepare(`UPDATE tasks SET status='running', started_at=?, progress_total=?, progress_done=0, ads_count=0, ads_new=0, error=NULL WHERE id=?`).run(
    Date.now(),
    keywords.length,
    taskId,
  );
  let state = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
  pushTaskState(state);
  log(taskId, `开始任务,共 ${keywords.length} 个关键词`);

  let totalAds = 0;
  let newAds = 0;

  // upsert 单页 — extractor 与 idGetter 由 caller 传(让两种 source 复用同一段入库 + 进度上报)
  function onPage(items, extractor, idGetter) {
    // 任务可能在抓取途中被删除(删除会先 abort 再删行)。删了就别再写,否则 ads 表无外键会留下孤儿广告。
    if (isAborted(taskId) || !db.prepare('SELECT 1 FROM tasks WHERE id=?').get(taskId)) return;
    const insertMany = db.transaction((rows) => {
      let added = 0;
      for (const item of rows) {
        const rawId = idGetter(item);
        if (!rawId) continue;
        const before = db.prepare('SELECT 1 FROM ads WHERE ad_id=?').get(String(rawId));
        const row = extractor(item, { keyword: currentKeyword, country, taskId });
        if (!row) continue;
        upsert.run({ ...row, user_id: userId, raw: JSON.stringify(item), now: Date.now() });
        if (!before) added++;
      }
      return added;
    });
    const added = insertMany(items);
    totalAds += items.length;
    newAds += added;
    db.prepare(`UPDATE tasks SET ads_count=?, ads_new=? WHERE id=?`).run(totalAds, newAds, taskId);
    state = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
    pushTaskState(state);
  }

  let currentKeyword = null;
  for (let i = 0; i < keywords.length; i++) {
    if (isAborted(taskId)) {
      log(taskId, '收到中止信号,停止', 'error');
      break;
    }
    const kw = keywords[i];
    currentKeyword = kw;
    log(taskId, `[${i + 1}/${keywords.length}] 关键词: ${kw} (source=${source})`);

    try {
      const runner = source === 'meta' ? runKeywordMeta
        : source === 'metapi' ? runKeywordMetapi
        : runKeywordSearchApi;
      const collected = await runner({
        apiKey, keyword: kw, country, activeStatus, mediaType,
        perKeywordLimit, taskId, onPage,
      });
      log(taskId, `[${i + 1}/${keywords.length}] ${kw}: ${collected} 条`);
    } catch (e) {
      log(taskId, `[${i + 1}/${keywords.length}] ${kw} 失败: ${e.message}`, 'error');
    }

    db.prepare(`UPDATE tasks SET progress_done=? WHERE id=?`).run(i + 1, taskId);
    state = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
    pushTaskState(state);
  }

  db.prepare(`UPDATE tasks SET status='done', finished_at=? WHERE id=?`).run(Date.now(), taskId);
  state = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
  pushTaskState(state);
  log(taskId, `任务完成,共抓取 ${totalAds} 条,新增 ${newAds} 条`);
}
