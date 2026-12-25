/** Structured logging (Day 5). Same conventions as the API: JSON in prod, pretty in dev, silent in tests. */
import pino from 'pino';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const isProd = process.env.NODE_ENV === 'production';
let transport;
if (!isProd) {
  try {
    require.resolve('pino-pretty');
    transport = { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } };
  } catch {
    /* plain JSON */
  }
}

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  base: { service: 'realtime' },
  transport,
});
