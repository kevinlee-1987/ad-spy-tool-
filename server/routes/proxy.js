import { Router } from 'express';
import { adSearchLimiter } from '../middleware/rateLimiter.js';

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

// 透传到 graph.facebook.com/v19.0/ads_archive。
// 前端可传 search_terms / search_page_ids / ad_reached_countries / ad_active_status / limit / after / fields。
router.get('/ads', adSearchLimiter, async (req, res, next) => {
  try {
    const { access_token, fields, ...rest } = req.query;
    if (!access_token) {
      return res.status(400).json({
        error: { code: 'MISSING_TOKEN', message: '请在 Settings 页面填入 Meta API Access Token' },
      });
    }

    const params = new URLSearchParams();
    params.set('access_token', String(access_token));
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
      const msg = body?.error?.message || `Meta API ${upstream.status}`;
      return res.status(upstream.status).json({
        error: { code: body?.error?.code || 'UPSTREAM_ERROR', message: msg, raw: body?.error },
      });
    }

    res.json(body);
  } catch (err) {
    if (err.name === 'AbortError') {
      err.status = 504;
      err.code = 'UPSTREAM_TIMEOUT';
      err.message = 'Meta API 请求超时（30s）';
    }
    next(err);
  }
});

export default router;
