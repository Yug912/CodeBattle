/**
 * Judge job queue: a concurrency limit and a cap on waiting jobs.
 *
 * Two lines: interactive jobs (Run, Run samples, battles: someone is waiting on the screen) go first;
 * background jobs (queued contest submissions, already saved, judged by a fixed number of workers) take
 * whatever slots are left. When the interactive line is full, callers get JudgeBusyError → HTTP 503.
 * Background jobs are never refused: their number is capped by the workers that send them.
 * In-process on purpose. Swap for BullMQ + Redis when you run more than one API instance.
 */
export class JudgeBusyError extends Error {}

export class JobQueue {
  constructor({ concurrency, maxPending }) {
    this.concurrency = concurrency;
    this.maxPending = maxPending;
    this.active = 0;
    this.waiting = []; // interactive
    this.background = [];
    this.completed = 0;
    this.rejected = 0;
  }

  /** run(fn) or run(fn, { background: true }) */
  run(fn, { background = false } = {}) {
    if (!background && this.active >= this.concurrency && this.waiting.length >= this.maxPending) {
      this.rejected++;
      return Promise.reject(new JudgeBusyError('Judge is busy. Try again in a few seconds.'));
    }
    return new Promise((resolve, reject) => {
      (background ? this.background : this.waiting).push({ fn, resolve, reject });
      this.#drain();
    });
  }

  #drain() {
    while (this.active < this.concurrency && (this.waiting.length || this.background.length)) {
      const { fn, resolve, reject } = (this.waiting.length ? this.waiting : this.background).shift();
      this.active++;
      Promise.resolve()
        .then(fn)
        .then(resolve, reject)
        .finally(() => {
          this.active--;
          this.completed++;
          this.#drain();
        });
    }
  }

  stats() {
    return {
      active: this.active,
      waiting: this.waiting.length,
      background: this.background.length,
      concurrency: this.concurrency,
      completed: this.completed,
      rejected: this.rejected,
    };
  }
}
