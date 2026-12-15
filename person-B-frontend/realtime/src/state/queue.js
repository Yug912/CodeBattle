/** Matchmaking queue, bucketed by difficulty ("any" matches anyone). FIFO. */
export class MatchQueue {
  constructor() {
    this.entries = []; // { userId, username, difficulty, at }
  }
  has(userId) {
    return this.entries.some((e) => e.userId === userId);
  }
  /** Add the user. If a compatible opponent is waiting, removes both and returns [opponent, me]. */
  enqueue(user, difficulty = 'any') {
    this.remove(user.userId);
    const idx = this.entries.findIndex(
      (e) => e.userId !== user.userId && (e.difficulty === difficulty || e.difficulty === 'any' || difficulty === 'any'),
    );
    if (idx !== -1) {
      const [opponent] = this.entries.splice(idx, 1);
      const resolved = difficulty !== 'any' ? difficulty : opponent.difficulty !== 'any' ? opponent.difficulty : 'easy';
      return { match: [opponent, { ...user, difficulty }], difficulty: resolved };
    }
    this.entries.push({ ...user, difficulty, at: Date.now() });
    return { position: this.entries.length };
  }
  remove(userId) {
    this.entries = this.entries.filter((e) => e.userId !== userId);
  }
}
