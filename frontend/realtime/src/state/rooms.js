import { randomBytes } from 'node:crypto';

export const MAX_PLAYERS = 2;
const DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

export class RoomError extends Error {}

function newRoomId(existing) {
  let id;
  do id = randomBytes(4).toString('base64url').replace(/[-_]/g, 'x').slice(0, 6).toUpperCase();
  while (existing.has(id));
  return id;
}

export class RoomStore {
  constructor() {
    this.rooms = new Map(); // roomId -> room
    this.userRoom = new Map(); // userId -> roomId (a user is in at most one room)
  }

  create(host, difficulty) {
    if (difficulty && !DIFFICULTIES.has(difficulty)) throw new RoomError('Invalid difficulty');
    const id = newRoomId(this.rooms);
    const room = {
      id,
      status: 'waiting',
      difficulty: difficulty ?? 'easy',
      hostId: host.userId,
      players: [],
      createdAt: Date.now(),
      countdownTimer: null,
    };
    this.rooms.set(id, room);
    return room;
  }

  get(roomId) {
    return this.rooms.get(String(roomId ?? '').toUpperCase());
  }

  roomOf(userId) {
    const id = this.userRoom.get(userId);
    return id ? this.rooms.get(id) : undefined;
  }

  /** Join (or rejoin) a room. Returns the room. */
  join(roomId, user) {
    const room = this.get(roomId);
    if (!room) throw new RoomError('Room not found');
    const existing = room.players.find((p) => p.userId === user.userId);
    if (existing) return room; // rejoin (refresh/reconnect)
    const current = this.roomOf(user.userId);
    if (current && current.id !== room.id) throw new RoomError('Leave your current room first');
    if (room.status !== 'waiting') throw new RoomError('Battle already started');
    if (room.players.length >= MAX_PLAYERS) throw new RoomError('Room is full');
    room.players.push({
      userId: user.userId,
      username: user.username,
      ready: false,
      connected: true,
      ...(user.isBot && { isBot: true, rating: user.rating }),
    });
    this.userRoom.set(user.userId, room.id);
    return room;
  }

  /** Remove a player. Returns the room, or null if the room was deleted because it was empty. */
  leave(roomId, userId) {
    const room = this.get(roomId);
    if (!room) return null;
    room.players = room.players.filter((p) => p.userId !== userId);
    this.userRoom.delete(userId);
    if (room.players.length === 0) {
      clearInterval(room.countdownTimer);
      this.rooms.delete(room.id);
      return null;
    }
    if (room.status === 'finished') return room;
    // Only a CPU opponent left: it must not become host or keep the room alive
    if (room.players.every((p) => p.isBot)) {
      for (const p of room.players) this.userRoom.delete(p.userId);
      clearInterval(room.countdownTimer);
      this.rooms.delete(room.id);
      return null;
    }
    if (room.hostId === userId) room.hostId = room.players[0].userId;
    // Someone leaving before the start resets readiness, so nobody gets surprise-started
    if (room.status === 'waiting' || room.status === 'countdown') {
      room.players.forEach((p) => (p.ready = false));
    }
    return room;
  }

  setReady(roomId, userId, ready) {
    const room = this.get(roomId);
    if (!room) throw new RoomError('Room not found');
    const player = room.players.find((p) => p.userId === userId);
    if (!player) throw new RoomError('You are not in this room');
    if (room.status !== 'waiting' && room.status !== 'countdown') throw new RoomError('Battle already started');
    player.ready = !!ready;
    return room;
  }

  /** Battle over: free the players so they can queue again, and drop the room later. */
  finish(room, ttlMs) {
    for (const p of room.players) if (this.userRoom.get(p.userId) === room.id) this.userRoom.delete(p.userId);
    setTimeout(() => {
      if (this.rooms.get(room.id) === room) this.rooms.delete(room.id);
    }, ttlMs).unref();
  }

  bothReady(room) {
    return room.players.length === MAX_PLAYERS && room.players.every((p) => p.ready && p.connected);
  }

  /** Public snapshot. This is the RoomState in CONTRACT.md. */
  toState(room) {
    return {
      id: room.id,
      status: room.status,
      difficulty: room.difficulty,
      hostId: room.hostId,
      players: room.players.map(({ userId, username, ready, connected, disconnectDeadline, isBot, rating }) => ({
        userId,
        username,
        ready,
        connected,
        disconnectDeadline,
        ...(isBot && { isBot: true, rating }), // CPU opponent: always labelled
      })),
      unranked: room.players.some((p) => p.isBot), // bot matches don't change Elo or W/L/D
      problemSlug: room.problemSlug,
      startedAt: room.startedAt,
      durationSec: room.durationSec,
      progress: room.progress,
      winnerId: room.winnerId,
      endReason: room.endReason,
      ratingChanges: room.ratingChanges,
      matchId: room.matchId,
    };
  }
}
