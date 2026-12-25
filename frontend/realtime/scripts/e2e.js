/**
 * End-to-end test across API + realtime. Simulates two players.
 * Needs both services running. For a fast run, start realtime with BATTLE_DURATION_SEC=8 COUNTDOWN_SEC=1.
 *   node scripts/e2e.js
 */
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:4000/api';
const RT = process.env.REALTIME_URL ?? 'http://localhost:4001';
const run = Date.now().toString(36);
let failures = 0;

const check = (cond, msg) => {
  console.log(`${cond ? '✓' : '✗'} ${msg}`);
  if (!cond) failures++;
};

async function http(path, { method = 'GET', body, token } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

async function player(name) {
  const { data } = await http('/auth/register', {
    method: 'POST',
    body: { username: `${name}_${run}`.slice(0, 20), email: `${name}.${run}@e2e.test`, password: 'secret123' },
  });
  return connect({ ...data });
}

function connect(p) {
  const socket = io(RT, { auth: { token: p.token }, forceNew: true, reconnection: false });
  const events = [];
  socket.onAny((event, payload) => events.push({ event, payload }));
  const emit = (event, payload = {}) => new Promise((r) => socket.emit(event, payload, r));
  /** wait for an event that matches the predicate (checks past events first) */
  const waitFor = (event, pred = () => true, ms = 15000) =>
    new Promise((resolve, reject) => {
      const found = events.find((e) => e.event === event && pred(e.payload));
      if (found) return resolve(found.payload);
      const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
      const fn = (payload) => {
        if (!pred(payload)) return;
        clearTimeout(t);
        socket.off(event, fn);
        resolve(payload);
      };
      socket.on(event, fn);
    });
  return new Promise((resolve, reject) => {
    socket.on('connect', () => resolve({ ...p, socket, emit, waitFor, events }));
    socket.on('connect_error', reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const AC = {
  'sum-of-two': 'a,b=map(int,input().split())\nprint(a+b)',
  'reverse-words': 'print(" ".join(input().split()[::-1]))',
};

async function startBattle(a, b, roomId) {
  await a.emit('room:ready', { roomId, ready: true });
  await b.emit('room:ready', { roomId, ready: true });
  const start = await a.waitFor('battle:start', (p) => p.roomId === roomId);
  await b.waitFor('battle:start', (p) => p.roomId === roomId);
  return start;
}

// ------------------------------------------------------------------
console.log('— auth & presence');
const bad = await new Promise((r) => {
  const s = io(RT, { auth: { token: 'garbage' }, reconnection: false, forceNew: true });
  s.on('connect_error', (e) => r(e.message));
  s.on('connect', () => r('connected?!'));
});
check(bad === 'unauthorized', 'bad token rejected');

const alice = await player('alice');
const bob = await player('bob');
const lobby = await alice.emit('lobby:join');
check(lobby.ok && lobby.online.some((u) => u.userId === bob.user.id), 'alice sees bob online');

// ------------------------------------------------------------------
console.log('— private room: create, join, chat, ready, battle, WA then AC');
const created = await alice.emit('room:create', { difficulty: 'easy' });
const roomId = created.room.id;
check(created.ok && roomId.length === 6, `room created (${roomId})`);
const third = await player('carol');
const joined = await bob.emit('room:join', { roomId: roomId.toLowerCase() });
check(joined.ok && joined.room.players.length === 2, 'bob joined (case-insensitive code)');
const full = await third.emit('room:join', { roomId });
check(!full.ok && full.error === 'Room is full', 'third player rejected: room full');

await alice.emit('room:chat', { roomId, text: '  gl hf  ' });
const chat = await bob.waitFor('room:chat');
check(chat.text === 'gl hf' && chat.from === alice.user.username, 'chat delivered and trimmed');

// unready during countdown cancels it
await alice.emit('room:ready', { roomId, ready: true });
const premature = await alice.emit('room:ready', { roomId, ready: false });
check(premature.ok, 'unready ok');

const start = await startBattle(alice, bob, roomId);
check(['sum-of-two', 'reverse-words'].includes(start.problemSlug), `battle started on ${start.problemSlug}`);
check(alice.events.some((e) => e.event === 'room:countdown'), 'countdown emitted');

// security: carol (not in battle) can't submit to it; wrong problem rejected
const notPlayer = await http('/submissions', {
  method: 'POST',
  token: third.token,
  body: { problemSlug: start.problemSlug, language: 'python', code: 'print(1)', roomId },
});
check(notPlayer.status === 403, `non-player submission → 403 (${notPlayer.status})`);
const wrongProb = await http('/submissions', {
  method: 'POST',
  token: alice.token,
  body: { problemSlug: 'max-subarray', language: 'python', code: 'print(1)', roomId },
});
check(wrongProb.status === 400, `wrong-problem submission → 400 (${wrongProb.status})`);

const wa = await http('/submissions', {
  method: 'POST',
  token: bob.token,
  body: { problemSlug: start.problemSlug, language: 'python', code: 'print("nope")', roomId },
});
check(wa.data.submission?.verdict === 'WA', 'bob WA');
const prog = await alice.waitFor('battle:progress', (p) => p.userId === bob.user.id);
check(prog.verdict === 'WA' && prog.attempts === 1, 'alice sees bob progress');

const ac = await http('/submissions', {
  method: 'POST',
  token: alice.token,
  body: { problemSlug: start.problemSlug, language: 'python', code: AC[start.problemSlug], roomId },
});
check(ac.data.submission?.verdict === 'AC', 'alice AC');
const end = await bob.waitFor('battle:end', (p) => p.roomId === roomId);
check(end.winnerId === alice.user.id && end.reason === 'solved', 'battle:end → alice wins (solved)');

const late = await http('/submissions', {
  method: 'POST',
  token: bob.token,
  body: { problemSlug: start.problemSlug, language: 'python', code: AC[start.problemSlug], roomId },
});
check(late.status === 400, 'submission after battle end rejected');

await sleep(500);
const m = await http('/matches/mine', { token: alice.token });
check(m.data.matches?.[0]?.roomId === roomId && m.data.matches[0].winnerId === alice.user.id, 'match recorded in API');
const me = await http('/auth/me', { token: alice.token });
check(me.data.user.wins === 1, 'alice wins = 1');
const bobMe = await http('/auth/me', { token: bob.token });
check(bobMe.data.user.losses === 1, 'bob losses = 1');

await alice.emit('room:leave', { roomId });
await bob.emit('room:leave', { roomId });

// ------------------------------------------------------------------
console.log('— matchmaking queue, reconnect, forfeit');
const q1 = await alice.emit('queue:join', { difficulty: 'easy' });
check(q1.ok && q1.position === 1, 'alice queued');
const q2 = await bob.emit('queue:join', { difficulty: 'any' });
check(q2.ok && q2.matched, 'bob matched with alice (any ↔ easy)');
const found = await alice.waitFor('match:found');
check(found.roomId === q2.roomId, 'alice got match:found');
const room2 = found.roomId;
await startBattle(alice, bob, room2);

// alice drops and comes back: state restored, opponent sees disconnect
alice.socket.disconnect();
const discState = await bob.waitFor('room:state', (s) => s.players.some((p) => p.userId === alice.user.id && !p.connected));
check(!!discState.players.find((p) => p.userId === alice.user.id).disconnectDeadline, 'bob sees alice disconnected + deadline');
const alice2 = await connect(alice);
const rejoin = await alice2.emit('room:join', { roomId: room2 });
check(rejoin.ok && rejoin.room.status === 'in_progress' && rejoin.room.problemSlug, 'alice rejoined in-progress battle');
const backState = await bob.waitFor('room:state', (s) => s.players.every((p) => p.connected));
check(!!backState, 'bob sees alice reconnected');
const lob = await alice2.emit('lobby:join');
check(lob.currentRoomId === room2, 'lobby:join reports current room (for client restore)');

// bob forfeits by leaving
await bob.emit('room:leave', { roomId: room2 });
const end2 = await alice2.waitFor('battle:end', (p) => p.roomId === room2);
check(end2.winnerId === alice.user.id && end2.reason === 'forfeit', 'bob left → alice wins by forfeit');
await alice2.emit('room:leave', { roomId: room2 });

// ------------------------------------------------------------------
console.log('— timeout');
const r3 = (await alice2.emit('room:create', { difficulty: 'easy' })).room.id;
await bob.emit('room:join', { roomId: r3 });
const s3 = await startBattle(alice2, bob, r3);
await http('/submissions', {
  method: 'POST',
  token: bob.token,
  body: { problemSlug: s3.problemSlug, language: 'python', code: 'print(0)', roomId: r3 },
});
const end3 = await alice2.waitFor('battle:end', (p) => p.roomId === r3, s3.durationSec * 1000 + 5000);
check(end3.reason === 'timeout', `timeout after ${s3.durationSec}s (winner: ${end3.winnerId === bob.user.id ? 'bob' : end3.winnerId ?? 'draw'})`);

// ------------------------------------------------------------------
console.log('— internal endpoints are protected');
const noKey = await fetch(`${RT}/internal/rooms/${r3}`);
check(noKey.status === 401, 'realtime /internal without key → 401');
const noKeyApi = await http('/internal/matches', { method: 'POST', body: {} });
check(noKeyApi.status === 401, 'API /internal without key → 401');

[alice2, bob, third].forEach((p) => p.socket.disconnect());
console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
