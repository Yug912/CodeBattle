import { describe, expect, it } from 'vitest';
import { RoomStore, RoomError } from '../src/state/rooms.js';
import { MatchQueue } from '../src/state/queue.js';
import { Presence } from '../src/state/presence.js';

const A = { userId: 'a', username: 'ann' };
const B = { userId: 'b', username: 'ben' };
const C = { userId: 'c', username: 'cat' };

describe('RoomStore', () => {
  it('creates 6-char rooms and joins case-insensitively', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A, 'medium');
    expect(r.id).toMatch(/^[A-Z0-9]{6}$/);
    rooms.join(r.id.toLowerCase(), A);
    rooms.join(r.id, B);
    expect(rooms.toState(r).players.map((p) => p.username)).toEqual(['ann', 'ben']);
  });

  it('enforces max 2 players and one room per user', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A);
    rooms.join(r.id, A);
    rooms.join(r.id, B);
    expect(() => rooms.join(r.id, C)).toThrow('Room is full');
    const r2 = rooms.create(C);
    expect(() => rooms.join(r2.id, A)).toThrow(RoomError);
  });

  it('rejoin by an existing player is always allowed', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A);
    rooms.join(r.id, A);
    rooms.join(r.id, B);
    r.status = 'in_progress';
    expect(rooms.join(r.id, A)).toBe(r);
    expect(() => rooms.join(r.id, C)).toThrow('Battle already started');
  });

  it('host passes on leave, readiness resets, and empty rooms are deleted', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A);
    rooms.join(r.id, A);
    rooms.join(r.id, B);
    rooms.setReady(r.id, 'b', true);
    rooms.leave(r.id, 'a');
    expect(r.hostId).toBe('b');
    expect(r.players[0].ready).toBe(false);
    expect(rooms.leave(r.id, 'b')).toBeNull();
    expect(rooms.get(r.id)).toBeUndefined();
  });

  it('bothReady needs two connected, ready players', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A);
    rooms.join(r.id, A);
    rooms.setReady(r.id, 'a', true);
    expect(rooms.bothReady(r)).toBe(false);
    rooms.join(r.id, B);
    rooms.setReady(r.id, 'b', true);
    expect(rooms.bothReady(r)).toBe(true);
    r.players[1].connected = false;
    expect(rooms.bothReady(r)).toBe(false);
  });

  it('finish frees the players', () => {
    const rooms = new RoomStore();
    const r = rooms.create(A);
    rooms.join(r.id, A);
    rooms.finish(r, 60_000);
    expect(rooms.roomOf('a')).toBeUndefined();
    expect(rooms.get(r.id)).toBe(r); // still viewable for a while
  });
});

describe('MatchQueue', () => {
  it('matches compatible difficulties FIFO', () => {
    const q = new MatchQueue();
    expect(q.enqueue(A, 'hard')).toEqual({ position: 1 });
    expect(q.enqueue(B, 'easy')).toEqual({ position: 2 });
    const m = q.enqueue(C, 'easy');
    expect(m.match.map((p) => p.userId)).toEqual(['b', 'c']);
    expect(m.difficulty).toBe('easy');
  });

  it('"any" matches anything and adopts the other difficulty', () => {
    const q = new MatchQueue();
    q.enqueue(A, 'medium');
    expect(q.enqueue(B, 'any').difficulty).toBe('medium');
    q.enqueue(A, 'any');
    expect(q.enqueue(B, 'any').difficulty).toBe('easy');
  });

  it('never matches a user with themself, and re-queue replaces', () => {
    const q = new MatchQueue();
    q.enqueue(A, 'any');
    expect(q.enqueue(A, 'any')).toEqual({ position: 1 });
    q.remove('a');
    expect(q.entries).toHaveLength(0);
  });
});

describe('Presence', () => {
  it('is multi-tab aware', () => {
    const p = new Presence();
    expect(p.add(A, 's1')).toBe(true);
    expect(p.add(A, 's2')).toBe(false);
    expect(p.remove('a', 's1')).toBe(false);
    expect(p.isOnline('a')).toBe(true);
    expect(p.remove('a', 's2')).toBe(true);
    expect(p.list()).toEqual([]);
  });
});
