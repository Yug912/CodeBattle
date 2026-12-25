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
};

export function assertConfig() {
  if (!config.jwtSecret) throw new Error('Missing JWT_SECRET (must match the API)');
  if (!config.internalKey) throw new Error('Missing INTERNAL_KEY (must match the API)');
}
