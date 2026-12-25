/**
 * Problem of the day: the same official problem for everyone on a given UTC day, rotating through the
 * whole set (consecutive days land far apart, so it isn't "next alphabetically").
 */
export const utcDay = (date = new Date()) => Math.floor(date.getTime() / 86_400_000);

export function dailyProblem(problems, date = new Date()) {
  const pool = (problems ?? []).filter((p) => p.official).sort((a, b) => a.slug.localeCompare(b.slug));
  if (!pool.length) return null;
  // multiplying by a large odd number spreads consecutive days across the list
  const i = Number((BigInt(utcDay(date)) * 2654435761n) % BigInt(pool.length));
  return pool[i];
}

/** Time left until the next UTC midnight, when the daily problem changes */
export const msUntilNextDay = (now = Date.now()) => (utcDay(new Date(now)) + 1) * 86_400_000 - now;
