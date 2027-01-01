import { HttpError } from '../utils/HttpError.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { message: `Route ${req.method} ${req.path} not found` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { message: err.message, details: err.details } });
  }
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'field';
    return res.status(409).json({ error: { message: `${field} already in use` } });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      error: { message: 'That’s too much data to send at once. Make the biggest tests smaller or use fewer of them (all tests together can be at most 8 MB).' },
    });
  }
  (_req.log ?? logger).error({ err }, 'unhandled error');
  res.status(500).json({ error: { message: 'Internal server error' } });
}
