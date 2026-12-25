import 'dotenv/config';

const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = {
  port: num(process.env.PORT, 4001),
  jwtSecret: process.env.JWT_SECRET,
  clientOrigin: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(','),
  apiUrl: process.env.API_URL ?? 'http://localhost:4000/api',
  internalKey: process.env.INTERNAL_KEY ?? '',

  battleDurationSec: num(process.env.BATTLE_DURATION_SEC, 15 * 60),
  countdownSec: num(process.env.COUNTDOWN_SEC, 3),
  waitingGraceMs: num(process.env.WAITING_GRACE_MS, 10_000), // removed from a waiting room after this
  battleGraceMs: num(process.env.BATTLE_GRACE_MS, 30_000), // forfeit a battle after this
  finishedRoomTtlMs: num(process.env.FINISHED_ROOM_TTL_MS, 10 * 60_000),

  // Fair matchmaking: search ±start, widening by step every N seconds; the queue is re-checked every tick
  queueRangeStart: num(process.env.QUEUE_RANGE_START, 100),
  queueRangeStep: num(process.env.QUEUE_RANGE_STEP, 50),
  queueRangeEverySec: num(process.env.QUEUE_RANGE_EVERY_SEC, 5),
  queueTickMs: num(process.env.QUEUE_TICK_MS, 1000),
  ratingLookupMs: num(process.env.RATING_LOOKUP_MS, 2000), // API down or slow → rating 1200

  // CPU opponent: offered after this long without a human match (0 = never). BOT_SPEED > 1 makes it solve faster (demos).
  botWaitSec: num(process.env.BOT_WAIT_SEC, 30),
  botSpeed: num(process.env.BOT_SPEED, 1),
};

export function assertConfig() {
  if (!config.jwtSecret) throw new Error('Missing JWT_SECRET (must match the API)');
  if (!config.internalKey) throw new Error('Missing INTERNAL_KEY (must match the API)');
}
