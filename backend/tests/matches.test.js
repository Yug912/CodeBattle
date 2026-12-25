import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, INTERNAL, makeUser, setupDB, teardownDB } from './helpers.js';

beforeAll(setupDB);
afterAll(teardownDB);

const matchBody = (roomId, players, winnerId, reason = 'solved') => ({
  roomId,
  problemSlug: 'sum-of-two',
  players,
  winnerId,
  reason,
  startedAt: Date.now() - 60_000,
  endedAt: Date.now(),
  progress: {},
});

describe('matches, Elo, leaderboard, profiles', () => {
  let a;
  let b;
  beforeAll(async () => {
    a = await makeUser('ann');
    b = await makeUser('ben');
  });

  it('internal endpoint needs the key', async () => {
    const res = await api().post('/api/internal/matches').send(matchBody('R1', [a.user.id, b.user.id], a.user.id));
    expect(res.status).toBe(401);
    const wrong = await api().post('/api/internal/matches').set({ 'x-internal-key': 'nope' }).send({});
    expect(wrong.status).toBe(401);
  });

  it('records a match, applies Elo once, and stays idempotent', async () => {
    const body = matchBody('R1', [a.user.id, b.user.id], a.user.id);
    const first = await api().post('/api/internal/matches').set(INTERNAL).send(body);
    expect(first.status).toBe(201);
    expect(first.body.match.ratingChanges[a.user.id]).toEqual({ before: 1200, after: 1216, delta: 16 });
    expect(first.body.match.ratingChanges[b.user.id]).toEqual({ before: 1200, after: 1184, delta: -16 });

    const retry = await api().post('/api/internal/matches').set(INTERNAL).send(body);
    expect(retry.status).toBe(200);
    const me = await api().get('/api/auth/me').set(a.auth);
    expect(me.body.user).toMatchObject({ rating: 1216, wins: 1, losses: 0 });
  });

  it('draws count as draws', async () => {
    await api().post('/api/internal/matches').set(INTERNAL).send(matchBody('R2', [a.user.id, b.user.id], null, 'timeout'));
    const me = await api().get('/api/auth/me').set(b.auth);
    expect(me.body.user.draws).toBe(1);
    expect(me.body.user.rating).toBeGreaterThan(1184); // lower-rated player gains from a draw
  });

  it('rejects a winner who is not a player', async () => {
    const outsider = await makeUser('out');
    const res = await api().post('/api/internal/matches').set(INTERNAL).send(matchBody('R3', [a.user.id, b.user.id], outsider.user.id));
    expect(res.status).toBe(400);
  });

  it('leaderboard is ordered by rating', async () => {
    const res = await api().get('/api/leaderboard');
    const ratings = res.body.players.map((p) => p.rating);
    expect(ratings).toEqual([...ratings].sort((x, y) => y - x));
    expect(res.body.players[0]).toMatchObject({ rank: 1, username: a.user.username });
    expect(JSON.stringify(res.body)).not.toMatch(/email/);
  });

  it('profile shows stats, history and rating chart data', async () => {
    const res = await api().get(`/api/users/${a.user.username.toUpperCase()}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBeUndefined();
    expect(res.body.stats).toMatchObject({ rank: 1, matches: 2 });
    expect(res.body.recentMatches[0]).toMatchObject({ result: 'draw', opponent: { username: b.user.username } });
    expect(res.body.recentMatches[1]).toMatchObject({ result: 'win', ratingDelta: 16 });
    expect(res.body.ratingHistory.map((p) => p.rating)).toEqual([1200, 1216, res.body.user.rating]);
    expect((await api().get('/api/users/nobody_here')).status).toBe(404);
  });

  it('/matches/mine lists my matches', async () => {
    const res = await api().get('/api/matches/mine').set(a.auth);
    expect(res.body.matches).toHaveLength(2);
  });
});
