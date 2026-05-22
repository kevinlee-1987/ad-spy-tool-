import db from '../db.js';
import { bus, LOG_EVT, TASK_EVT } from '../queue.js';
import { generateJSON, modelOf } from '../llm/index.js';
import { buildTaggingPrompt, compactAdForLLM, ALLOWED_CATEGORIES } from '../llm/prompts.js';

const BATCH_SIZE = 10;
const VALID_CREATIVE = new Set(['image', 'video', 'carousel', 'ugc', 'demo', 'lifestyle', 'unknown']);
const VALID_PRICE = new Set(['low', 'mid', 'high', 'unknown']);
const VALID_CATEGORY = new Set(ALLOWED_CATEGORIES);

const upsertTagStmt = () =>
  db.prepare(`
INSERT INTO ad_tags (ad_id, user_id, category, creative_type, selling_point, price_range, confidence, llm_provider, llm_model, llm_at)
VALUES (@ad_id, @user_id, @category, @creative_type, @selling_point, @price_range, @confidence, @llm_provider, @llm_model, @llm_at)
ON CONFLICT(ad_id) DO UPDATE SET
  user_id       = excluded.user_id,
  category      = excluded.category,
  creative_type = excluded.creative_type,
  selling_point = excluded.selling_point,
  price_range   = excluded.price_range,
  confidence    = excluded.confidence,
  llm_provider  = excluded.llm_provider,
  llm_model     = excluded.llm_model,
  llm_at        = excluded.llm_at
`);

function log(taskId, msg, level = 'info') {
  bus.emit(LOG_EVT, { id: taskId, msg, level, ts: Date.now() });
}

function normalizeTag(t) {
  const creative = String(t?.creative_type || 'unknown').toLowerCase();
  const price = String(t?.price_range || 'unknown').toLowerCase();
  const rawCat = String(t?.category || 'other').toLowerCase().trim().replace(/\s+/g, '-');
  return {
    category: VALID_CATEGORY.has(rawCat) ? rawCat : 'other',
    creative_type: VALID_CREATIVE.has(creative) ? creative : 'unknown',
    selling_point: String(t?.selling_point || 'unclear').slice(0, 120),
    price_range: VALID_PRICE.has(price) ? price : 'unknown',
    confidence: typeof t?.confidence === 'number' ? Math.max(0, Math.min(1, t.confidence)) : null,
  };
}

// 对 task_id 下"还没打标"的广告做批量打标
// 如果 onlyMissing=false 则全量重打
export async function tagTaskAds({ taskId, provider = 'gemini', apiKey, onlyMissing = true }) {
  if (!apiKey) {
    log(taskId, `${provider} Key 未提供,跳过打标`, 'error');
    return { tagged: 0, skipped: 0, failed: 0 };
  }

  const task = db.prepare('SELECT user_id FROM tasks WHERE id = ?').get(taskId);
  const userId = task?.user_id || null;

  const ads = onlyMissing
    ? db.prepare(`
        SELECT a.* FROM ads a
        LEFT JOIN ad_tags t ON t.ad_id = a.ad_id
        WHERE a.task_id = ? AND t.ad_id IS NULL
      `).all(taskId)
    : db.prepare('SELECT * FROM ads WHERE task_id = ?').all(taskId);

  if (ads.length === 0) {
    log(taskId, '没有需要打标的广告');
    return { tagged: 0, skipped: 0, failed: 0 };
  }

  const model = modelOf(provider);
  log(taskId, `开始 LLM 打标:${ads.length} 条,${provider} / ${model},batch=${BATCH_SIZE}`);
  const upsert = upsertTagStmt();
  let tagged = 0;
  let failed = 0;

  for (let i = 0; i < ads.length; i += BATCH_SIZE) {
    const batch = ads.slice(i, i + BATCH_SIZE);
    const compact = batch.map(compactAdForLLM);
    const prompt = buildTaggingPrompt(compact);

    try {
      let raw = await generateJSON({ provider, apiKey, prompt });
      // OpenAI 的 json_object 模式只允许返回顶层 object,所以 prompt 里我们要求 wrap 在 {"items":[...]}
      // 但当前 prompt 让它直接返 array,如果返回的是 {items:[...]} 也接受
      let result = raw;
      if (!Array.isArray(result) && result && Array.isArray(result.items)) result = result.items;
      if (!Array.isArray(result) && result && Array.isArray(result.tags)) result = result.tags;
      if (!Array.isArray(result)) throw new Error(`${provider} 未返回数组,实得 ${typeof raw}`);
      if (result.length !== batch.length) {
        log(taskId, `LLM 返回长度 ${result.length} ≠ 输入 ${batch.length},按对齐处理`, 'error');
      }
      const now = Date.now();
      const insertMany = db.transaction((rows) => {
        for (const row of rows) upsert.run(row);
      });
      const rows = batch.map((ad, idx) => {
        const tag = normalizeTag(result[idx] || {});
        return {
          ad_id: ad.ad_id,
          user_id: userId,
          ...tag,
          llm_provider: provider,
          llm_model: model,
          llm_at: now,
        };
      });
      insertMany(rows);
      tagged += batch.length;
      log(taskId, `[tag ${tagged}/${ads.length}]`);

      // 推一次进度(借用 TASK_EVT 的 ads_count 字段不动,只是触发前端 onProgress 刷)
      const tk = db.prepare('SELECT * FROM tasks WHERE id=?').get(taskId);
      bus.emit(TASK_EVT, {
        id: tk.id,
        status: tk.status,
        progress_done: tk.progress_done,
        progress_total: tk.progress_total,
        ads_count: tk.ads_count,
        ads_new: tk.ads_new,
        error: tk.error,
      });
    } catch (e) {
      failed += batch.length;
      log(taskId, `打标失败 batch[${i}]: ${e.message}`, 'error');
    }
  }

  log(taskId, `打标完成: ${tagged} 成功 / ${failed} 失败`);
  return { tagged, failed, skipped: 0 };
}
