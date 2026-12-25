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

describe('internal rating lookup (fair matchmaking)', () => {
  let u;
  beforeAll(async () => {
    u = await makeUser('rater');
  });

  it("needs the internal key and returns the player's rating from the database", async () => {
    expect((await api().get(`/api/internal/users/${u.user.id}/rating`)).status).toBe(401);
    expect((await api().get(`/api/internal/users/${u.user.id}/rating`).set({ 'x-internal-key': 'nope' })).status).toBe(401);
    const ok = await api().get(`/api/internal/users/${u.user.id}/rating`).set(INTERNAL);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ rating: 1200 });
  });

  it('400 for a bad id, 404 for an unknown user', async () => {
    expect((await api().get('/api/internal/users/not-an-id/rating').set(INTERNAL)).status).toBe(400);
    expect((await api().get('/api/internal/users/507f1f77bcf86cd799439011/rating').set(INTERNAL)).status).toBe(404);
  });
});


describe('CPU opponent matches (unranked)', () => {
  let h;
  let other;
  beforeAll(async () => {
    h = await makeUser('botfan');
    other = await makeUser('botfan2');
  });
  const botBody = (roomId, extra) => ({ ...matchBody(roomId, [h.user.id], null, 'solved'), bot: { username: 'Byte', rating: 1230 }, ...extra });

  it('records a bot win as a loss for the human, with no Elo or W/L/D change', async () => {
    const res = await api().post('/api/internal/matches').set(INTERNAL).send(botBody('BOT1', { botWon: true }));
    expect(res.status).toBe(201);
    expect(res.body.match).toMatchObject({ players: [h.user.id], winnerId: null, botWon: true, unranked: true, bot: { username: 'Byte', rating: 1230 }, ratingChanges: null });

    await api().post('/api/internal/matches').set(INTERNAL).send(botBody('BOT2', { winnerId: h.user.id, reason: 'timeout' }));
    await api().post('/api/internal/matches').set(INTERNAL).send(botBody('BOT3', { reason: 'timeout' })); // a real draw

    const prof = await api().get(`/api/users/${h.user.username}`);
    expect(prof.body.user).toMatchObject({ rating: 1200, wins: 0, losses: 0, draws: 0 });
    const byRoom = Object.fromEntries(prof.body.recentMatches.map((m) => [m.id, m]));
    const results = prof.body.recentMatches.map((m) => m.result).sort();
    expect(results).toEqual(['draw', 'loss', 'win']);
    const loss = Object.values(byRoom).find((m) => m.result === 'loss');
    expect(loss).toMatchObject({ opponent: { username: 'Byte', bot: true }, unranked: true, ratingDelta: null });
    expect(prof.body.ratingHistory).toEqual([]);

    const mine = await api().get('/api/matches/mine').set(h.auth);
    expect(mine.body.matches.every((m) => m.unranked && m.bot.username === 'Byte')).toBe(true);
  });

  it('rejects inconsistent bot matches', async () => {
    expect((await api().post('/api/internal/matches').set(INTERNAL).send({ ...botBody('BOT4'), players: [h.user.id, other.user.id] })).status).toBe(400);
    expect((await api().post('/api/internal/matches').set(INTERNAL).send(botBody('BOT5', { botWon: true, winnerId: h.user.id }))).status).toBe(400);
    expect((await api().post('/api/internal/matches').set(INTERNAL).send({ ...matchBody('BOT6', [h.user.id], null), botWon: true })).status).toBe(400);
  });

  it('exposes only the test count of a problem, to the realtime service', async () => {
    expect((await api().get('/api/internal/problems/sum-of-two/test-count')).status).toBe(401);
    const res = await api().get('/api/internal/problems/sum-of-two/test-count').set(INTERNAL);
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual(['total']);
    expect(res.body.total).toBeGreaterThan(1);
    expect((await api().get('/api/internal/problems/nope-nope/test-count').set(INTERNAL)).status).toBe(404);
  });
});
