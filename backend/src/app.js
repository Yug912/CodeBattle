import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { randomUUID } from 'node:crypto';
import routes from './routes/index.js';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy (nginx, Render, …) so rate limits see the real client IP
  if (env.trustProxy) app.set('trust proxy', env.trustProxy);

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers['x-request-id'] ?? randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
    }),
  );
  app.use(helmet());
  // CORS allow-list from CLIENT_ORIGIN (comma-separated); requests without an Origin (curl, server-to-server) pass
  app.use(
    cors({
      origin: (origin, cb) => cb(null, !origin || env.clientOrigin.includes(origin)),
      credentials: true,
    }),
  );
  // Challenge authoring uploads test data (all tests of a challenge: up to 8 MB, plus JSON escaping). Everything else stays at 200 KB.
  const bigJson = express.json({ limit: '12mb' });
  const smallJson = express.json({ limit: '200kb' });
  app.use((req, res, next) => (req.path.startsWith('/api/challenges') ? bigJson : smallJson)(req, res, next));

  app.use('/api', routes);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
