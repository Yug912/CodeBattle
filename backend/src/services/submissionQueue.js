/**
 * Contest submission queue.
 *
 * In the last minutes of a big contest, hundreds of people press Submit at once. Judging each one while
 * the user waits would overflow the judge and drop submissions. Instead, a contest submission is saved
 * at once as `queued`, with the time it was pressed (createdAt), and this worker judges queued
 * submissions in the background, oldest first. The submit time, not the judge time, counts for the
 * contest, so anything submitted before the end is scored even if it's judged after.
 *
 * The queue lives in MongoDB, so a restart loses nothing: submissions left `running` go back to `queued`.
 * One API process runs the worker (a college server); several would need a shared lock first.
 */
import { Submission } from '../models/Submission.js';
import { Problem } from '../models/Problem.js';
import { judge, JudgeError, JudgeBusyError } from '../judge/index.js';
import { notifyContestUpdate } from './realtime.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export const PENDING = ['queued', 'running'];
const MAX_TRIES = 5; // system errors (judge down) before giving up on a submission
const POLL_MS = 500;

/** Where a queued submission is in line: 1 = next. Running submissions are not counted. */
export async function queuePosition(sub) {
  if (sub.state !== 'queued') return null;
  return (await Submission.countDocuments({ state: 'queued', createdAt: { $lt: sub.createdAt } })) + 1;
}

/** How many of a person's submissions in this contest are still waiting or being judged */
export const pendingFor = (userId, contestSlug) => Submission.countDocuments({ user: userId, contestSlug, state: { $in: PENDING } });

/** How many submissions of a contest are still waiting or being judged */
export const pendingInContest = (contestSlug) => Submission.countDocuments({ contestSlug, state: { $in: PENDING } });

// One leaderboard update per contest every 2 s at most, however many submissions finish
const notifyTimers = new Map();
function notifySoon(slug) {
  if (notifyTimers.has(slug)) return;
  notifyTimers.set(
    slug,
    setTimeout(() => {
      notifyTimers.delete(slug);
      notifyContestUpdate(slug);
    }, 2000).unref(),
  );
}

/** Judge one claimed submission and save the result. Exported for tests. */
export async function judgeQueued(sub) {
  const problem = await Problem.findOne({ slug: sub.problemSlug }).select('+hiddenTests');
  if (!problem) {
    await Submission.updateOne({ _id: sub._id }, { $set: { state: 'error', systemError: 'Problem not found', judgedAt: new Date() } });
    return;
  }
  const tests = [
    ...problem.samples.map((s) => ({ input: s.input, output: s.output, isSample: true })),
    ...problem.hiddenTests.map((t) => ({ input: t.input, output: t.output, isSample: false })),
  ];
  try {
    const result = await judge({
      language: sub.language,
      code: sub.code,
      tests,
      timeLimitMs: problem.timeLimitMs,
      memoryLimitMb: problem.memoryLimitMb,
      stopOnFail: false, // contests give partial credit, so every test runs
      background: true, // saved already: a student pressing Run goes first
    });
    const score = Math.round((((sub.maxScore ?? 0) * result.passed) / result.total) * 100) / 100;
    await Submission.updateOne({ _id: sub._id }, { $set: { ...result, score, state: 'done', judgedAt: new Date() } });
  } catch (e) {
    if (e instanceof JudgeError) {
      // bad input the judge refuses (e.g. code too long): a compile error, scored 0
      await Submission.updateOne(
        { _id: sub._id },
        { $set: { state: 'done', verdict: 'CE', compileError: e.message, passed: 0, total: tests.length, score: 0, judgedAt: new Date() } },
      );
    } else if (e instanceof JudgeBusyError) {
      // the judge is full of Run requests: put it back in line straight away (not counted as a try)
      await Submission.updateOne({ _id: sub._id }, { $set: { state: 'queued', retryAt: new Date(Date.now() + 1000) } });
      return 'busy';
    } else {
      const tries = (sub.judgeTries ?? 0) + 1;
      logger.error({ err: e.message, submission: sub._id.toString(), tries }, 'judging a queued submission failed');
      await Submission.updateOne(
        { _id: sub._id },
        tries >= MAX_TRIES
          ? { $set: { state: 'error', systemError: e.message, judgeTries: tries, judgedAt: new Date() } }
          : { $set: { state: 'queued', judgeTries: tries, retryAt: new Date(Date.now() + 5000 * tries) } },
      );
      return 'error';
    }
  }
  if (sub.contestSlug) notifySoon(sub.contestSlug);
  return 'done';
}

/** Atomically take the oldest submission that's ready to judge */
export function claimNext(now = new Date()) {
  return Submission.findOneAndUpdate(
    { state: 'queued', $or: [{ retryAt: null }, { retryAt: { $lte: now } }] },
    { $set: { state: 'running' } },
    { sort: { createdAt: 1 }, new: true },
  );
}

let active = 0;
let timer = null;
let pumping = false;

/** Start judging as many queued submissions as there are free workers */
export async function pump() {
  if (pumping || !timer) return; // only once startSubmissionWorker() has run
  pumping = true;
  try {
    while (active < env.submitWorkers) {
      const sub = await claimNext();
      if (!sub) break;
      active += 1;
      judgeQueued(sub)
        .catch((err) => logger.error({ err: err.message }, 'submission worker crashed'))
        .finally(() => {
          active -= 1;
          if (timer) pump();
        });
    }
  } finally {
    pumping = false;
  }
}

export async function startSubmissionWorker() {
  // anything left "running" by a restart goes back in line
  const { modifiedCount } = await Submission.updateMany({ state: 'running' }, { $set: { state: 'queued' } });
  if (modifiedCount) logger.warn({ count: modifiedCount }, 'requeued submissions left running by a restart');
  timer = setInterval(() => pump().catch(() => {}), POLL_MS);
  timer.unref?.();
  pump().catch(() => {});
  return () => stopSubmissionWorker();
}

export function stopSubmissionWorker() {
  if (timer) clearInterval(timer);
  timer = null;
}

export const workerStats = () => ({ active, workers: env.submitWorkers });
