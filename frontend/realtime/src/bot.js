/**
 * CPU opponent. When nobody is found within BOT_WAIT_SEC, the queued player gets a bot rated within ±50.
 * The bot writes no code: it "submits" on a schedule with realistic progress (e.g. 3/13, 8/13, then all passed),
 * through the same battle.onSubmission path as humans. Bot matches are unranked.
 */
import { randomBytes } from 'node:crypto';
import { config } from './config.js';
import { logger } from './logger.js';

const NAMES = ['Byte', 'Pixel', 'Turing', 'Ada', 'Cortex', 'Quark', 'Nova', 'Vector', 'Echo', 'Sigma', 'Atlas', 'Orbit'];
/** Minutes to solve at rating 1200 */
export const BASE_SOLVE_MIN = { easy: 6, medium: 10, hard: 14 };

export const isBot = (player) => !!player?.isBot;

/** A new bot for one room: unique id (RoomStore tracks one room per user id), rating within ±50 of the human. */
export function makeBot(humanRating, rng = Math.random) {
  const name = NAMES[Math.floor(rng() * NAMES.length)];
  return {
    userId: `bot:${randomBytes(6).toString('hex')}`,
    username: `${name}Bot`,
    isBot: true,
    rating: Math.round(humanRating - 50 + rng() * 100),
  };
}

/**
 * Seconds the bot needs to solve: base time at 1200, about 15% faster per +200 rating (slower per -200),
 * ±35% randomness, divided by BOT_SPEED.
 */
export function solveSeconds(difficulty, rating, { rng = Math.random, speed = config.botSpeed } = {}) {
  const base = (BASE_SOLVE_MIN[difficulty] ?? BASE_SOLVE_MIN.easy) * 60;
  const skill = 0.85 ** ((rating - 1200) / 200);
  const jitter = 1 + (rng() * 2 - 1) * 0.35;
  return (base * skill * jitter) / Math.max(0.01, speed || 1);
}

/**
 * The bot's submissions: [{ atMs, passed, verdict }], passed strictly increasing.
 * Solvable in time: two partial attempts (about 15–35% and 50–75% of the tests), then all passed.
 * Too slow for the battle: partial attempts only, so it never fully solves.
 */
export function planSubmissions({ total, solveSec, durationSec, rng = Math.random }) {
  const solves = solveSec <= durationSec;
  const span = (solves ? solveSec : durationSec) * 1000;
  const partial = (lo, hi) => Math.min(total - 1, Math.max(0, Math.round(total * (lo + rng() * (hi - lo)))));
  const steps = [];
  let last = -1;
  for (const [at, lo, hi] of [[0.35, 0.15, 0.35], [solves ? 0.7 : 0.8, 0.5, 0.75]]) {
    const passed = partial(lo, hi);
    if (passed > last && passed < total) {
      steps.push({ atMs: Math.round(span * at), passed, verdict: 'WA' });
      last = passed;
    }
  }
  if (solves) steps.push({ atMs: Math.round(span), passed: total, verdict: 'AC' });
  return steps;
}

/** Runs the bots of in-progress battles. `api` is battle's internal API client. */
export function createBots({ battle, api }) {
  async function testCount(slug) {
    try {
      const { total } = await api(`/internal/problems/${encodeURIComponent(slug)}/test-count`);
      if (Number.isInteger(total) && total > 0) return total;
    } catch (err) {
      logger.warn({ err: err.message, slug }, 'bot: could not get the test count, assuming 10');
    }
    return 10;
  }

  function clear(room) {
    for (const t of room.botTimers ?? []) clearTimeout(t);
    room.botTimers = [];
  }

  async function onStart(room) {
    const bot = room.players.find(isBot);
    if (!bot) return;
    clear(room);
    const total = await testCount(room.problemSlug);
    if (room.status !== 'in_progress') return;
    const solveSec = solveSeconds(room.difficulty, bot.rating);
    const steps = planSubmissions({ total, solveSec, durationSec: room.durationSec });
    const elapsed = Date.now() - room.startedAt;
    room.botTimers = steps.map((s) =>
      setTimeout(() => {
        if (room.status !== 'in_progress') return;
        battle.onSubmission({ roomId: room.id, userId: bot.userId, verdict: s.verdict, passed: s.passed, total });
      }, Math.max(0, s.atMs - elapsed)),
    );
    logger.info({ roomId: room.id, bot: bot.username, solveSec: Math.round(solveSec), total }, 'bot battle started');
  }

  return { onStart, clear };
}
