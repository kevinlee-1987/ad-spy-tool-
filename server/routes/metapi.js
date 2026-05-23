// metapi.io 透传路由 — 供前端"快速试搜"页同步拉广告
//
// metapi 是异步任务模式,这里把"建任务 → 轮询 → 拉首页结果"在单次请求内完成
// 用 task_uuid 做 next_page_token,后续翻页直接拉同一任务的不同 offset

import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getUserKey } from './settings.js';
import { createTask, waitForTask, fetchResults } from '../workers/metapiClient.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMIT', message: 'metapi.io 请求过于频繁(本地限流 30/分钟)' } },
  keyGenerator: (req) => `metapi:${req.user?.id || req.ip}`,
});

router.get('/ads', limiter, async (req, res, next) => {
  try {
    const apiKey = req.user && getUserKey(req.user.id, 'metapi_key');
    if (!apiKey) {
      return res.status(400).json({ error: { code: 'MISSING_KEY', message: '请在 Settings 页面填入 metapi.io API Key' } });
    }

    const { q, page_id, country, active_status, media_type, next_page_token, count } = req.query;

    const pageLimit = Math.max(1, Math.min(200, Number(count) || 60));

    let uuid = next_page_token ? String(next_page_token).split(':')[0] : null;
    let offset = next_page_token ? Number(String(next_page_token).split(':')[1] || 0) : 0;

    if (!uuid) {
      const keyword = q || page_id ? String(q || page_id) : '';
      if (!keyword) {
        return res.status(400).json({ error: { code: 'NO_KEYWORD', message: 'q 或 page_id 至少一个' } });
      }
      uuid = await createTask({
        apiKey,
        keyword,
        country,
        activeStatus: active_status,
        mediaType: media_type,
        count: pageLimit * 5, // 一次任务最多取 5 页量,后续翻页直接 fetch offset
      });
      await waitForTask({ apiKey, uuid });
      offset = 0;
    }

    const { ads, hasMore } = await fetchResults({ apiKey, uuid, offset, limit: pageLimit });

    res.json({
      ads,
      pagination: hasMore ? { next_page_token: `${uuid}:${offset + ads.length}` } : {},
    });
  } catch (err) {
    if (err.message === 'aborted') {
      return res.status(499).json({ error: { code: 'ABORTED', message: '已取消' } });
    }
    next(err);
  }
});

export default router;
