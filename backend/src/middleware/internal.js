import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { unauthorized } from '../utils/HttpError.js';

/** Service-to-service auth: realtime ⇄ API share INTERNAL_KEY. */
export function requireInternal(req, _res, next) {
  const given = Buffer.from(String(req.headers['x-internal-key'] ?? ''));
  const expected = Buffer.from(env.internalKey);
  if (!expected.length || given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return next(unauthorized('Bad internal key'));
  }
  next();
}
