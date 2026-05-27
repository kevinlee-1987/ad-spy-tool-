import { Router } from 'express';
import { adSearchLimiter } from '../middleware/rateLimiter.js';
import { getUserKey } from './settings.js';

const router = Router();
const META_API_BASE = process.env.META_API_BASE || 'https://graph.facebook.com/v19.0';

const DEFAULT_FIELDS = [
  'id',
  'page_id',
  'page_name',
  'ad_creative_bodies',
  'ad_creative_link_titles',
  'ad_creative_link_captions',
  'ad_creative_link_descriptions',
  'ad_snapshot_url',
  'ad_delivery_start_time',
  'ad_delivery_stop_time',
  'publisher_platforms',
  'languages',
  'bylines',
].join(',');

// 透传到 graph.facebook.com/v19.0/ads_archive
// access_token 服务器端从 user_settings.meta_token 取(前端 query 传的当兜底)
router.get('/ads', adSearchLimiter, async (req, res, next) => {
  try {
    const { access_token: qsToken, fields, ...rest } = req.query;
    const token = getUserKey(req.user.id, 'meta_token') || qsToken;
    if (!token) {
      return res.status(400).json({
        error: { code: 'MISSING_TOKEN', message: '请在 Settings 页面填入 Meta Ad Library Access Token' },
      });
    }

    const params = new URLSearchParams();
    params.set('access_token', String(token));
    params.set('fields', String(fields || DEFAULT_FIELDS));
    for (const [k, v] of Object.entries(rest)) {
      if (v === undefined || v === '' || v === null) continue;
      params.set(k, Array.isArray(v) ? v.join(',') : String(v));
    }

    const url = `${META_API_BASE}/ads_archive?${params.toString()}`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30_000);

    let upstream;
    try {
      upstream = await fetch(url, { signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }

    const body = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const e = body?.error || {};
      const msg = (() => {
        if (e.code === 190) return 'Token 失效或已过期,请到 Settings 重新填一个';
        if (e.code === 10 || e.error_subcode === 2332002) return 'Token 缺少 ads_read 权限或 Ad Library API 未授权 (去 facebook.com/ads/library/api 申请)';
        if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) return 'Meta API 速率限制,稍后再试';
        return e.message || `Meta API ${upstream.status}`;
      })();
      return res.status(upstream.status).json({
        error: { code: e.code || 'UPSTREAM_ERROR', message: msg, raw: e },
      });
    }

    res.json(body);
  } catch (err) {
    if (err.name === 'AbortError') {
      err.status = 504;
      err.code = 'UPSTREAM_TIMEOUT';
      err.message = 'Meta API 请求超时(30s)';
    }
    next(err);
  }
});

export default router;
