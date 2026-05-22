import db from '../db.js';

export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  console.error('[ad-spy-tool] error:', err);

  // 5xx 写入 error_logs(4xx 是客户端错误,不记)
  if (status >= 500) {
    try {
      db.prepare(`
        INSERT INTO error_logs (user_id, message, stack, url, method, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user?.id || null,
        (err.message || String(err)).slice(0, 500),
        (err.stack || '').slice(0, 2000),
        (req.originalUrl || '').slice(0, 500),
        req.method,
        status,
        Date.now(),
      );
    } catch (_) {
      // 别让 logging 失败再 throw
    }
  }

  res.status(status).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.message || 'Internal server error',
    },
  });
}
