import db from '../db.js';

// 脱敏:抹掉任何可能含密钥的片段,防止落 error_logs / stdout 后被 admin 读到
function redact(s) {
  if (!s) return s;
  return String(s)
    .replace(/key=[^&\s'"]+/gi, 'key=[REDACTED]')
    .replace(/enc:v1:[A-Za-z0-9+/=:_-]+/g, 'enc:v1:[REDACTED]')
    .replace(/(authorization|x-goog-api-key|bearer)(\s*[:=]?\s*)[^\s'"]+/gi, '$1$2[REDACTED]');
}

export function errorHandler(err, req, res, _next) {
  const status = err.status || 500;
  console.error('[ad-spy-tool] error:', redact(err.stack || err.message || String(err)));

  // 5xx 写入 error_logs(4xx 是客户端错误,不记)
  if (status >= 500) {
    try {
      db.prepare(`
        INSERT INTO error_logs (user_id, message, stack, url, method, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user?.id || null,
        redact((err.message || String(err)).slice(0, 500)),
        redact((err.stack || '').slice(0, 2000)),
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
