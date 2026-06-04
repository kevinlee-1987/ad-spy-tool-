// metapi.io 客户端 — 把它的异步任务模式封装成跟 SearchApi 类似的"按页拉广告"接口
//
// metapi.io 流程:
//   POST /v1/tasks            建任务,拿 uuid
//   GET  /v1/tasks/:uuid/status   轮到 status=done
//   GET  /v1/tasks/:uuid/results?offset=&limit=   拉结果
//   POST /v1/tasks/:uuid/stop     中止
//
// 字段映射猜测自首页 sample + /api-docs 描述,真实 API 接通后可能需要微调

const METAPI_BASE = process.env.METAPI_BASE || 'https://api.metapi.io';
const POLL_INTERVAL_MS = 5000;
const POLL_MAX_ITERS = 60; // 5 分钟超时

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 首次真实调用时把原始响应打一次,方便核对真实字段名(base URL/status/字段都还没用真 key 验过)
let _rawLogged = { create: false, status: false, results: false };
function logRawOnce(kind, json) {
  if (_rawLogged[kind]) return;
  _rawLogged[kind] = true;
  console.log(`[metapi] ${kind} 原始响应样本:`, JSON.stringify(json).slice(0, 800));
}

async function metapiFetch(path, { apiKey, method = 'GET', body, timeoutMs = 30_000 } = {}) {
  const controller = new AbortController();
  const to = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${METAPI_BASE}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = json?.error?.message || json?.message || json?.error || `metapi.io ${res.status}`;
      const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      err.status = res.status;
      err.raw = json;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(to);
  }
}

export async function createTask({ apiKey, keyword, country, activeStatus, mediaType, count }) {
  const body = {
    q: keyword,
    country: country ? String(country).toUpperCase() : undefined,
    active_status: activeStatus ? String(activeStatus).toLowerCase() : 'active',
    media_type: mediaType && mediaType !== 'ALL' ? String(mediaType).toLowerCase() : 'all',
    count: Math.max(1, Math.min(2000, Number(count) || 100)),
  };
  // 删 undefined
  for (const k of Object.keys(body)) if (body[k] === undefined) delete body[k];
  const json = await metapiFetch('/v1/tasks', { apiKey, method: 'POST', body });
  logRawOnce('create', json);
  // 文档字段是 task_id,优先它;其余作兼容兜底
  const uuid = json.task_id || json.uuid || json.id || json.data?.task_id || json.data?.uuid;
  if (!uuid) throw new Error(`metapi.io 创建任务无 task_id: ${JSON.stringify(json).slice(0, 200)}`);
  return uuid;
}

export async function pollTask({ apiKey, uuid }) {
  const json = await metapiFetch(`/v1/tasks/${uuid}/status`, { apiKey });
  logRawOnce('status', json);
  // 兼容多种字段命名
  const status = json.status || json.state || json.data?.status;
  return { status, raw: json };
}

export async function fetchResults({ apiKey, uuid, offset = 0, limit = 100 }) {
  const json = await metapiFetch(`/v1/tasks/${uuid}/results?offset=${offset}&limit=${limit}`, { apiKey });
  logRawOnce('results', json);
  // 兼容 { data: [...], pagination: { has_more } } 或直接数组
  if (Array.isArray(json)) return { ads: json, hasMore: json.length === limit };
  const ads = json.data || json.ads || json.results || [];
  const hasMore = json.pagination?.has_more ?? (ads.length === limit);
  return { ads, hasMore };
}

export async function stopTask({ apiKey, uuid }) {
  try {
    await metapiFetch(`/v1/tasks/${uuid}/stop`, { apiKey, method: 'POST', timeoutMs: 10_000 });
  } catch {
    // 中止失败不阻塞
  }
}

// 等任务跑完(轮询),isAborted 回调让上层能在用户中止时立刻退出 + 调 stopTask
export async function waitForTask({ apiKey, uuid, isAborted = () => false }) {
  for (let i = 0; i < POLL_MAX_ITERS; i++) {
    if (isAborted()) {
      await stopTask({ apiKey, uuid });
      throw new Error('aborted');
    }
    const { status } = await pollTask({ apiKey, uuid });
    const s = String(status || '').toLowerCase();
    // 文档成功态是 succeeded;done/completed/... 作兼容
    if (['succeeded', 'done', 'completed', 'success', 'finished'].includes(s)) return;
    // 文档失败态:failed/timed_out/aborted
    if (['failed', 'error', 'timed_out', 'aborted', 'cancelled', 'canceled'].includes(s)) {
      throw new Error(`metapi.io 任务失败: status=${status}`);
    }
    await sleep(POLL_INTERVAL_MS);
  }
  await stopTask({ apiKey, uuid });
  throw new Error(`metapi.io 任务超时(${POLL_MAX_ITERS * POLL_INTERVAL_MS / 1000}s)`);
}
