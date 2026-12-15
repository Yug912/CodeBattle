/**
 * Socket integration (Day 5): a real server in-process, real socket.io clients, and a fake API.
 * Timers are shortened through config overrides.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { io as ioc } from 'socket.io-client';
import { createRealtimeServer } from '../src/server.js';

const realFetch = globalThis.fetch;
const apiCalls = [];
// Fake API: /problems/random and /internal/matches. Everything else is a real request.
vi.stubGlobal('fetch', async (url, opts = {}) => {
  const u = String(url);
  if (!u.startsWith('http://api.test')) return realFetch(url, opts);
  apiCalls.push({ url: u, method: opts.method ?? 'GET', body: opts.body ? JSON.parse(opts.body) : undefined, headers: opts.headers });
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (u.includes('/problems/random')) return json({ problem: { slug: 'sum-of-two' } });
  if (u.endsWith('/internal/matches')) {
    const b = JSON.parse(opts.body);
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
