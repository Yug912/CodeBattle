/**
 * Elo rating (Day 4). Pure functions, so they're easy to unit-test.
 *   expected(a, b) = 1 / (1 + 10^((b - a) / 400))
 *   delta = round(K * (score - expected)); score: win 1, draw 0.5, loss 0
 * K = 32 for everyone (simple and responsive; Day 6+ could use a lower K for established players).
 */
export const K = 32;
export const RATING_FLOOR = 100;

export const expectedScore = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / 400));

/** @returns {{ a: number, b: number }} rating deltas for a and b. scoreA: 1 | 0.5 | 0 */
export function eloDeltas(ra, rb, scoreA, k = K) {
  const a = Math.round(k * (scoreA - expectedScore(ra, rb)));
  const b = Math.round(k * (1 - scoreA - expectedScore(rb, ra)));
  // never drop below the floor; "+ 0" turns -0 into 0
  return { a: Math.max(a, RATING_FLOOR - ra) + 0, b: Math.max(b, RATING_FLOOR - rb) + 0 };
}
