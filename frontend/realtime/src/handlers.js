import { RoomError } from './state/rooms.js';
import { createBattle } from './battle.js';
import { makeBot } from './bot.js';
import { config } from './config.js';
import { logger } from './logger.js';

export const roomChannel = (id) => `room:${id}`;
export const userChannel = (id) => `user:${id}`; // every socket of a user joins this, which makes multi-tab work
const DIFFS = new Set(['easy', 'medium', 'hard']);

/**
 * Wrap a handler: validates the ack, catches errors, and always replies { ok, ... }.
 * Handler returns data to merge into the ack, or throws RoomError for a user-facing error.
 */
function wrap(handler) {
  return async (payload, ack) => {
    if (typeof payload === 'function') [payload, ack] = [undefined, payload];
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      const data = await handler(payload ?? {});
      reply({ ok: true, ...(data ?? {}) });
    } catch (err) {
      if (!(err instanceof RoomError)) logger.error({ err }, 'socket handler error');
      reply({ ok: false, error: err instanceof RoomError ? err.message : 'Server error' });
    }
  };
}

const DEFAULT_RATING = 1200;

export function registerHandlers(io, state) {
  const { presence, rooms, queue } = state;
  const battle = createBattle(io, state);
  state.battle = battle; // used by the HTTP internal endpoints

  // ---- fair matchmaking ----
  /** The player's current rating, from the API (never from the client). API down or slow → 1200. */
  async function fetchRating(userId) {
    try {
      const res = await fetch(`${config.apiUrl}/internal/users/${encodeURIComponent(userId)}/rating`, {
        headers: { 'x-internal-key': config.internalKey },
        signal: AbortSignal.timeout(config.ratingLookupMs),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const { rating } = await res.json();
      return Number.isFinite(rating) ? rating : DEFAULT_RATING;
    } catch (err) {
      logger.warn({ err: err.message, userId }, 'rating lookup failed, using 1200');
      return DEFAULT_RATING;
    }
  }

  // userId → { difficulty, cancelled, promise } while that user's rating lookup runs
  const pending = new Map();
  const shownRange = new Map(); // userId → last range sent in queue:status

  function leaveQueue(userId) {
    const p = pending.get(userId);
    if (p) p.cancelled = true;
    pending.delete(userId);
    queue.remove(userId);
    shownRange.delete(userId);
  }

  function sendStatus(entry, now = Date.now()) {
    shownRange.set(entry.userId, queue.rangeOf(entry, now));
    const status = { ...queue.statusOf(entry, now), botWaitSec: config.botWaitSec > 0 ? config.botWaitSec : null };
    io.to(userChannel(entry.userId)).emit('queue:status', status);
    return status;
  }

  function startMatch([a, b], difficulty) {
    for (const p of [a, b]) shownRange.delete(p.userId);
    const room = rooms.create(a, difficulty);
    for (const p of [a, b]) {
      rooms.join(room.id, { userId: p.userId, username: p.username });
      joinChannel(p.userId, room.id);
      io.to(userChannel(p.userId)).emit('match:found', { roomId: room.id });
    }
    battle.emitRoom(room);
    return room;
  }

  /** queue:join: look the rating up, then queue (or match). Handles leave / disconnect / room / double click meanwhile. */
  function joinQueue(user, difficulty) {
    const current = pending.get(user.userId);
    if (current) {
      current.difficulty = difficulty; // a second click while the lookup runs: share it, latest difficulty wins
      return current.promise;
    }
    const p = { difficulty, cancelled: false };
    p.promise = (async () => {
      const rating = await fetchRating(user.userId);
      if (p.cancelled || pending.get(user.userId) !== p) return { queued: false };
      pending.delete(user.userId);
      if (!presence.isOnline(user.userId) || rooms.roomOf(user.userId)) return { queued: false };
      const result = queue.enqueue({ userId: user.userId, username: user.username, rating }, p.difficulty);
      if (result.match) {
        const room = startMatch(result.match, result.difficulty);
        return { matched: true, roomId: room.id };
      }
      return { position: result.position, ...sendStatus(queue.get(user.userId)) };
    })();
    pending.set(user.userId, p);
    return p.promise;
  }

  /** No human found in time: a CPU opponent rated within ±50. It is ready at once; the human still clicks Ready. */
  function startBotMatch(entry) {
    queue.remove(entry.userId);
    shownRange.delete(entry.userId);
    const bot = makeBot(entry.rating);
    const room = rooms.create(entry, entry.difficulty === 'any' ? 'easy' : entry.difficulty);
    rooms.join(room.id, { userId: entry.userId, username: entry.username });
    rooms.join(room.id, bot);
    rooms.setReady(room.id, bot.userId, true);
    joinChannel(entry.userId, room.id);
    io.to(userChannel(entry.userId)).emit('match:found', { roomId: room.id, bot: true });
    battle.emitRoom(room);
    return room;
  }

  // Ranges widen while people wait, so re-check the queue every tick (and tell players their new range).
  // Human matches always come first; only then does anyone who waited BOT_WAIT_SEC get a bot.
  function tick() {
    const now = Date.now();
    for (const m of queue.tick(now)) startMatch(m.match, m.difficulty);
    const botAfterMs = config.botWaitSec * 1000;
    if (config.botWaitSec > 0) for (const e of [...queue.entries]) if (now - e.at >= botAfterMs) startBotMatch(e);
    for (const e of queue.entries) if (shownRange.get(e.userId) !== queue.rangeOf(e, now)) sendStatus(e, now);
  }
  const ticker = setInterval(tick, config.queueTickMs);
  ticker.unref?.();

  const broadcastOnline = () => io.emit('lobby:online', { online: presence.list() });
  const joinChannel = (userId, roomId) => io.in(userChannel(userId)).socketsJoin(roomChannel(roomId));
  const leaveChannel = (userId, roomId) => io.in(userChannel(userId)).socketsLeave(roomChannel(roomId));

  function leaveRoom(userId, roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    if (!room.players.some((p) => p.userId === userId)) return;
    if (room.status === 'in_progress') {
      // Leaving mid-battle = forfeit (Day 3)
      battle.forfeit(room, userId);
    }
    battle.cancelCountdown(room);
    const after = rooms.leave(room.id, userId);
    leaveChannel(userId, room.id);
    if (after) battle.emitRoom(after);
  }

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(userChannel(user.userId));
    if (presence.add(user, socket.id)) broadcastOnline();

    // Reconnect / refresh / second tab: put this socket back in its room channel and cancel any pending forfeit
    const existing = rooms.roomOf(user.userId);
    if (existing) {
      socket.join(roomChannel(existing.id));
      battle.markConnected(existing, user.userId);
    }

    socket.on(
      'lobby:join',
      wrap(() => ({ online: presence.list(), currentRoomId: rooms.roomOf(user.userId)?.id ?? null })),
    );

    // ---- matchmaking ----
    socket.on(
      'queue:join',
      wrap(({ difficulty }) => {
        if (rooms.roomOf(user.userId)) throw new RoomError('Leave your current room first');
        return joinQueue(user, DIFFS.has(difficulty) ? difficulty : 'any');
      }),
    );
    socket.on('queue:leave', wrap(() => leaveQueue(user.userId)));

    // ---- rooms ----
    socket.on(
      'room:create',
      wrap(({ difficulty }) => {
        if (rooms.roomOf(user.userId)) throw new RoomError('Leave your current room first');
        if (difficulty && !DIFFS.has(difficulty)) throw new RoomError('Invalid difficulty');
        leaveQueue(user.userId);
        const room = rooms.create(user, difficulty);
        rooms.join(room.id, user);
        joinChannel(user.userId, room.id);
        battle.emitRoom(room);
        return { room: rooms.toState(room) };
      }),
    );

    socket.on(
      'room:join',
      wrap(({ roomId }) => {
        if (!roomId) throw new RoomError('roomId is required');
        leaveQueue(user.userId);
        const room = rooms.join(roomId, user); // a rejoin by an existing player is allowed in any status
        joinChannel(user.userId, room.id);
        battle.markConnected(room, user.userId);
        battle.emitRoom(room);
        return { room: rooms.toState(room) };
      }),
    );

    socket.on('room:leave', wrap(({ roomId }) => leaveRoom(user.userId, roomId)));

    socket.on(
      'room:ready',
      wrap(({ roomId, ready }) => {
        const room = rooms.setReady(roomId, user.userId, ready);
        if (!ready) battle.cancelCountdown(room);
        battle.emitRoom(room);
        battle.maybeStartCountdown(room);
      }),
    );

    // ---- contests (Day 6): live leaderboard watchers ----
    const SLUG = /^[a-z0-9-]{3,80}$/;
    socket.on(
      'contest:watch',
      wrap(({ slug }) => {
        if (!SLUG.test(String(slug))) throw new RoomError('Invalid contest');
        socket.join(`contest:${slug}`);
      }),
    );
    socket.on(
      'contest:unwatch',
      wrap(({ slug }) => {
        socket.leave(`contest:${slug}`);
      }),
    );

    let lastChat = 0;
    socket.on(
      'room:chat',
      wrap(({ roomId, text }) => {
        const room = rooms.get(roomId);
        if (!room || !room.players.some((p) => p.userId === user.userId)) throw new RoomError('You are not in this room');
        const clean = String(text ?? '').trim().slice(0, 500);
        if (!clean) throw new RoomError('Empty message');
        if (Date.now() - lastChat < 300) throw new RoomError('Slow down');
        lastChat = Date.now();
        io.to(roomChannel(room.id)).emit('room:chat', {
          from: user.username,
          userId: user.userId,
          text: clean,
          at: Date.now(),
        });
      }),
    );

    socket.on('disconnect', () => {
      const wentOffline = presence.remove(user.userId, socket.id);
      if (!wentOffline) return; // another tab is still open
      leaveQueue(user.userId);
      broadcastOnline();
      const room = rooms.roomOf(user.userId);
      if (!room) return;
      battle.markDisconnected(room, user.userId, () => {
        // Grace period ran out and the user is still offline
        if (presence.isOnline(user.userId)) return;
        if (room.status === 'in_progress') battle.forfeit(room, user.userId);
        else if (rooms.roomOf(user.userId)?.id === room.id) leaveRoom(user.userId, room.id);
      });
    });
  });

  return {
    battle,
    stop: () => {
      clearInterval(ticker);
      for (const room of rooms.rooms.values()) battle.bots.clear(room); // no bot timers outlive the server
    },
  };
}

