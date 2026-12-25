/**
 * Socket integration (Day 5): a real server in-process, real socket.io clients, and a fake API.
 * Timers are shortened through config overrides.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { io as ioc } from 'socket.io-client';
import { createRealtimeServer } from '../src/server.js';
import { config } from '../src/config.js';

const realFetch = globalThis.fetch;
const apiCalls = [];
// Fair matchmaking: ratings served by the fake API (missing = 404 → 1200, 'down' = network error),
// and optional gates that hold a lookup until the test releases it
const ratings = {};
const ratingGates = {};
const gate = (userId) => {
  let release;
  ratingGates[userId] = new Promise((r) => (release = r));
  return () => release();
};
// Fake API: /problems/random and /internal/matches. Everything else is a real request.
vi.stubGlobal('fetch', async (url, opts = {}) => {
  const u = String(url);
  if (!u.startsWith('http://api.test')) return realFetch(url, opts);
  apiCalls.push({ url: u, method: opts.method ?? 'GET', body: opts.body ? JSON.parse(opts.body) : undefined, headers: opts.headers });
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.includes('/problems/random')) return json({ problem: { slug: 'sum-of-two' } });
  const rating = u.match(/\/internal\/users\/([^/]+)\/rating$/);
  if (rating) {
    const id = decodeURIComponent(rating[1]);
    if (ratingGates[id]) await ratingGates[id];
    if (ratings[id] === 'down') throw new TypeError('fetch failed');
    return ratings[id] == null ? json({ error: 'User not found' }, 404) : json({ rating: ratings[id] });
  }
  if (/\/internal\/problems\/[^/]+\/test-count$/.test(u)) return json({ total: 6 });
  if (u.endsWith('/internal/matches')) {
    const b = JSON.parse(opts.body);
    if (b.bot) return json({ match: { id: 'mbot', ratingChanges: null, unranked: true } }, 201); // bot matches are unranked
    const [p1, p2] = b.players;
    const won = (id) => (b.winnerId == null ? 0 : b.winnerId === id ? 16 : -16);
    return json({ match: { id: 'm1', ratingChanges: { [p1]: { before: 1200, after: 1200 + won(p1), delta: won(p1) }, [p2]: { before: 1200, after: 1200 + won(p2), delta: won(p2) } } } }, 201);
  }
  return json({ error: 'not found' }, 404);
});

let server;
let url;
const sockets = [];

beforeAll(async () => {
  server = createRealtimeServer({
    apiUrl: 'http://api.test/api',
    internalKey: 'test-internal',
    jwtSecret: 'test-secret',
    countdownSec: 1,
    battleDurationSec: 2,
    waitingGraceMs: 300,
    battleGraceMs: 500,
    queueRangeEverySec: 0.2, // ranges widen fast in tests
    queueTickMs: 50,
    botWaitSec: 0, // bots off unless a test turns them on
  });
  const port = await server.listen(0);
  url = `http://localhost:${port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await server.close();
});
beforeEach(() => {
  apiCalls.length = 0;
});

let n = 0;
function connect(userId = `u${++n}`, username = `user${n}`, secret = 'test-secret') {
  const token = jwt.sign({ sub: userId, username }, secret);
  const socket = ioc(url, { auth: { token }, forceNew: true, reconnection: false });
  sockets.push(socket);
  const emit = (ev, payload = {}) => new Promise((r) => socket.emit(ev, payload, r));
  const next = (ev, pred = () => true, ms = 5000) =>
    new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`timeout waiting for ${ev}`)), ms);
      const fn = (p) => {
        if (!pred(p)) return;
        clearTimeout(t);
        socket.off(ev, fn);
        resolve(p);
      };
      socket.on(ev, fn);
    });
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve({ socket, emit, next, userId, username }));
    socket.on('connect_error', (e) => reject(e));
  });
}

const internal = (path, body) =>
  realFetch(`${url}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'content-type': 'application/json', 'x-internal-key': 'test-internal' },
    body: body && JSON.stringify(body),
  });

async function readyRoom() {
  const a = await connect();
  const b = await connect();
  const { room } = await a.emit('room:create', { difficulty: 'easy' });
  await b.emit('room:join', { roomId: room.id });
  const started = Promise.all([a.next('battle:start'), b.next('battle:start')]);
  await a.emit('room:ready', { roomId: room.id, ready: true });
  await b.emit('room:ready', { roomId: room.id, ready: true });
  const [start] = await started;
  return { a, b, roomId: room.id, start };
}

describe('auth', () => {
  it('rejects bad tokens', async () => {
    await expect(connect('x', 'x', 'wrong-secret')).rejects.toThrow('unauthorized');
  });
});

describe('lobby + queue', () => {
  it('broadcasts presence and matches two queued players', async () => {
    const a = await connect();
    const b = await connect();
    const lobby = await a.emit('lobby:join');
    expect(lobby.online.map((u) => u.userId)).toContain(b.userId);

    expect(await a.emit('queue:join', { difficulty: 'medium' })).toMatchObject({ ok: true, position: 1 });
    const found = a.next('match:found');
    const res = await b.emit('queue:join', { difficulty: 'any' });
    expect(res).toMatchObject({ ok: true, matched: true });
    expect((await found).roomId).toBe(res.roomId);
    const { room } = await a.emit('room:join', { roomId: res.roomId });
    expect(room).toMatchObject({ difficulty: 'medium', status: 'waiting' });
    expect(room.players).toHaveLength(2);
  });
});

describe('battle lifecycle', () => {
  it('countdown → start → progress → first AC wins → match recorded → battle:rated', async () => {
    const { a, b, roomId, start } = await readyRoom();
    expect(start).toMatchObject({ roomId, problemSlug: 'sum-of-two', durationSec: 2 });
    expect(apiCalls[0].url).toContain(`excludeSolvedBy=${a.userId},${b.userId}`);

    // the API asks for the room before judging
    const roomRes = await (await internal(`/internal/rooms/${roomId}`)).json();
    expect(roomRes.room.status).toBe('in_progress');

    const progress = a.next('battle:progress');
    await internal('/internal/submission', { roomId, userId: b.userId, verdict: 'WA', passed: 3, total: 13 });
    expect(await progress).toMatchObject({ userId: b.userId, passed: 3, attempts: 1 });

    const ended = b.next('battle:end');
    const rated = b.next('battle:rated');
    await internal('/internal/submission', { roomId, userId: a.userId, verdict: 'AC', passed: 13, total: 13 });
    expect(await ended).toMatchObject({ winnerId: a.userId, reason: 'solved' });
    expect((await rated).ratingChanges[b.userId].delta).toBe(-16);
    expect(apiCalls.find((c) => c.url.endsWith('/internal/matches')).headers['x-internal-key']).toBe('test-internal');

    const late = await internal('/internal/submission', { roomId, userId: b.userId, verdict: 'AC', passed: 13, total: 13 });
    expect(late.status).toBe(409);
  });

  it('timeout: most tests passed wins', async () => {
    const { a, b, roomId } = await readyRoom();
    await internal('/internal/submission', { roomId, userId: b.userId, verdict: 'WA', passed: 5, total: 13 });
    const end = await a.next('battle:end', undefined, 5000);
    expect(end).toMatchObject({ winnerId: b.userId, reason: 'timeout' });
  });

  it('leaving mid-battle forfeits', async () => {
    const { a, b, roomId } = await readyRoom();
    const end = b.next('battle:end');
    await a.emit('room:leave', { roomId });
    expect(await end).toMatchObject({ winnerId: b.userId, reason: 'forfeit' });
  });

  it('disconnecting past the grace period forfeits; reconnecting in time does not', async () => {
    const { a, b, roomId } = await readyRoom();
    // quick blip: reconnect within the grace period
    a.socket.disconnect();
    const back = await connect(a.userId, a.username);
    const rejoin = await back.emit('room:join', { roomId });
    expect(rejoin.room).toMatchObject({ status: 'in_progress', problemSlug: 'sum-of-two' });
    // now drop for good
    const end = b.next('battle:end');
    back.socket.disconnect();
    expect(await end).toMatchObject({ winnerId: b.userId, reason: 'forfeit' });
  });

  it('unready cancels the countdown', async () => {
    const a = await connect();
    const b = await connect();
    const { room } = await a.emit('room:create', {});
    await b.emit('room:join', { roomId: room.id });
    await a.emit('room:ready', { roomId: room.id, ready: true });
    const countdown = a.next('room:countdown');
    await b.emit('room:ready', { roomId: room.id, ready: true });
    await countdown;
    const waiting = a.next('room:state', (s) => s.status === 'waiting');
    await b.emit('room:ready', { roomId: room.id, ready: false });
    await waiting;
    await new Promise((r) => setTimeout(r, 1300));
    expect(apiCalls.some((c) => c.url.includes('/problems/random'))).toBe(false);
  });
});

describe('contests (Day 6)', () => {
  it('watchers get a throttled contest:update when the API reports a submission', async () => {
    const watcher = await connect();
    const outsider = await connect();
    expect(await watcher.emit('contest:watch', { slug: 'weekly-1-ab12' })).toMatchObject({ ok: true });
    expect(await watcher.emit('contest:watch', { slug: '../../etc' })).toMatchObject({ ok: false });
    let outsiderGot = false;
    outsider.socket.on('contest:update', () => (outsiderGot = true));
    let count = 0;
    watcher.socket.on('contest:update', () => count++);
    const first = watcher.next('contest:update');
    // a burst of 3 submissions → one update
    for (let i = 0; i < 3; i++) await internal('/internal/contest-update', { slug: 'weekly-1-ab12' });
    expect(await first).toMatchObject({ slug: 'weekly-1-ab12' });
    await new Promise((r) => setTimeout(r, 700));
    expect(count).toBe(1);
    expect(outsiderGot).toBe(false);
    await watcher.emit('contest:unwatch', { slug: 'weekly-1-ab12' });
  });
});

describe('chat + guards', () => {
  it('trims chat and blocks non-members', async () => {
    const a = await connect();
    const b = await connect();
    const outsider = await connect();
    const { room } = await a.emit('room:create', {});
    await b.emit('room:join', { roomId: room.id });
    const msg = b.next('room:chat');
    await a.emit('room:chat', { roomId: room.id, text: '   hello   ' });
    expect((await msg).text).toBe('hello');
    expect(await outsider.emit('room:chat', { roomId: room.id, text: 'hi' })).toMatchObject({ ok: false });
    expect(await outsider.emit('room:join', { roomId: room.id })).toMatchObject({ ok: false, error: 'Room is full' });
  });

  it('internal endpoints need the key', async () => {
    const res = await realFetch(`${url}/internal/rooms/ABCDEF`);
    expect(res.status).toBe(401);
  });
});

describe('fair matchmaking', () => {
  beforeEach(() => {
    server.state.queue.entries = [];
  });
  const queued = (userId) => server.state.queue.has(userId);

  it('matches close ratings at once, using the rating from the API (with the internal key)', async () => {
    Object.assign(ratings, { 'fm-a': 1250, 'fm-b': 1320 });
    const a = await connect('fm-a', 'fma');
    const b = await connect('fm-b', 'fmb');
    const status = a.next('queue:status');
    expect(await a.emit('queue:join', { difficulty: 'easy', rating: 3000 })).toMatchObject({ ok: true, position: 1, rating: 1250, min: 1150, max: 1350 });
    expect(await status).toMatchObject({ rating: 1250, min: 1150, max: 1350 }); // the client's "rating" is ignored
    const lookup = apiCalls.find((c) => c.url.endsWith('/internal/users/fm-a/rating'));
    expect(lookup.headers['x-internal-key']).toBe('test-internal');

    const found = a.next('match:found');
    const res = await b.emit('queue:join', { difficulty: 'any' });
    expect(res).toMatchObject({ ok: true, matched: true });
    expect((await found).roomId).toBe(res.roomId);
    expect(server.state.rooms.get(res.roomId).difficulty).toBe('easy');
  });

  it('far ratings wait, see their range widen, and are matched by the timer later', async () => {
    Object.assign(ratings, { 'fm-c': 1200, 'fm-d': 1500 });
    const c = await connect('fm-c', 'fmc');
    const d = await connect('fm-d', 'fmd');
    expect(await c.emit('queue:join')).toMatchObject({ position: 1, min: 1100, max: 1300 });
    expect(await d.emit('queue:join')).toMatchObject({ position: 2, min: 1400, max: 1600 });
    const wider = await c.next('queue:status', (s) => s.max >= 1350);
    expect(wider.min).toBe(1200 - (wider.max - 1200)); // symmetric range
    const [fc, fd] = await Promise.all([c.next('match:found'), d.next('match:found')]);
    expect(fc.roomId).toBe(fd.roomId);
    expect(queued('fm-c') || queued('fm-d')).toBe(false);
  });

  it('leaving while the rating lookup runs never queues the player', async () => {
    const release = gate('fm-e');
    const e = await connect('fm-e', 'fme');
    const join = e.emit('queue:join');
    await new Promise((r) => setTimeout(r, 30));
    await e.emit('queue:leave');
    release();
    expect(await join).toEqual({ ok: true, queued: false });
    expect(queued('fm-e')).toBe(false);
  });

  it('a double click queues the player once (both clicks get the same answer)', async () => {
    ratings['fm-f'] = 1400;
    const release = gate('fm-f');
    const f = await connect('fm-f', 'fmf');
    const first = f.emit('queue:join', { difficulty: 'easy' });
    const second = f.emit('queue:join', { difficulty: 'hard' });
    await new Promise((r) => setTimeout(r, 30));
    release();
    const [r1, r2] = await Promise.all([first, second]);
    expect(r1).toEqual(r2);
    expect(r1).toMatchObject({ position: 1, rating: 1400 });
    expect(server.state.queue.entries.filter((x) => x.userId === 'fm-f')).toHaveLength(1);
    expect(server.state.queue.get('fm-f').difficulty).toBe('hard'); // the latest click wins
    await f.emit('queue:leave');
  });

  it('disconnecting or entering a room during the lookup cancels it', async () => {
    const releaseG = gate('fm-g');
    const g = await connect('fm-g', 'fmg');
    g.emit('queue:join');
    await new Promise((r) => setTimeout(r, 30));
    g.socket.disconnect();
    await new Promise((r) => setTimeout(r, 30));
    releaseG();
    await new Promise((r) => setTimeout(r, 30));
    expect(queued('fm-g')).toBe(false);

    const releaseH = gate('fm-h');
    const h = await connect('fm-h', 'fmh');
    const join = h.emit('queue:join');
    await new Promise((r) => setTimeout(r, 30));
    const { room } = await h.emit('room:create', { difficulty: 'easy' });
    releaseH();
    expect(await join).toEqual({ ok: true, queued: false });
    expect(queued('fm-h')).toBe(false);
    await h.emit('room:leave', { roomId: room.id });
  });

  it('uses 1200 when the API is down', async () => {
    ratings['fm-i'] = 'down';
    const i = await connect('fm-i', 'fmi');
    expect(await i.emit('queue:join')).toMatchObject({ position: 1, rating: 1200, min: 1100, max: 1300 });
    await i.emit('queue:leave');
  });

  it('stops the matchmaking timer when the server closes', async () => {
    const setSpy = vi.spyOn(globalThis, 'setInterval');
    const clearSpy = vi.spyOn(globalThis, 'clearInterval');
    const other = createRealtimeServer({ queueTickMs: 1000 });
    const ticker = setSpy.mock.results.at(-1).value;
    await other.close();
    expect(clearSpy).toHaveBeenCalledWith(ticker);
    setSpy.mockRestore();
    clearSpy.mockRestore();
  });
});

describe('CPU opponent', () => {
  beforeEach(() => {
    server.state.queue.entries = [];
  });
  afterEach(() => {
    config.botWaitSec = 0;
    config.botSpeed = 1;
  });
  const matchCalls = () => apiCalls.filter((c) => c.url.endsWith('/internal/matches'));

  /** Queue alone until the bot comes, join the room, and (optionally) start the battle */
  async function botRoom(userId, { rating = 1300, start = true } = {}) {
    ratings[userId] = rating;
    config.botWaitSec = 0.2;
    const h = await connect(userId, userId);
    const found = h.next('match:found');
    expect(await h.emit('queue:join', { difficulty: 'easy' })).toMatchObject({ position: 1, botWaitSec: 0.2 });
    const { roomId, bot } = await found;
    expect(bot).toBe(true);
    const { room } = await h.emit('room:join', { roomId });
    const botPlayer = room.players.find((p) => p.isBot);
    if (!start) return { h, room, botPlayer };
    const began = h.next('battle:start');
    await h.emit('room:ready', { roomId, ready: true });
    await began;
    return { h, room, botPlayer };
  }

  it('joins after the wait: labelled, ready, rated within ±50, unranked; the human still clicks Ready', async () => {
    const { room, botPlayer } = await botRoom('cpu-a', { start: false });
    expect(room.players).toHaveLength(2);
    expect(room.unranked).toBe(true);
    expect(botPlayer).toMatchObject({ isBot: true, ready: true, connected: true });
    expect(botPlayer.username).toMatch(/Bot$/);
    expect(Math.abs(botPlayer.rating - 1300)).toBeLessThanOrEqual(50);
    expect(room.players.find((p) => !p.isBot)).toMatchObject({ userId: 'cpu-a', ready: false });
    expect(room.hostId).toBe('cpu-a');
    expect(room.status).toBe('waiting');
  });

  it('a human match first cancels the bot', async () => {
    config.botWaitSec = 0.4;
    const a = await connect('cpu-h1', 'h1');
    const b = await connect('cpu-h2', 'h2');
    await a.emit('queue:join');
    const res = await b.emit('queue:join');
    expect(res).toMatchObject({ matched: true });
    await new Promise((r) => setTimeout(r, 600));
    expect(server.state.rooms.get(res.roomId).players.some((p) => p.isBot)).toBe(false);
    expect([...server.state.rooms.rooms.values()].filter((r) => r.players.some((p) => p.userId === 'cpu-h1'))).toHaveLength(1);
  });

  it('can win: realistic progress through battle:progress, then solved; recorded as a bot win, unranked', async () => {
    config.botSpeed = 1500; // ~0.24 s to solve an easy problem
    const { h, botPlayer, room } = await botRoom('cpu-b');
    const progress = [];
    h.socket.on('battle:progress', (p) => p.userId === botPlayer.userId && progress.push(p));
    const rated = h.next('battle:rated');
    const end = await h.next('battle:end');
    expect(end).toMatchObject({ winnerId: botPlayer.userId, reason: 'solved' });
    expect(progress.at(-1)).toMatchObject({ verdict: 'AC', passed: 6, total: 6 });
    expect(progress.length).toBeGreaterThanOrEqual(2);
    expect(progress.slice(0, -1).every((p) => p.verdict === 'WA' && p.passed < 6)).toBe(true);

    const body = matchCalls().at(-1).body;
    expect(body).toMatchObject({ roomId: room.id, players: ['cpu-b'], winnerId: null, botWon: true, bot: { username: botPlayer.username, rating: botPlayer.rating } });
    expect(await rated).toMatchObject({ unranked: true, ratingChanges: {} });
  });

  it('can lose: the human solves first, and the bot stops', async () => {
    const { h, botPlayer, room } = await botRoom('cpu-c'); // speed 1: minutes away from solving
    const end = h.next('battle:end');
    expect((await internal('/internal/submission', { roomId: room.id, userId: 'cpu-c', verdict: 'AC', passed: 6, total: 6 })).status).toBe(200);
    expect(await end).toMatchObject({ winnerId: 'cpu-c', reason: 'solved' });
    expect(matchCalls().at(-1).body).toMatchObject({ players: ['cpu-c'], winnerId: 'cpu-c', botWon: false });
    const live = server.state.rooms.get(room.id);
    expect(live.botTimers).toEqual([]);
    expect(server.state.rooms.roomOf(botPlayer.userId)).toBeUndefined();
  });

  it('timeout: a bot too slow to solve still makes partial progress, and wins on more tests passed', async () => {
    const { h, botPlayer } = await botRoom('cpu-d');
    const progress = [];
    h.socket.on('battle:progress', (p) => p.userId === botPlayer.userId && progress.push(p));
    const end = await h.next('battle:end', () => true, 6000);
    expect(end.reason).toBe('timeout');
    expect(progress.length).toBeGreaterThan(0);
    expect(progress.every((p) => p.passed < 6)).toBe(true);
    expect(end.winnerId).toBe(botPlayer.userId);
    expect(matchCalls().at(-1).body).toMatchObject({ botWon: true, winnerId: null, reason: 'timeout' });
  });

  it('forfeit: the human leaving gives the bot the win, and no bot timers or room ownership remain', async () => {
    const { h, botPlayer, room } = await botRoom('cpu-e');
    const end = h.next('battle:end');
    await h.emit('room:leave', { roomId: room.id });
    expect(await end).toMatchObject({ winnerId: botPlayer.userId, reason: 'forfeit' });
    expect(matchCalls().at(-1).body).toMatchObject({ botWon: true, reason: 'forfeit' });
    const live = server.state.rooms.get(room.id);
    expect(live?.botTimers ?? []).toEqual([]);
    expect(server.state.rooms.roomOf(botPlayer.userId)).toBeUndefined();
    expect(server.state.rooms.roomOf('cpu-e')).toBeUndefined();
  });

  it('the human leaving before the battle deletes the room (the bot never becomes host)', async () => {
    const { h, room } = await botRoom('cpu-f', { start: false });
    await h.emit('room:leave', { roomId: room.id });
    expect(server.state.rooms.get(room.id)).toBeUndefined();
  });

  it('server close clears every bot timer', async () => {
    const other = createRealtimeServer();
    const fired = vi.fn();
    const room = { id: 'ZZZZZZ', players: [], botTimers: [setTimeout(fired, 50)] };
    other.state.rooms.rooms.set(room.id, room);
    await other.close();
    await new Promise((r) => setTimeout(r, 100));
    expect(fired).not.toHaveBeenCalled();
    expect(room.botTimers).toEqual([]);
  });
});

