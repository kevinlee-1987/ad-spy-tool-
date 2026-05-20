import rateLimit from 'express-rate-limit';

// Meta Ad Library 上限约 200/h/token。按 Token 维度限流：使用 Token 前 12 位作 key。
export const adSearchLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 200,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMIT', message: 'Meta API 速率上限（200/小时/Token），请稍后重试' } },
  keyGenerator: (req) => {
    const token = req.query.access_token || req.headers['x-access-token'] || '';
    return token ? `tok:${String(token).slice(0, 12)}` : `ip:${req.ip}`;
  },
});
