export function errorHandler(err, _req, res, _next) {
  console.error('[ad-spy-tool] error:', err);
  const status = err.status || 500;
  res.status(status).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.message || 'Internal server error',
    },
  });
}
