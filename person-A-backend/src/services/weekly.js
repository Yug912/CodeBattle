/**
 * Weekly contests, created automatically.
 *
 * - Keeps the NEXT "Weekly Contest #N" scheduled (default: every Sunday 14:30 UTC, 90 minutes).
 * - Picks 4 problems from the official weekly reserve (pool: 'weekly', still unlisted and unused):
 *   easy, medium, medium, hard (falls back to whatever is left), worth 100 / 200 / 300 / 400.
 * - When a weekly contest ends, its problems are released to Practice (visibility → public).
 * - Runs at boot and every hour. Idempotent: a unique index on weeklyNumber prevents duplicates
 *   even with several API instances.
 */
import { Contest } from '../models/Contest.js';
import { Problem } from '../models/Problem.js';
import { User } from '../models/User.js';
import { logger } from '../utils/logger.js';

const DAY = Number(process.env.WEEKLY_DAY ?? 0); // 0 = Sunday (UTC)
const HOUR = Number(process.env.WEEKLY_HOUR_UTC ?? 14);
const MINUTE = Number(process.env.WEEKLY_MINUTE_UTC ?? 30);
const DURATION_MIN = Number(process.env.WEEKLY_DURATION_MIN ?? 90);
const SHAPE = [
  ['easy', 100],
  ['medium', 200],
  ['medium', 300],
  ['hard', 400],
];

/** The next weekly start time strictly after `from` */
export function nextWeeklyStart(from = new Date()) {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), HOUR, MINUTE));
  d.setUTCDate(d.getUTCDate() + ((DAY - d.getUTCDay() + 7) % 7));
  if (d <= from) d.setUTCDate(d.getUTCDate() + 7);
  return d;
}

/** The "CodeBattle" system account that hosts weekly contests */
export async function systemUser() {
  const existing = await User.findOne({ username: 'CodeBattle' });
  if (existing) return existing;
  const u = new User({ username: 'CodeBattle', email: 'weekly@codebattle.system' });
  await u.setPassword(crypto.randomUUID() + crypto.randomUUID()); // nobody can log in as it
  return u.save();
}

/** Choose 4 unused reserve problems following SHAPE */
async function pickProblems() {
  const used = await Contest.distinct('problems.slug', { weeklyNumber: { $type: 'number' } });
  const pool = await Problem.find({ pool: 'weekly', releasedAt: null, slug: { $nin: used } })
    .select('slug difficulty')
    .sort({ slug: 1 });
  const picked = [];
  for (const [difficulty, points] of SHAPE) {
    const i = pool.findIndex((p) => p.difficulty === difficulty && !picked.some((x) => x.slug === p.slug));
    const j = i >= 0 ? i : pool.findIndex((p) => !picked.some((x) => x.slug === p.slug)); // fallback: anything left
    if (j < 0) break;
    picked.push({ slug: pool[j].slug, points });
  }
  return picked;
}

/** Make sure the next weekly contest exists. Returns it (or null when the reserve is empty). */
export async function ensureUpcomingWeekly(now = new Date()) {
  const upcoming = await Contest.findOne({ weeklyNumber: { $type: 'number' }, startsAt: { $gt: now } });
  if (upcoming) return upcoming;

  const problems = await pickProblems();
  if (problems.length < SHAPE.length) {
    logger.warn({ available: problems.length }, 'weekly contest: reserve pool is running low. Add problems with pool: "weekly"');
    if (!problems.length) return null;
  }
  const last = await Contest.findOne({ weeklyNumber: { $type: 'number' } }).sort({ weeklyNumber: -1 }).select('weeklyNumber');
  const number = (last?.weeklyNumber ?? 0) + 1;
  const startsAt = nextWeeklyStart(now);
  const owner = await systemUser();
  try {
    const c = await Contest.create({
      slug: `weekly-contest-${number}`,
      title: `Weekly Contest #${number}`,
      description:
        'The official weekly round: four brand-new problems (easy → hard). Partial credit for every test you pass; ties go to whoever got there first.\n\nAfter the contest, the problems join the Practice set.',
      owner: owner._id,
      startsAt,
      endsAt: new Date(startsAt.getTime() + DURATION_MIN * 60_000),
      visibility: 'public',
      proctored: false,
      problems,
      weeklyNumber: number,
    });
    logger.info({ number, startsAt, problems: problems.map((p) => p.slug) }, 'weekly contest scheduled');
    return c;
  } catch (err) {
    if (err?.code === 11000) return Contest.findOne({ weeklyNumber: number }); // another instance won the race
    throw err;
  }
}

/** After a weekly contest ends, publish its problems to Practice */
export async function releaseFinishedWeekly(now = new Date()) {
  const ended = await Contest.find({ weeklyNumber: { $type: 'number' }, endsAt: { $lte: now } }).select('problems');
  const slugs = ended.flatMap((c) => c.problems.map((p) => p.slug));
  if (!slugs.length) return 0;
  const r = await Problem.updateMany(
    { slug: { $in: slugs }, pool: 'weekly', releasedAt: null },
    { $set: { visibility: 'public', releasedAt: now } },
  );
  if (r.modifiedCount) logger.info({ released: r.modifiedCount }, 'weekly problems released to practice');
  return r.modifiedCount;
}

export async function weeklyTick(now = new Date()) {
  await releaseFinishedWeekly(now);
  return ensureUpcomingWeekly(now);
}

/** Start the hourly loop (called from index.js; not in tests) */
export function startWeeklyScheduler() {
  if (process.env.WEEKLY_CONTESTS === 'off') return;
  const run = () => weeklyTick().catch((err) => logger.error({ err: err.message }, 'weekly scheduler failed'));
  run();
  setInterval(run, 60 * 60_000).unref();
}
