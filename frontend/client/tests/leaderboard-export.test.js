import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { columnName, writeXlsx } from '../src/lib/xlsx';
import { leaderboardSheets, leaderboardXlsx, exportFileName } from '../src/lib/leaderboardExport';

const contest = { title: 'College Cup 2026!', slug: 'college-cup', startsAt: '2026-12-30T10:00:00Z', endsAt: '2026-12-30T12:00:00Z' };
const board = {
  status: 'ended',
  judging: 0,
  problems: [{ slug: 'sum-of-two', points: 100 }, { slug: 'grid', points: 200 }],
  rows: [
    { rank: 1, user: { id: 'a', username: 'amy', rating: 1300 }, score: 250, solved: 2, timeMs: 3_725_000, warnings: 0, problems: { 'sum-of-two': { score: 100, attempts: 1 }, grid: { score: 150, attempts: 3, dryRun: { state: 'partial', pct: 75 } } } },
    { rank: null, disqualified: true, removedFor: 'away', user: { id: 'b', username: 'bob <&>', rating: 1200 }, score: 40, solved: 0, timeMs: 600_000, warnings: 3, problems: {} },
    { rank: 2, finished: true, user: { id: 'c', username: 'cat' }, score: 0, solved: 0, timeMs: 0, warnings: 1 },
  ],
};

describe('leaderboard Excel export', () => {
  it('names columns like Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('puts every participant in one row with per-problem scores, attempts and status', () => {
    const [lb, info] = leaderboardSheets(contest, board);
    expect(lb.rows[0]).toEqual(['Rank', 'Username', 'Rating', 'Score', 'Solved', 'Time (from start)', 'Status', 'Warnings', 'P1 score (of 100)', 'P1 attempts', 'P1 Dry Run %', 'P2 score (of 200)', 'P2 attempts', 'P2 Dry Run %']);
    expect(lb.rows[1]).toEqual([1, 'amy', 1300, 250, 2, '1:02:05', 'Took part', 0, 100, 1, '', 150, 3, 75]);
    expect(lb.rows[2].slice(0, 8)).toEqual(['DQ', 'bob <&>', 1200, 40, 0, '10:00', 'Removed (away from tab)', 3]);
    expect(lb.rows[3][6]).toBe('Finished early');
    expect(info.rows.find((r) => r[0] === 'Results')[1]).toBe('Final');
    expect(info.rows.find((r) => r[0] === 'Participants')[1]).toBe(3);
  });

  it('writes a real .xlsx file that keeps numbers as numbers and escapes text', async () => {
    const blob = await leaderboardXlsx(contest, board);
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    expect(Object.keys(zip.files)).toEqual(expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/styles.xml']));
    const sheet = await zip.file('xl/worksheets/sheet1.xml').async('string');
    expect(sheet).toContain('<c r="D2"><v>250</v></c>'); // score is a number
    expect(sheet).toContain('bob &lt;&amp;&gt;'); // text is escaped
    expect(sheet).toContain('state="frozen"'); // header stays in view
    expect(await zip.file('xl/workbook.xml').async('string')).toContain('name="Leaderboard"');
  });

  it('cleans up sheet names Excel would refuse', async () => {
    const zip = await JSZip.loadAsync(await (await writeXlsx([{ name: 'a/b:c*d?[e]', rows: [['x']] }, { name: 'a/b:c*d?[e]', rows: [['y']] }])).arrayBuffer());
    const wb = await zip.file('xl/workbook.xml').async('string');
    expect(wb).not.toMatch(/name="[^"]*[[\]:*?/\\]/);
    expect(wb.match(/<sheet /g)).toHaveLength(2);
  });

  it('gives the file a tidy name', () => {
    expect(exportFileName(contest)).toBe('college-cup-2026-leaderboard.xlsx');
  });
});
