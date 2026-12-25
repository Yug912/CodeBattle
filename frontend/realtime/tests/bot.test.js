import { describe, expect, it } from 'vitest';
import { makeBot, solveSeconds, planSubmissions, BASE_SOLVE_MIN } from '../src/bot.js';
import { RoomStore } from '../src/state/rooms.js';

const mid = () => 0.5; // no randomness

describe('CPU opponent: identity', () => {
  it('gets a unique id per room and a rating within ±50 of the player', () => {
    const a = makeBot(1400);
    const b = makeBot(1400);
    expect(a.userId).not.toBe(b.userId);
    expect(a.userId.startsWith('bot:')).toBe(true);
    expect(a).toMatchObject({ isBot: true });
    expect(a.username).toMatch(/Bot$/);
    for (const r of [0, 0.999, 0.3]) expect(Math.abs(makeBot(1400, () => r).rating - 1400)).toBeLessThanOrEqual(50);
  });
});

describe('CPU opponent: solve time', () => {
  it('is about 6 / 10 / 14 minutes at 1200', () => {
    for (const [d, min] of Object.entries(BASE_SOLVE_MIN)) expect(solveSeconds(d, 1200, { rng: mid, speed: 1 })).toBeCloseTo(min * 60, 5);
  });

  it('is ~15% faster per +200 rating and slower per -200', () => {
    const base = solveSeconds('medium', 1200, { rng: mid, speed: 1 });
    expect(solveSeconds('medium', 1400, { rng: mid, speed: 1 }) / base).toBeCloseTo(0.85, 5);
    expect(solveSeconds('medium', 1000, { rng: mid, speed: 1 }) / base).toBeCloseTo(1 / 0.85, 5);
  });

  it('varies by ±35% and BOT_SPEED divides it', () => {
    expect(solveSeconds('easy', 1200, { rng: () => 0, speed: 1 })).toBeCloseTo(360 * 0.65, 5);
    expect(solveSeconds('easy', 1200, { rng: () => 1, speed: 1 })).toBeCloseTo(360 * 1.35, 5);
    expect(solveSeconds('easy', 1200, { rng: mid, speed: 10 })).toBeCloseTo(36, 5);
  });
});

describe('CPU opponent: submissions', () => {
  it('shows realistic progress, then all passed at the solve time', () => {
    const steps = planSubmissions({ total: 13, solveSec: 600, durationSec: 900, rng: mid });
    expect(steps.map((s) => s.verdict)).toEqual(['WA', 'WA', 'AC']);
    expect(steps.map((s) => s.passed)).toEqual([3, 8, 13]);
    expect(steps.at(-1).atMs).toBe(600_000);
    expect(steps[0].atMs).toBeLessThan(steps[1].atMs);
  });

  it('never fully solves when the solve time is longer than the battle', () => {
    const steps = planSubmissions({ total: 13, solveSec: 1200, durationSec: 900, rng: mid });
    expect(steps.every((s) => s.verdict === 'WA' && s.passed < 13 && s.atMs < 900_000)).toBe(true);
    expect(steps.length).toBeGreaterThan(0);
  });

  it('keeps progress strictly increasing even with very few tests', () => {
    for (const total of [1, 2, 3]) {
      const passed = planSubmissions({ total, solveSec: 10, durationSec: 900, rng: mid }).map((s) => s.passed);
      expect(passed.at(-1)).toBe(total);
      expect([...passed].sort((x, y) => x - y)).toEqual(passed);
      expect(new Set(passed).size).toBe(passed.length);
    }
  });
});

describe('CPU opponent: rooms', () => {
  it('a room left with only the bot is deleted (the bot never becomes host)', () => {
    const rooms = new RoomStore();
    const bot = makeBot(1200);
    const room = rooms.create({ userId: 'h' }, 'easy');
    rooms.join(room.id, { userId: 'h', username: 'human' });
    rooms.join(room.id, bot);
    expect(rooms.toState(room)).toMatchObject({ unranked: true, players: [{ userId: 'h' }, { userId: bot.userId, isBot: true, rating: bot.rating }] });
    expect(rooms.toState(room).players[0].isBot).toBeUndefined();
    expect(rooms.leave(room.id, 'h')).toBeNull();
    expect(rooms.get(room.id)).toBeUndefined();
    expect(rooms.roomOf(bot.userId)).toBeUndefined();
  });
});
