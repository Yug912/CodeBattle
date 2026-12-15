import { assertConfig, config } from './config.js';
import { createRealtimeServer } from './server.js';
import { logger } from './logger.js';

assertConfig();
const server = createRealtimeServer();
const port = await server.listen(config.port);
logger.info({ port }, `realtime listening on ws://localhost:${port}`);

let closing = false;
const shutdown = (signal) => {
  if (closing) return;
  closing = true;
  logger.info({ signal }, 'shutting down');
  server.close().then(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
