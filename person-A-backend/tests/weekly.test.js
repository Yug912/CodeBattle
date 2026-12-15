import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, setupDB, teardownDB } from './helpers.js';
import { Problem } from '../src/models/Problem.js';
import { Contest } from '../src/models/Contest.js';
import { nextWeeklyStart, ensureUpcomingWeekly, weeklyTick } from '../src/services/weekly.js';

beforeAll(setupDB);
afterAll(teardownDB);

const reserve = (slug, difficulty) => ({
  slug,
  title: slug,
  difficulty,
  description: 'reserve problem for the weekly contest',
  samples: [{ input: '1\n', output: '1\n' }],
  hiddenTests: [{ input: '2\n', output: '2\n' }],
  visibility: 'unlisted',
  pool: 'weekly',
});

describe('weekly contests', () => {
  it('schedules on Sundays at 14:30 UTC by default', () => {
    expect(nextWeeklyStart(new Date('2026-11-21T10:00:00Z')).toISOString()).toBe('2026-11-22T14:30:00.000Z'); // Sat → Sun
    expect(nextWeeklyStart(new Date('2026-11-22T14:30:00Z')).toISOString()).toBe('2026-11-29T14:30:00.000Z'); // exactly at start → next week
    expect(nextWeeklyStart(new Date('2026-11-22T09:00:00Z')).toISOString()).toBe('2026-11-22T14:30:00.000Z'); // Sunday morning → today
  });

  it('creates "Weekly Contest #1" from the reserve (easy, medium, medium, hard) exactly once', async () => {
    await Problem.deleteMany({ pool: 'weekly' }); // the seed's real reserve; this test controls the pool itself
    await Problem.insertMany([
      reserve('w-easy-1', 'easy'),
      reserve('w-med-1', 'medium'),
      reserve('w-med-2', 'medium'),
      reserve('w-hard-1', 'hard'),
      reserve('w-easy-2', 'easy'),
    ]);
    const c = await ensureUpcomingWeekly();
    expect(c).toMatchObject({ title: 'Weekly Contest #1', weeklyNumber: 1, visibility: 'public' });
    expect(c.problems.map((p) => [p.slug, p.points])).toEqual([
      ['w-easy-1', 100],
      ['w-med-1', 200],
      ['w-med-2', 300],
      ['w-hard-1', 400],
    ]);
    await ensureUpcomingWeekly();
    expect(await Contest.countDocuments({ weeklyNumber: { $type: 'number' } })).toBe(1);
  });

  it('reserve problems stay secret before the contest (not in practice, not in battles, 404 to strangers)', async () => {
    const list = await api().get('/api/problems');
    expect(list.body.problems.some((p) => p.slug.startsWith('w-'))).toBe(false);
    for (let i = 0; i < 10; i++) {
      const r = await api().get('/api/problems/random?difficulty=easy');
      expect(r.body.problem.slug.startsWith('w-')).toBe(false);
    }
    expect((await api().get('/api/problems/w-easy-1')).status).toBe(404);
    const upcoming = await api().get('/api/contests?status=upcoming');
    expect(upcoming.body.contests.map((c) => c.title)).toContain('Weekly Contest #1');
  });

  it('after it ends: problems are released to practice and #2 is scheduled from what is left', async () => {
    await Contest.updateOne({ weeklyNumber: 1 }, { startsAt: new Date(Date.now() - 3 * 3600_000), endsAt: new Date(Date.now() - 3600_000) });
    const next = await weeklyTick();
    const list = await api().get('/api/problems');
    const released = list.body.problems.filter((p) => p.slug.startsWith('w-')).map((p) => p.slug).sort();
    expect(released).toEqual(['w-easy-1', 'w-hard-1', 'w-med-1', 'w-med-2']);
    expect(next).toMatchObject({ weeklyNumber: 2 });
    expect(next.problems.map((p) => p.slug)).toEqual(['w-easy-2']); // only one left in the reserve
    expect(next.startsAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('released problems stay public when the seed runs again', async () => {
    // the seed sets visibility only on insert ($setOnInsert), so a released problem is not hidden again
    await Problem.updateOne({ slug: 'w-easy-1' }, { $set: { title: 'renamed' }, $setOnInsert: { visibility: 'unlisted' } }, { upsert: true });
    expect((await Problem.findOne({ slug: 'w-easy-1' })).visibility).toBe('public');
  });

  it('does nothing harmful when the reserve is empty', async () => {
    await Contest.updateMany({ weeklyNumber: { $type: 'number' } }, { startsAt: new Date(Date.now() - 3 * 3600_000), endsAt: new Date(Date.now() - 3600_000) });
    const next = await weeklyTick();
    expect(next).toBeNull();
  });
});
