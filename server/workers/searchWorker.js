import db from '../db.js';
import { bus, TASK_EVT, LOG_EVT, isAborted } from '../queue.js';
import { extractAdRow } from './adExtractor.js';

const SEARCHAPI_BASE = process.env.SEARCHAPI_BASE || 'https://www.searchapi.io/api/v1/search';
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

async function fetchPage({ apiKey, keyword, country, activeStatus, mediaType, nextToken }) {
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

export async function runSearchTask(taskId, apiKey) {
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

  for (let i = 0; i < keywords.length; i++) {
    if (isAborted(taskId)) {
      log(taskId, '收到中止信号,停止', 'error');
      break;
    }
    const kw = keywords[i];
    log(taskId, `[${i + 1}/${keywords.length}] 关键词: ${kw}`);

    let collected = 0;
    let nextToken = undefined;
    let pageNo = 0;

    try {
      while (collected < perKeywordLimit) {
        if (isAborted(taskId)) break;
        pageNo++;
        const body = await fetchPage({ apiKey, keyword: kw, country, activeStatus, mediaType, nextToken });
        const ads = Array.isArray(body.ads) ? body.ads : [];
        if (ads.length === 0) break;

        const insertMany = db.transaction((items) => {
          let added = 0;
          for (const item of items) {
            if (!item?.ad_archive_id) continue;
            const before = db.prepare('SELECT 1 FROM ads WHERE ad_id=?').get(String(item.ad_archive_id));
            const row = extractAdRow(item, { keyword: kw, country, taskId });
            upsert.run({ ...row, user_id: userId, raw: JSON.stringify(item), now: Date.now() });
            if (!before) added++;
          }
          return added;
        });

        const slice = ads.slice(0, perKeywordLimit - collected);
        const added = insertMany(slice);
        collected += slice.length;
        totalAds += slice.length;
        newAds += added;

        db.prepare(`UPDATE tasks SET ads_count=?, ads_new=? WHERE id=?`).run(totalAds, newAds, taskId);
        state = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
        pushTaskState(state);

        nextToken = body?.pagination?.next_page_token;
        if (!nextToken) break;
        await sleep(PAGE_DELAY_MS);
      }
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
