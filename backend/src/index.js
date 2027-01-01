import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import { runPreflight } from './judge/preflight.js';
import { logger } from './utils/logger.js';
import { startWeeklyScheduler } from './services/weekly.js';
import { markInterrupted } from './services/remixSession.js';
import { startAwaySweep } from './services/proctoring.js';
import { startSubmissionWorker, stopSubmissionWorker } from './services/submissionQueue.js';
import { Contest } from './models/Contest.js';
import { notifyContestUpdate } from './services/realtime.js';
import { googleProblem } from './services/googleAuth.js';

async function main() {
  await connectDB();
  const app = createApp();
  const server = app.listen(env.port, () => {
    logger.info({ port: env.port, judge: env.judgeMode }, `API listening on http://localhost:${env.port}/api`);
    const googleIssue = googleProblem();
    if (googleIssue) logger.warn(googleIssue);
    if (env.judgeMode === 'local') logger.warn('JUDGE_MODE=local runs user code UNSANDBOXED. Dev only.');
  });
  runPreflight().catch((err) => logger.error({ err }, 'judge preflight crashed')); // non-blocking
  startWeeklyScheduler(); // keeps the next Weekly Contest scheduled and releases finished ones
  startSubmissionWorker().catch((err) => logger.error({ err: err.message }, 'submission worker failed to start')); // judges queued contest submissions
  startAwaySweep(Contest, notifyContestUpdate); // removes anyone away from a contest tab for longer than its limit
  markInterrupted()
    .then((n) => n && logger.warn({ sessions: n }, 'remix work was interrupted by a restart; hosts can retry it'))
    .catch((err) => logger.error({ err: err.message }, 'marking interrupted remix work failed'));

  // Graceful shutdown (Day 5): stop accepting, let in-flight requests finish, close Mongo
  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    logger.info({ signal }, 'shutting down');
    stopSubmissionWorker(); // anything mid-judge goes back in line on the next start
    server.close(async () => {
      await mongoose.disconnect().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  logger.fatal({ err: err.message }, 'failed to start');
  process.exit(1);
});
