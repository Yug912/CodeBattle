import { RoomError } from './state/rooms.js';
import { createBattle } from './battle.js';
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

export function registerHandlers(io, state) {
  const { presence, rooms, queue } = state;
  const battle = createBattle(io, state);
  state.battle = battle; // used by the HTTP internal endpoints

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
        const diff = DIFFS.has(difficulty) ? difficulty : 'any';
        const result = queue.enqueue(user, diff);
        if (!result.match) return { position: result.position };
        const [a, b] = result.match;
        const room = rooms.create(a, result.difficulty);
        for (const p of [a, b]) {
          rooms.join(room.id, p);
          joinChannel(p.userId, room.id);
          io.to(userChannel(p.userId)).emit('match:found', { roomId: room.id });
        }
        battle.emitRoom(room);
        return { matched: true, roomId: room.id };
      }),
    );
    socket.on('queue:leave', wrap(() => queue.remove(user.userId)));

    // ---- rooms ----
    socket.on(
      'room:create',
      wrap(({ difficulty }) => {
        if (rooms.roomOf(user.userId)) throw new RoomError('Leave your current room first');
        if (difficulty && !DIFFS.has(difficulty)) throw new RoomError('Invalid difficulty');
        queue.remove(user.userId);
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
        queue.remove(user.userId);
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
      queue.remove(user.userId);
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

  return { battle };
}

