/** Turns a contest leaderboard (as the host sees it) into Excel sheets */
import { formatElapsed, formatDateTime } from './format';
import { writeXlsx } from './xlsx';

function statusOf(r) {
  if (r.disqualified) return r.removedFor === 'away' ? 'Removed (away from tab)' : 'Removed (warnings)';
  if (r.finished) return 'Finished early';
  return 'Took part';
}

export function leaderboardSheets(contest, board) {
  const problems = board.problems ?? [];
  const dryRun = problems.some((_, i) => board.rows.some((r) => r.problems?.[problems[i].slug]?.dryRun));
  const showWarnings = board.rows.some((r) => r.warnings !== undefined);

  const header = ['Rank', 'Username', 'Rating', 'Score', 'Solved', 'Time (from start)', 'Status'];
  if (showWarnings) header.push('Warnings');
  problems.forEach((p, i) => {
    header.push(`P${i + 1} score (of ${p.points})`, `P${i + 1} attempts`);
    if (dryRun) header.push(`P${i + 1} Dry Run %`);
  });

  const rows = board.rows.map((r) => {
    const row = [r.rank ?? 'DQ', r.user.username, r.user.rating ?? '', r.score, r.solved ?? 0, r.timeMs ? formatElapsed(r.timeMs) : '', statusOf(r)];
    if (showWarnings) row.push(r.warnings ?? 0);
    for (const p of problems) {
      const cell = r.problems?.[p.slug];
      row.push(cell ? cell.score : 0, cell ? cell.attempts : 0);
      if (dryRun) row.push(cell?.dryRun ? cell.dryRun.pct : '');
    }
    return row;
  });

  const info = [
    ['Contest', contest.title],
    ['Starts', formatDateTime(contest.startsAt)],
    ['Ends', formatDateTime(contest.endsAt)],
    ['Participants', board.rows.length],
    ['Removed', board.rows.filter((r) => r.disqualified).length],
    ['Results', board.judging ? `Not final: ${board.judging} submissions were still being judged` : 'Final'],
    ['Exported', formatDateTime(new Date())],
    [],
    ['Problem', 'Points'],
    ...problems.map((p, i) => [`P${i + 1}: ${p.slug}`, p.points]),
  ];

  return [
    { name: 'Leaderboard', rows: [header, ...rows], widths: header.map((h, i) => (i === 1 ? 22 : Math.max(10, Math.min(h.length + 2, 22)))) },
    { name: 'Contest', rows: info, widths: [22, 50] },
  ];
}

export const leaderboardXlsx = (contest, board) => writeXlsx(leaderboardSheets(contest, board));

export const exportFileName = (contest) =>
  `${(contest.title || contest.slug || 'contest').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'contest'}-leaderboard.xlsx`;
