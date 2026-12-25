/** API → realtime service calls (Day 2). Authenticated with the shared INTERNAL_KEY. */
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

async function call(path, { method = 'GET', body } = {}) {
  const res = await fetch(`${env.realtimeUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-internal-key': env.internalKey },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(3000),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

/** Returns the RoomState, or null if the room doesn't exist. Throws if realtime is unreachable. */
export async function getRoom(roomId) {
  const { status, data } = await call(`/internal/rooms/${encodeURIComponent(roomId)}`);
  if (status === 404) return null;
  if (status !== 200) throw new Error(`realtime responded ${status}`);
  return data.room;
}

/** Day 6: tell realtime a contest leaderboard changed, so watchers refetch. Fire and forget. */
export function notifyContestUpdate(slug) {
  call('/internal/contest-update', { method: 'POST', body: { slug } }).catch((err) =>
    logger.warn({ err: err.message, slug }, 'contest update notify failed'),
  );
}

export async function notifySubmission(payload) {
  try {
    const { status, data } = await call('/internal/submission', { method: 'POST', body: payload });
    if (status !== 200) logger.warn({ status, error: data.error }, 'realtime did not apply submission');
  } catch (err) {
    logger.error({ err: err.message }, 'realtime notify failed');
  }
}
