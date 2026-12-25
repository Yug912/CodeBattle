/**
 * Structured JSON logging (Day 5). In dev it's pretty-printed if pino-pretty is installed.
 * In production it's one JSON line per event, ready for any log collector.
 * LOG_LEVEL: trace | debug | info | warn | error | silent (tests use silent)
 */
import pino from 'pino';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const isProd = process.env.NODE_ENV === 'production';
const level = process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info');

let transport;
if (!isProd) {
  try {
    require.resolve('pino-pretty');
    transport = { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } };
  } catch {
    /* not installed (prod image), so plain JSON */
  }
}

export const logger = pino({
  level,
  base: { service: 'api' },
  redact: ['req.headers.authorization', 'req.headers["x-internal-key"]', 'password', 'passwordHash'],
  transport,
});
