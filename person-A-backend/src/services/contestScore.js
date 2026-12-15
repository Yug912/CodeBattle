/**
 * Contest scoring (Day 6), HackerRank-style:
 *  - each submission scores points × passed / total
 *  - your score on a problem = your BEST submission (score never goes down)
 *  - total = sum over problems
 *  - ties: whoever reached their total first (time of the last score improvement, from contest start) ranks higher
 * Only submissions made between startsAt and endsAt count.
 */
import { Submission } from '../models/Submission.js';

export async function computeLeaderboard(contest) {
  const subs = await Submission.find({
    contestSlug: contest.slug,
    createdAt: { $gte: contest.startsAt, $lte: contest.endsAt },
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
  return out;
}
