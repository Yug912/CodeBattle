/**
 * Matchmaking queue with fair, rating-based pairing.
 *
 * Each player searches a rating range that starts at ±rangeStart and widens by rangeStep every rangeEveryMs.
 * Two players match only if their difficulties are compatible ("any" fits anything) AND their rating gap fits
 * BOTH players' current ranges. Among several candidates: the closest rating wins, then the longest wait.
 *
 * Time is passed in (`now`) so tests can jump ahead without waiting.
 */
export const DEFAULT_RANGE = { rangeStart: 100, rangeStep: 50, rangeEveryMs: 5000 };
const DEFAULT_RATING = 1200;

const compatible = (a, b) => a === b || a === 'any' || b === 'any';
const resolveDifficulty = (a, b) => (a !== 'any' ? a : b !== 'any' ? b : 'easy');

export class MatchQueue {
  constructor(range = {}) {
    this.range = { ...DEFAULT_RANGE, ...range };
    this.entries = []; // { userId, username, difficulty, rating, at }
  }

  has(userId) {
    return this.entries.some((e) => e.userId === userId);
  }

  get(userId) {
    return this.entries.find((e) => e.userId === userId) ?? null;
  }

  /** Half-width of the entry's rating range at `now` */
  rangeOf(entry, now = Date.now()) {
    const { rangeStart, rangeStep, rangeEveryMs } = this.range;
    const steps = Math.max(0, Math.floor((now - entry.at) / rangeEveryMs));
    return rangeStart + rangeStep * steps;
  }

  /** { rating, min, max } for showing "Searching 1100–1300" */
  statusOf(entry, now = Date.now()) {
    const r = this.rangeOf(entry, now);
    return { rating: entry.rating, min: entry.rating - r, max: entry.rating + r };
  }

  fits(a, b, now) {
    if (a.userId === b.userId || !compatible(a.difficulty, b.difficulty)) return false;
    const gap = Math.abs(a.rating - b.rating);
    return gap <= this.rangeOf(a, now) && gap <= this.rangeOf(b, now);
  }

  /** The best waiting opponent for `entry`: closest rating, then longest wait. */
  bestFor(entry, now) {
    let best = null;
    for (const e of this.entries) {
      if (!this.fits(entry, e, now)) continue;
      const gap = Math.abs(entry.rating - e.rating);
      const bestGap = best && Math.abs(entry.rating - best.rating);
      if (!best || gap < bestGap || (gap === bestGap && e.at < best.at)) best = e;
    }
    return best;
  }

  #pair(a, b) {
    this.entries = this.entries.filter((e) => e !== a && e !== b);
    return { match: [a, b], difficulty: resolveDifficulty(b.difficulty, a.difficulty) };
  }

  /**
   * Add the user (re-queueing replaces their old entry). If a fitting opponent is waiting, removes both and
   * returns { match: [opponent, me], difficulty }; otherwise { position }.
   */
  enqueue(user, difficulty = 'any', now = Date.now()) {
    this.remove(user.userId);
    const me = { ...user, rating: Number.isFinite(user.rating) ? user.rating : DEFAULT_RATING, difficulty, at: now };
    const opponent = this.bestFor(me, now);
    if (opponent) return this.#pair(opponent, me);
    this.entries.push(me);
    return { position: this.entries.length };
  }

  /** Ranges grow while people wait: pair everyone who now fits, longest-waiting first. Returns the matches. */
  tick(now = Date.now()) {
    const matches = [];
    for (const e of [...this.entries].sort((x, y) => x.at - y.at)) {
      if (!this.entries.includes(e)) continue; // already paired in this tick
      const opponent = this.bestFor(e, now); // never e itself: fits() rejects the same user
      if (opponent) matches.push(this.#pair(e, opponent));
    }
    return matches;
  }

  remove(userId) {
    this.entries = this.entries.filter((e) => e.userId !== userId);
  }
}
