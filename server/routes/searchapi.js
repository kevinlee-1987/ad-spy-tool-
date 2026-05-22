import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getUserKey } from './settings.js';

const router = Router();
const SEARCHAPI_BASE = process.env.SEARCHAPI_BASE || 'https://www.searchapi.io/api/v1/search';

// 按 api_key 维度限流,默认与 SearchApi.io Developer 档(10k/月 ≈ 14/小时均值)宽松一些。
// 这里设 60/分钟 以防误操作,实际配额由对方按月计。
const searchApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMIT', message: 'SearchApi.io 请求过于频繁(本地限流 60/分钟)' } },
  keyGenerator: (req) => {
    const key = req.query.api_key || req.headers.authorization || '';
    return key ? `sa:${String(key).slice(-12)}` : `ip:${req.ip}`;
  },
});

// 透传到 searchapi.io,默认 engine=meta_ad_library。
// 前端可传 q / page_id / country / active_status / media_type / platforms / start_date / end_date / sort_by / next_page_token / api_key
router.get('/ads', searchApiLimiter, async (req, res, next) => {
  try {
    const { api_key: queryApiKey, engine, ...rest } = req.query;
    // 优先 user_settings,query 兜底
    const api_key = (req.user && getUserKey(req.user.id, 'searchapi_key')) || queryApiKey;
    if (!api_key) {
      return res.status(400).json({
        error: { code: 'MISSING_KEY', message: '请在 Settings 页面填入 SearchApi.io API Key' },
      });
    }

    const params = new URLSearchParams();
    params.set('engine', String(engine || 'meta_ad_library'));
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined || v === '' || v === null) continue;
      params.set(k, Array.isArray(v) ? v.join(',') : String(v));
    }

    const url = `${SEARCHAPI_BASE}?${params.toString()}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    let upstream;
    try {
      upstream = await fetch(url, {
        headers: { Authorization: `Bearer ${api_key}` },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const body = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const msg = body?.error || body?.message || `SearchApi.io ${upstream.status}`;
      return res.status(upstream.status).json({
        error: { code: 'UPSTREAM_ERROR', message: typeof msg === 'string' ? msg : JSON.stringify(msg), raw: body },
      });
    }

    res.json(body);
  } catch (err) {
    if (err.name === 'AbortError') {
      err.status = 504;
      err.code = 'UPSTREAM_TIMEOUT';
      err.message = 'SearchApi.io 请求超时(30s)';
    }
    next(err);
  }
});

export default router;
