/** Shared toolkit for problem batches 6+ (keeps each problem definition short). */
import { int, arr, starters } from './helpers.js';

export { int, arr };
export const nums = (inp) => inp.trim().split(/\s+/).map(Number);
export const lines = (inp) => inp.replace(/\r/g, '').split('\n');
export const M = 1_000_000_007;
export const WEEKLY = { pool: 'weekly', visibility: 'unlisted' };
export const word = (r, len, abc = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: len }, () => abc[int(r, 0, abc.length - 1)]).join('');
export const shuffle = (r, a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
/** (a·b) mod M without overflowing doubles */
export const mulmod = (a, b) => ((((a * (b >>> 16)) % M) * 65536) + a * (b & 65535)) % M;
export const listLine = (r, n, lo, hi) => `${n}\n${arr(r, n, lo, hi).join(' ')}\n`;

/** Binary heap with a comparator */
export function heap(less) {
  const a = [];
  return {
    get size() {
      return a.length;
    },
    peek: () => a[0],
    push(x) {
      a.push(x);
      for (let i = a.length - 1; i > 0; ) {
        const p = (i - 1) >> 1;
        if (!less(a[i], a[p])) break;
        [a[p], a[i]] = [a[i], a[p]];
        i = p;
      }
    },
    pop() {
      const top = a[0];
      const last = a.pop();
      if (a.length) {
        a[0] = last;
        for (let i = 0; ; ) {
          const l = 2 * i + 1;
          const rr = l + 1;
          let m = i;
          if (l < a.length && less(a[l], a[m])) m = l;
          if (rr < a.length && less(a[rr], a[m])) m = rr;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

/**
 * P(slug, title, difficulty, tags, description, [inputFormat, outputFormat, constraints], samples, solve, gen, edge, hint, extra)
 * samples: input strings, or [input, explanation]. Their expected outputs are COMPUTED by solve(), so they can't be mistyped.
 * (Independent Python solutions in scripts/verify-problems.js still check every sample and hidden test.)
 */
export function P(slug, title, difficulty, tags, description, [inputFormat, outputFormat, constraints], samples, solve, gen, edge, hint, extra = {}) {
  return {
    slug,
    title,
    difficulty,
    tags,
    description,
    inputFormat,
    outputFormat,
    constraints,
    samples: samples.map((s) => {
      const [input, explanation] = Array.isArray(s) ? s : [s];
      return { input, output: solve(input), ...(explanation && { explanation }) };
    }),
    solve,
    gen,
    edge,
    starterCode: starters(hint),
    ...extra,
  };
}
