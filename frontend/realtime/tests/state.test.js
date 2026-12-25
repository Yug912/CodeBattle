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

describe('MatchQueue: fair matchmaking by rating', () => {
  const P = (userId, rating) => ({ userId, username: userId, rating });
  const T0 = 1_000_000;

  it('matches close ratings at once', () => {
    const q = new MatchQueue();
    expect(q.enqueue(P('a', 1200), 'any', T0)).toEqual({ position: 1 });
    expect(q.statusOf(q.get('a'), T0)).toEqual({ rating: 1200, min: 1100, max: 1300 });
    const m = q.enqueue(P('b', 1290), 'any', T0 + 100);
    expect(m.match.map((p) => p.userId)).toEqual(['a', 'b']);
  });

  it('far ratings wait, ranges widen by 50 every 5 s, then they match', () => {
    const q = new MatchQueue();
    q.enqueue(P('a', 1200), 'any', T0);
    expect(q.enqueue(P('b', 1500), 'any', T0)).toEqual({ position: 2 }); // gap 300 > 100
    expect(q.tick(T0 + 19_999)).toEqual([]); // ranges are 250
    expect(q.statusOf(q.get('a'), T0 + 10_000)).toEqual({ rating: 1200, min: 1000, max: 1400 });
    const [m] = q.tick(T0 + 20_000); // ranges are 300
    expect(m.match.map((p) => p.userId).sort()).toEqual(['a', 'b']);
    expect(q.entries).toHaveLength(0);
  });

  it("the gap must fit BOTH players' ranges", () => {
    const q = new MatchQueue();
    q.enqueue(P('veteran', 1200), 'any', T0);
    // the veteran has waited 60 s (range 700), the newcomer just joined (range 100)
    expect(q.enqueue(P('new', 1500), 'any', T0 + 60_000)).toEqual({ position: 2 });
    expect(q.tick(T0 + 60_000 + 19_999)).toEqual([]);
    expect(q.tick(T0 + 60_000 + 20_000)).toHaveLength(1); // newcomer's range reached 300
  });

  it('picks the closest rating, then the longest wait', () => {
    // candidates are > 100 apart, so they can't match each other
    const q = new MatchQueue();
    q.enqueue(P('far', 1110), 'any', T0);
    q.enqueue(P('close', 1260), 'any', T0 + 1000);
    expect(q.enqueue(P('me', 1200), 'any', T0 + 2000).match[0].userId).toBe('close'); // 60 away beats 90, despite waiting less

    const t = new MatchQueue();
    t.enqueue(P('late', 1260), 'any', T0 + 1000);
    t.enqueue(P('early', 1140), 'any', T0);
    expect(t.enqueue(P('me', 1200), 'any', T0 + 2000).match[0].userId).toBe('early'); // both 60 away: longest wait wins
  });

  it('respects difficulty even when ratings are equal', () => {
    const q = new MatchQueue();
    q.enqueue(P('a', 1200), 'hard', T0);
    expect(q.enqueue(P('b', 1200), 'easy', T0 + 1)).toEqual({ position: 2 });
    expect(q.tick(T0 + 600_000)).toEqual([]); // huge ranges never override difficulty
    const m = q.enqueue(P('c', 1200), 'easy', T0 + 600_000);
    expect(m.match[0].userId).toBe('b'); // a waited longer but wants hard
    expect(m.difficulty).toBe('easy');
    const m2 = q.enqueue(P('d', 1210), 'any', T0 + 600_000);
    expect(m2).toMatchObject({ difficulty: 'hard' });
  });
});
