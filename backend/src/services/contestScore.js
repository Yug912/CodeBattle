/**
 * Contest scoring (Day 6), HackerRank-style:
 *  - each submission scores points × passed / total
 *  - your score on a problem = your BEST submission (score never goes down)
 *  - total = sum over problems
 *  - ties: whoever reached their total first (time of the last score improvement, from contest start) ranks higher
 * Only submissions made between startsAt and endsAt count.
 *
 * Dry Run contests: a submission scores points × codeShare × passed / total (set when it was judged), and each correct
 * Dry Run answer adds its share of the points. A correct answer is a score improvement for tie-breaks.
 */
import { Submission } from '../models/Submission.js';
import { env } from '../config/env.js';
import { DryRunAttempt } from '../models/DryRunAttempt.js';

const round2 = (n) => Math.round(n * 100) / 100;

/** Dry Run attempts by user and problem (empty when the contest has no Dry Run, so old scores are unchanged) */
async function dryRunAttempts(contest, userId) {
  if (!contest.dryRun?.enabled) return new Map();
  const list = await DryRunAttempt.find({ contestSlug: contest.slug, ...(userId && { user: userId }) })
    .select('user problemSlug codeShare earnedPct lastCorrectAt finishReason')
    .lean();
  return new Map(list.map((a) => [`${a.user}:${a.problemSlug}`, a]));
}

/** Adds a Dry Run attempt to a problem cell: points earned, and a partial (yellow) or full (green) mark */
function applyDryRun(cell, attempt, points, startMs, contestShare) {
  if (!cell.solved) return;
  const codeShare = attempt?.codeShare ?? contestShare;
  if (attempt?.earnedPct > 0) {
    cell.score = round2(cell.score + (points * attempt.earnedPct) / 100);
    if (attempt.lastCorrectAt) cell.bestAtMs = Math.max(cell.bestAtMs ?? 0, new Date(attempt.lastCorrectAt).getTime() - startMs);
  }
  cell.dryRun = {
    state: attempt?.finishReason === 'answered' ? 'full' : 'partial',
    pct: round2(codeShare + (attempt?.earnedPct ?? 0)),
  };
}

// Leaderboard cache: with 1,000 people reloading after every submission, work it out once per contest
// every few seconds (LEADERBOARD_CACHE_MS) and give everyone the same result.
const boardCache = new Map(); // slug -> { at, promise }
export function clearLeaderboardCache(slug) {
  if (slug) boardCache.delete(slug);
  else boardCache.clear();
}

export function computeLeaderboard(contest) {
  const ttl = env.leaderboardCacheMs;
  if (!ttl) return buildLeaderboard(contest);
  const hit = boardCache.get(contest.slug);
  if (hit && Date.now() - hit.at < ttl) return hit.promise;
  const promise = buildLeaderboard(contest);
  boardCache.set(contest.slug, { at: Date.now(), promise });
  promise.catch(() => boardCache.delete(contest.slug));
  return promise;
}

// submissions still in the judge queue have no score yet (older ones have no state: judged)
const JUDGED = { state: { $nin: ['queued', 'running', 'error'] } };

async function buildLeaderboard(contest) {
  const subs = await Submission.find({
    contestSlug: contest.slug,
    createdAt: { $gte: contest.startsAt, $lte: contest.endsAt },
    ...JUDGED,
  })
    .select('user problemSlug score verdict createdAt')
    .sort({ createdAt: 1 })
    .lean();

  const start = contest.startsAt.getTime();
  const rows = new Map(); // userId -> row
  const rowFor = (userId) => {
    if (!rows.has(userId)) rows.set(userId, { userId, score: 0, solved: 0, lastImprovementMs: 0, problems: {} });
    return rows.get(userId);
  };
  // every participant appears, even with no submissions
  for (const p of contest.participants) rowFor((p.user?._id ?? p.user).toString()).disqualified = !!p.disqualified;

  for (const s of subs) {
    const row = rowFor(s.user.toString());
    const cell = (row.problems[s.problemSlug] ??= { score: 0, attempts: 0, solved: false, bestAtMs: null });
    cell.attempts += 1;
    if ((s.score ?? 0) > cell.score) {
      cell.score = s.score;
      cell.bestAtMs = s.createdAt.getTime() - start;
    }
    if (s.verdict === 'AC') cell.solved = true;
  }

  if (contest.dryRun?.enabled) {
    const attempts = await dryRunAttempts(contest);
    const points = Object.fromEntries(contest.problems.map((p) => [p.slug, p.points]));
    for (const row of rows.values()) {
      for (const [slug, cell] of Object.entries(row.problems)) applyDryRun(cell, attempts.get(`${row.userId}:${slug}`), points[slug] ?? 0, start, contest.dryRun.codeShare);
    }
  }

  for (const row of rows.values()) {
    for (const cell of Object.values(row.problems)) {
      row.score += cell.score;
      if (cell.solved) row.solved += 1;
      if (cell.bestAtMs != null && cell.score > 0) row.lastImprovementMs = Math.max(row.lastImprovementMs, cell.bestAtMs);
    }
    row.score = Math.round(row.score * 100) / 100;
  }

  const sorted = [...rows.values()].sort(
    (a, b) =>
      !!a.disqualified - !!b.disqualified || // disqualified players sink to the bottom, unranked
      b.score - a.score ||
      (a.score > 0 ? a.lastImprovementMs - b.lastImprovementMs : 0),
  );
  // Standard competition ranking: equal score and equal time share a rank (1, 1, 3)
  let rank = 0;
  sorted.forEach((row, i) => {
    if (row.disqualified) return (row.rank = null);
    const prev = sorted[i - 1];
    const tie = prev && prev.score === row.score && (row.score === 0 || prev.lastImprovementMs === row.lastImprovementMs);
    rank = tie ? rank : i + 1;
    row.rank = rank;
  });
  return sorted;
}

/** Best score per problem for one user (for "your score" columns) */
export async function myScores(contest, userId) {
  const subs = await Submission.find({
    contestSlug: contest.slug,
    user: userId,
    createdAt: { $gte: contest.startsAt, $lte: contest.endsAt },
    ...JUDGED,
  })
    .select('problemSlug score verdict')
    .lean();
  const out = {};
  for (const s of subs) {
    const c = (out[s.problemSlug] ??= { score: 0, attempts: 0, solved: false });
    c.attempts += 1;
    c.score = Math.max(c.score, s.score ?? 0);
    if (s.verdict === 'AC') c.solved = true;
  }
  if (contest.dryRun?.enabled) {
    const attempts = await dryRunAttempts(contest, userId);
    for (const p of contest.problems) {
      if (out[p.slug]) applyDryRun(out[p.slug], attempts.get(`${userId}:${p.slug}`), p.points, contest.startsAt.getTime(), contest.dryRun.codeShare);
      delete out[p.slug]?.bestAtMs;
    }
  }
  return out;
}
