/**
 * Judge job queue (Day 3): a FIFO with a concurrency limit and a cap on waiting jobs.
 * When the queue is full, callers get JudgeBusyError → HTTP 503, so the API never piles up unbounded work.
 * In-process on purpose. Swap for BullMQ + Redis when you run more than one API instance.
 */
export class JudgeBusyError extends Error {}

export class JobQueue {
  constructor({ concurrency, maxPending }) {
    this.concurrency = concurrency;
    this.maxPending = maxPending;
    this.active = 0;
    this.waiting = [];
    this.completed = 0;
    this.rejected = 0;
  }

  run(fn) {
    if (this.active >= this.concurrency && this.waiting.length >= this.maxPending) {
      this.rejected++;
      return Promise.reject(new JudgeBusyError('Judge is busy. Try again in a few seconds.'));
    }
    return new Promise((resolve, reject) => {
      this.waiting.push({ fn, resolve, reject });
      this.#drain();
    });
  }

  #drain() {
    while (this.active < this.concurrency && this.waiting.length) {
      const { fn, resolve, reject } = this.waiting.shift();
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
    return { active: this.active, waiting: this.waiting.length, completed: this.completed, rejected: this.rejected };
  }
}
