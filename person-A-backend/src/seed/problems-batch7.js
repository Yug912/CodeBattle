/** Batch 7: 40 problems (24 Practice + 16 weekly reserve). Original wording; verified by scripts/verify-problems.js. */
import { P, WEEKLY, int, arr, nums, lines, word, shuffle, listLine, heap } from './kit.js';

const cnt = (xs) => {
  const c = new Map();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return c;
};
const lowerBound = (a, x) => {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
};
const upperBound = (a, x) => {
  let lo = 0;
  let hi = a.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (a[m] <= x) lo = m + 1;
    else hi = m;
  }
  return lo;
};

export const BATCH7_PROBLEMS = [
  // ---------------------------------------------------------------- PRACTICE · EASY
  P('average-floor', 'Average, Rounded Down', 'easy', ['math'], 'Print the average of the numbers rounded **down** (toward −∞), so the average of −1 and 0 is −1.',
    ['First line: n. Second line: n integers.', 'floor(sum / n)', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['3\n1 2 4\n', '2\n-1 0\n'],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      const n = BigInt(t[0]);
      const s = t.slice(1, Number(t[0]) + 1).reduce((a, x) => a + BigInt(x), 0n);
      let q = s / n;
      if (s % n !== 0n && s < 0n) q -= 1n;
      return `${q}\n`;
    },
    (r) => listLine(r, int(r, 1, 3000), -1e9, 1e9), [`2\n-1000000000 -999999999\n`], 'sum in 64 bits, then floor-divide (careful with negatives)'),
  P('count-negatives', 'Count the Negatives', 'easy', ['arrays'], 'How many numbers are **negative**?',
    ['First line: n. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5'],
    ['5\n-1 0 3 -7 -2\n'],
    (inp) => { const t = nums(inp); return `${t.slice(1, t[0] + 1).filter((x) => x < 0).length}\n`; },
    (r) => listLine(r, int(r, 1, 3000), -10, 10), ['1\n0\n'], 'count values below zero'),
  P('sign-of-product', 'Sign of the Product', 'easy', ['math'], 'Print the **sign** of the product of all numbers: 1 if positive, −1 if negative, 0 if zero. (Don\'t multiply: it would overflow.)',
    ['First line: n. Second line: n integers.', '1, -1 or 0', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['4\n-1 -2 -3 -4\n', '3\n1 5 0\n', '3\n-1 1 -1\n'],
    (inp) => { const t = nums(inp); let s = 1; for (let i = 1; i <= t[0]; i++) { if (t[i] === 0) return '0\n'; if (t[i] < 0) s = -s; } return `${s}\n`; },
    (r) => listLine(r, int(r, 1, 3000), r() < 0.2 ? -3 : -1e9, 1e9), ['1\n-5\n'], 'count negatives; any zero gives 0'),
  P('target-indices', 'Where Would It Be?', 'easy', ['sorting'], 'After sorting the list ascending, at which (1-based) positions is the value **target**? Print them in order, or `-` if none.',
    ['First line: n target. Second line: n integers.', 'The positions, or -', '1 ≤ n ≤ 10^5, |values| ≤ 10^9'],
    ['5 2\n1 2 5 2 3\n', '3 9\n1 2 3\n'],
    (inp) => {
      const t = nums(inp);
      const [n, x] = t;
      const less = t.slice(2, 2 + n).filter((v) => v < x).length;
      const eq = t.slice(2, 2 + n).filter((v) => v === x).length;
      return `${eq ? Array.from({ length: eq }, (_, i) => less + i + 1).join(' ') : '-'}\n`;
    },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 6)}\n${arr(r, n, 0, 6).join(' ')}\n`; }, ['1 5\n5\n'], 'count values smaller than target and equal to it'),
  P('running-sum', 'Running Sum', 'easy', ['prefix-sums'], 'Print the running (prefix) sums: the i-th output is a_1 + … + a_i.',
    ['First line: n. Second line: n integers.', 'n sums on one line.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['4\n1 2 3 4\n'],
    (inp) => { const t = nums(inp); let s = 0; return `${t.slice(1, t[0] + 1).map((x) => (s += x)).join(' ')}\n`; },
    (r) => listLine(r, int(r, 1, 3000), -1e9, 1e9), ['1\n-5\n'], 'keep adding'),
  P('candy-check', 'Most Candies', 'easy', ['arrays'], 'Each kid has some candies. If kid i received all **extra** candies, would they have at least as many as every other kid? Print `YES`/`NO` for each kid.',
    ['First line: n extra. Second line: n integers.', 'n words on one line.', '1 ≤ n ≤ 10^5, 0 ≤ values ≤ 10^9'],
    ['5 3\n2 3 5 1 3\n'],
    (inp) => { const t = nums(inp); const a = t.slice(2, 2 + t[0]); const mx = Math.max(...a); return `${a.map((x) => (x + t[1] >= mx ? 'YES' : 'NO')).join(' ')}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 10)}\n${arr(r, n, 0, 20).join(' ')}\n`; }, ['1 0\n0\n'], 'compare each value plus extra with the maximum'),
  P('sorted-squares', 'Squares of a Sorted List', 'easy', ['two-pointers'], 'The list is sorted ascending (it may contain negatives). Print the **squares** of all values in ascending order. O(n) is possible.',
    ['First line: n. Second line: n sorted integers.', 'n squares on one line.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^4'],
    ['5\n-4 -1 0 3 10\n'],
    (inp) => { const t = nums(inp); return `${t.slice(1, t[0] + 1).map((x) => x * x).sort((a, b) => a - b).join(' ')}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n}\n${arr(r, n, -1e4, 1e4).sort((a, b) => a - b).join(' ')}\n`; }, ['1\n-3\n'], 'two pointers from both ends, filling the result from the back'),
  P('distinct-count', 'How Many Different?', 'easy', ['hashing'], 'How many **distinct** values are in the list?',
    ['First line: n. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['6\n1 2 2 3 3 3\n'],
    (inp) => { const t = nums(inp); return `${new Set(t.slice(1, t[0] + 1)).size}\n`; },
    (r) => listLine(r, int(r, 1, 3000), 0, r() < 0.5 ? 30 : 1e9), ['1\n4\n'], 'a set, or sort and count changes'),

  // ---------------------------------------------------------------- PRACTICE · MEDIUM
  P('subarray-product-less-k', 'Small Products', 'medium', ['sliding-window'], 'All values are positive. Count the **contiguous subarrays** whose product is **strictly less than k**.',
    ['First line: n k. Second line: n positive integers.', 'The count.', '1 ≤ n ≤ 10^5, 1 ≤ a_i ≤ 1000, 0 ≤ k ≤ 10^6'],
    ['4 100\n10 5 2 6\n'],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      if (k <= 1) return '0\n';
      let prod = 1;
      let c = 0;
      for (let l = 0, rr = 0; rr < n; rr++) { prod *= t[2 + rr]; while (prod >= k) prod /= t[2 + l++]; c += rr - l + 1; }
      return `${c}\n`;
    },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 1e5)}\n${arr(r, n, 1, 20).join(' ')}\n`; },
    ['1 0\n1\n', `100000 1000000\n${Array(100000).fill(1).join(' ')}\n`], 'sliding window on the product'),
  P('longest-subarray-sum-k', 'Longest Subarray With Sum K', 'medium', ['prefix-sums', 'hashing'], 'Find the **longest** contiguous subarray whose sum is exactly k (values may be negative). Print its length, or 0 if none exists.',
    ['First line: n k. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^4, |k| ≤ 10^9'],
    ['5 3\n1 -1 5 -2 3\n', '3 1\n-2 -1 2\n'],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const first = new Map([[0, -1]]);
      let s = 0;
      let best = 0;
      for (let i = 0; i < n; i++) { s += t[2 + i]; if (first.has(s - k)) best = Math.max(best, i - first.get(s - k)); if (!first.has(s)) first.set(s, i); }
      return `${best}\n`;
    },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, -10, 10)}\n${arr(r, n, -5, 5).join(' ')}\n`; }, [`100000 0\n${Array(100000).fill(0).join(' ')}\n`], 'remember the FIRST index of every prefix sum'),
  P('task-scheduler', 'Task Scheduler', 'medium', ['greedy', 'counting'], 'A CPU runs one task per time unit, and two equal tasks must be at least **n** units apart (idle units are allowed). What is the **least time** to run them all?',
    ['First line: n. Second line: the tasks (uppercase letters).', 'The least number of units.', '0 ≤ n ≤ 100, 1 ≤ tasks ≤ 10^5'],
    ['2\nAAABBB\n', '0\nAAABBB\n', '2\nAAAAAABCDEFG\n'],
    (inp) => {
      const L = lines(inp);
      const n = Number(L[0]);
      const s = L[1].trim();
      const c = [...cnt(s).values()];
      const mx = Math.max(...c);
      const atMax = c.filter((x) => x === mx).length;
      return `${Math.max(s.length, (mx - 1) * (n + 1) + atMax)}\n`;
    },
    (r) => `${int(r, 0, 6)}\n${word(r, int(r, 1, 2000), 'ABCDE'.slice(0, int(r, 1, 5)))}\n`, ['100\nA\n', `100\n${'A'.repeat(100000)}\n`], 'the most frequent task decides the frame'),
  P('reorganize-string', 'No Two Neighbours Alike', 'medium', ['greedy', 'counting'], 'Can the letters be rearranged so that **no two adjacent letters are equal**? Print `YES` or `NO`.',
    ['One line: a lowercase string.', 'YES or NO', '1 ≤ length ≤ 10^5'],
    ['aab\n', 'aaab\n'],
    (inp) => { const s = inp.trim(); return `${Math.max(...cnt(s).values()) <= Math.ceil(s.length / 2) ? 'YES' : 'NO'}\n`; },
    (r) => `${word(r, int(r, 1, 3000), 'aaaabcd'.slice(0, int(r, 2, 7)))}\n`, ['a\n', 'aa\n'], 'possible exactly when the most common letter fits into every other slot'),
  P('top-k-sum', 'Sum of the K Largest', 'medium', ['sorting', 'heap'], 'Print the sum of the **k largest** values.',
    ['First line: n k. Second line: n integers.', 'The sum.', '1 ≤ k ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['5 2\n3 9 1 9 4\n'],
    (inp) => { const t = nums(inp); return `${t.slice(2, 2 + t[0]).sort((a, b) => b - a).slice(0, t[1]).reduce((a, b) => a + b, 0)}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 1, n)}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`; }, ['1 1\n-7\n'], 'sort descending, or keep a min-heap of size k'),
  P('max-width-ramp', 'Widest Ramp', 'medium', ['monotonic-stack'], 'A **ramp** is a pair i < j with a_i ≤ a_j; its width is j − i. Find the widest ramp, or 0 if there is none.',
    ['First line: n. Second line: n integers.', 'The maximum width.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9'],
    ['6\n6 0 8 2 1 5\n', '3\n3 2 1\n'],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const st = [];
      a.forEach((x, i) => { if (!st.length || a[st.at(-1)] > x) st.push(i); });
      let best = 0;
      for (let j = a.length - 1; j >= 0; j--) while (st.length && a[st.at(-1)] <= a[j]) best = Math.max(best, j - st.pop());
      return `${best}\n`;
    },
    (r) => listLine(r, int(r, 1, 3000), 0, r() < 0.5 ? 20 : 1e9), [`100000\n${Array.from({ length: 100000 }, (_, i) => 100000 - i).join(' ')}\n`], 'a decreasing stack of candidate starts, then scan j from the right'),
  P('four-sum-count', 'Four Lists, Zero Sum', 'medium', ['hashing', 'meet-in-the-middle'], 'Four lists A, B, C, D each have n numbers. Count the tuples (i, j, k, l) with **A_i + B_j + C_k + D_l = 0**.',
    ['First line: n. Then four lines with n integers each (A, B, C, D).', 'The count.', '1 ≤ n ≤ 500, |values| ≤ 10^6'],
    ['2\n1 2\n-2 -1\n-1 2\n0 2\n'],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const L = (k) => t.slice(1 + k * n, 1 + (k + 1) * n);
      const [A, B, C, D] = [0, 1, 2, 3].map(L);
      const ab = new Map();
      for (const a of A) for (const b of B) ab.set(a + b, (ab.get(a + b) ?? 0) + 1);
      let c = 0;
      for (const x of C) for (const y of D) c += ab.get(-(x + y)) ?? 0;
      return `${c}\n`;
    },
    (r) => { const n = int(r, 1, 60); return `${n}\n${Array.from({ length: 4 }, () => arr(r, n, -10, 10).join(' ')).join('\n')}\n`; },
    [`500\n${Array.from({ length: 4 }, () => Array(500).fill(0).join(' ')).join('\n')}\n`], 'count all A+B sums in a map, then look up −(C+D)'),
  P('non-overlapping-intervals', 'Remove Overlaps', 'medium', ['greedy', 'intervals'], 'Remove the **fewest** intervals so the rest do not overlap. Intervals that only touch at an endpoint (like [1,2] and [2,3]) do not overlap.',
    ['First line: n. Then n lines: l r (l < r).', 'The minimum removals.', '1 ≤ n ≤ 10^5, |l|, |r| ≤ 10^9'],
    ['4\n1 2\n2 3\n3 4\n1 3\n', '3\n1 2\n1 2\n1 2\n'],
    (inp) => {
      const t = nums(inp);
      const iv = Array.from({ length: t[0] }, (_, i) => [t[1 + 2 * i], t[2 + 2 * i]]).sort((a, b) => a[1] - b[1]);
      let end = -Infinity;
      let kept = 0;
      for (const [l, rr] of iv) if (l >= end) { kept++; end = rr; }
      return `${iv.length - kept}\n`;
    },
    (r) => { const n = int(r, 1, 2000); return `${n}\n${Array.from({ length: n }, () => { const l = int(r, 0, 500); return `${l} ${l + int(r, 1, 30)}`; }).join('\n')}\n`; },
    ['1\n0 1\n'], 'keep intervals greedily by earliest end'),
  P('longest-arithmetic-subsequence', 'Longest Arithmetic Subsequence', 'medium', ['dp', 'hashing'], 'Find the length of the longest **subsequence** (not necessarily contiguous) whose consecutive differences are all equal.',
    ['First line: n. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 1000, 0 ≤ a_i ≤ 500'],
    ['4\n3 6 9 12\n', '7\n9 4 7 2 10 2 1\n'],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const dp = a.map(() => new Map());
      let best = 1;
      for (let i = 0; i < a.length; i++) for (let j = 0; j < i; j++) {
        const d = a[i] - a[j];
        const v = (dp[j].get(d) ?? 1) + 1;
        if (v > (dp[i].get(d) ?? 0)) dp[i].set(d, v);
        if (v > best) best = v;
      }
      return `${best}\n`;
    },
    (r) => listLine(r, int(r, 1, 300), 0, r() < 0.5 ? 20 : 500), [`1000\n${Array(1000).fill(7).join(' ')}\n`, '1\n5\n'], 'dp[i][d] = longest progression ending at i with difference d'),
  P('largest-number', 'Largest Number', 'medium', ['sorting', 'strings'], 'Arrange the non-negative numbers so that their **concatenation** is as large as possible. Print it (print `0` if the result is all zeros).',
    ['First line: n. Second line: n non-negative integers.', 'The largest number.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9'],
    ['2\n10 2\n', '5\n3 30 34 5 9\n', '2\n0 0\n'],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      const a = t.slice(1, Number(t[0]) + 1).map((x) => String(BigInt(x)));
      a.sort((x, y) => (y + x < x + y ? -1 : y + x > x + y ? 1 : 0));
      const s = a.join('');
      return `${s[0] === '0' ? '0' : s}\n`;
    },
    (r) => listLine(r, int(r, 1, 2000), 0, r() < 0.5 ? 99 : 1e9), [`3\n0 0 1\n`], 'order a before b when a+b > b+a'),

  // ---------------------------------------------------------------- PRACTICE · HARD
  P('primes-in-range', 'Primes in a Range', 'hard', ['math', 'sieve'], 'Count the **primes** between l and r inclusive. r can be up to 10^12, but the range is at most a million numbers wide.',
    ['One line: l r.', 'The number of primes.', '1 ≤ l ≤ r ≤ 10^12, r − l ≤ 10^6'],
    ['1 10\n', '100 200\n'],
    (inp) => {
      const [l, rr] = nums(inp);
      const lim = Math.floor(Math.sqrt(rr)) + 1;
      const small = new Uint8Array(lim + 1);
      const primes = [];
      for (let i = 2; i <= lim; i++) if (!small[i]) { primes.push(i); for (let j = i * i; j <= lim; j += i) small[j] = 1; }
      const seg = new Uint8Array(rr - l + 1);
      for (const p of primes) {
        let start = Math.max(p * p, Math.ceil(l / p) * p);
        for (let x = start; x <= rr; x += p) seg[x - l] = 1;
      }
      let c = 0;
      for (let i = 0; i < seg.length; i++) if (!seg[i] && l + i >= 2) c++;
      return `${c}\n`;
    },
    (r) => { const l = r() < 0.5 ? int(r, 1, 1e6) : int(r, 1, 1e6) * int(r, 1, 1e6); return `${l} ${l + int(r, 0, 20000)}\n`; },
    ['1 1\n', '999999000000 1000000000000\n', '2 1000002\n'], 'segmented sieve: sieve primes up to √r, then cross out multiples inside [l, r]'),
  P('cut-the-stick', 'Cutting a Stick', 'hard', ['dp', 'interval-dp'], 'A stick of length L must be cut at the given positions. Cutting a piece costs its current length, and you choose the order of cuts. Print the **minimum total cost**.',
    ['First line: L m. Second line: m distinct cut positions (0 < position < L).', 'The minimum cost.', '2 ≤ L ≤ 10^6, 1 ≤ m ≤ 100'],
    ['7 4\n1 3 4 5\n'],
    (inp) => {
      const t = nums(inp);
      const [L, m] = t;
      const c = [0, ...t.slice(2, 2 + m).sort((a, b) => a - b), L];
      const n = c.length;
      const dp = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let len = 2; len < n; len++) for (let i = 0; i + len < n; i++) {
        const j = i + len;
        let best = Infinity;
        for (let k = i + 1; k < j; k++) best = Math.min(best, dp[i][k] + dp[k][j]);
        dp[i][j] = best + c[j] - c[i];
      }
      return `${dp[0][n - 1]}\n`;
    },
    (r) => { const L = int(r, 2, 1e6); const m = int(r, 1, Math.min(40, L - 1)); const s = new Set(); while (s.size < m) s.add(int(r, 1, L - 1)); return `${L} ${m}\n${[...s].join(' ')}\n`; },
    [`1000000 100\n${Array.from({ length: 100 }, (_, i) => (i + 1) * 9000).join(' ')}\n`], 'interval DP over the sorted cut positions (plus 0 and L)'),
  P('max-sum-rectangle', 'Best Rectangle', 'hard', ['dp', 'kadane', 'matrix'], 'Find the **largest sum** of any non-empty sub-rectangle of the grid.',
    ['First line: r c. Then r lines with c integers.', 'The maximum sum.', '1 ≤ r, c ≤ 100, |a_ij| ≤ 10^4'],
    ['4 5\n1 2 -1 -4 -20\n-8 -3 4 2 1\n3 8 10 1 3\n-4 -1 1 7 -6\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      let best = -Infinity;
      for (let top = 0; top < R; top++) {
        const col = new Array(C).fill(0);
        for (let bot = top; bot < R; bot++) {
          for (let j = 0; j < C; j++) col[j] += t[2 + bot * C + j];
          let cur = 0;
          for (let j = 0; j < C; j++) { cur = Math.max(col[j], cur + col[j]); best = Math.max(best, cur); }
        }
      }
      return `${best}\n`;
    },
    (r) => { const R = int(r, 1, 25); const C = int(r, 1, 25); return `${R} ${C}\n${Array.from({ length: R }, () => arr(r, C, -100, 100).join(' ')).join('\n')}\n`; },
    ['1 1\n-5\n', `100 100\n${Array.from({ length: 100 }, (_, i) => Array.from({ length: 100 }, (_, j) => ((i * 37 + j * 91) % 20001) - 10000).join(' ')).join('\n')}\n`], 'fix the top and bottom rows, then run Kadane on column sums'),
  P('kth-pair-distance', 'K-th Smallest Pair Distance', 'hard', ['binary-search', 'two-pointers'], 'Among all pairs i < j, the distance is |a_i − a_j|. Print the **k-th smallest** distance.',
    ['First line: n k. Second line: n integers.', 'A single integer.', '2 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^6, 1 ≤ k ≤ n(n−1)/2'],
    ['3 1\n1 3 1\n', '3 3\n1 6 1\n'],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const a = t.slice(2, 2 + n).sort((x, y) => x - y);
      const countAtMost = (d) => { let c = 0; for (let i = 0, j = 0; j < n; j++) { while (a[j] - a[i] > d) i++; c += j - i; } return c; };
      let lo = 0;
      let hi = a[n - 1] - a[0];
      while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (countAtMost(mid) >= k) hi = mid; else lo = mid + 1; }
      return `${lo}\n`;
    },
    (r) => { const n = int(r, 2, 2000); return `${n} ${int(r, 1, (n * (n - 1)) / 2)}\n${arr(r, n, 0, r() < 0.5 ? 50 : 1e6).join(' ')}\n`; },
    [`100000 4999950000\n${Array.from({ length: 100000 }, (_, i) => i * 10).join(' ')}\n`], 'binary search the answer; count pairs with distance ≤ d using two pointers'),
  P('longest-increasing-path-grid', 'Longest Climb', 'hard', ['dp', 'graphs', 'memoization'], 'Moving up/down/left/right, find the length (in cells) of the longest path whose values **strictly increase**.',
    ['First line: r c. Then r lines with c integers.', 'A single integer.', '1 ≤ r, c ≤ 200, 0 ≤ a_ij ≤ 10^9'],
    ['3 3\n9 9 4\n6 6 8\n2 1 1\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const g = t.slice(2, 2 + R * C);
      const order = Array.from({ length: R * C }, (_, i) => i).sort((x, y) => g[y] - g[x]);
      const dp = new Int32Array(R * C).fill(1);
      let best = 1;
      for (const cell of order) {
        const x = Math.floor(cell / C);
        const y = cell % C;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < R && ny < C && g[nx * C + ny] > g[cell]) dp[cell] = Math.max(dp[cell], dp[nx * C + ny] + 1);
        }
        best = Math.max(best, dp[cell]);
      }
      return `${best}\n`;
    },
    (r) => { const R = int(r, 1, 30); const C = int(r, 1, 30); return `${R} ${C}\n${Array.from({ length: R }, () => arr(r, C, 0, 20).join(' ')).join('\n')}\n`; },
    [`200 200\n${Array.from({ length: 200 }, (_, i) => Array.from({ length: 200 }, (_, j) => (i % 2 ? i * 200 + 199 - j : i * 200 + j)).join(' ')).join('\n')}\n`], 'process cells from highest to lowest value; dp = 1 + best higher neighbour'),
  P('min-insertions-palindrome', 'Fewest Insertions to a Palindrome', 'hard', ['dp', 'strings'], 'Insert characters anywhere to make the string a palindrome. Print the **fewest insertions** needed.',
    ['One line: a lowercase string.', 'A single integer.', '1 ≤ length ≤ 1000'],
    ['zzazz\n', 'mbadm\n', 'leetcode\n'],
    (inp) => {
      const s = inp.trim();
      const n = s.length;
      let prev = new Int32Array(n + 1);
      for (let i = n - 1; i >= 0; i--) {
        const cur = new Int32Array(n + 1);
        cur[i + 1] = 1;
        for (let j = i + 1; j < n; j++) cur[j + 1] = s[i] === s[j] ? prev[j] + 2 : Math.max(prev[j + 1], cur[j]);
        prev = cur;
      }
      return `${n - prev[n]}\n`;
    },
    (r) => `${word(r, int(r, 1, 300), 'abc')}\n`, ['a\n', `${'ab'.repeat(500)}\n`], 'n minus the longest palindromic subsequence'),

  // ---------------------------------------------------------------- WEEKLY · EASY
  P('diagonal-sum', 'Diagonal Sum', 'easy', ['matrix'], 'Add up both diagonals of a square matrix, counting the centre cell only once.',
    ['First line: n. Then n lines with n integers.', 'The sum.', '1 ≤ n ≤ 300, |a_ij| ≤ 10^4'],
    ['3\n1 2 3\n4 5 6\n7 8 9\n'],
    (inp) => { const t = nums(inp); const n = t[0]; let s = 0; for (let i = 0; i < n; i++) { s += t[1 + i * n + i]; if (n - 1 - i !== i) s += t[1 + i * n + (n - 1 - i)]; } return `${s}\n`; },
    (r) => { const n = int(r, 1, 30); return `${n}\n${Array.from({ length: n }, () => arr(r, n, -100, 100).join(' ')).join('\n')}\n`; }, ['1\n7\n'], 'i = j and i + j = n − 1; skip the double-counted centre', WEEKLY),
  P('equal-pairs', 'Matching Pairs', 'easy', ['hashing', 'math'], 'Count the pairs of positions i < j with **a_i = a_j**.',
    ['First line: n. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5'],
    ['6\n1 2 3 1 1 3\n'],
    (inp) => { const t = nums(inp); let s = 0; for (const x of cnt(t.slice(1, t[0] + 1)).values()) s += (x * (x - 1)) / 2; return `${s}\n`; },
    (r) => listLine(r, int(r, 1, 3000), 0, 10), [`100000\n${Array(100000).fill(1).join(' ')}\n`], 'a value seen c times forms c(c−1)/2 pairs', WEEKLY),
  P('arrange-coins', 'Coin Staircase', 'easy', ['math', 'binary-search'], 'Build a staircase where row k has k coins. With n coins, how many **complete** rows can you build?',
    ['One integer n.', 'The number of complete rows.', '0 ≤ n ≤ 10^18'],
    ['5\n', '8\n'],
    (inp) => {
      const n = BigInt(inp.trim());
      let lo = 0n;
      let hi = 2000000000n;
      while (lo < hi) { const m = (lo + hi + 1n) / 2n; if ((m * (m + 1n)) / 2n <= n) lo = m; else hi = m - 1n; }
      return `${lo}\n`;
    },
    (r) => `${BigInt(int(r, 0, 1e9)) * BigInt(int(r, 0, 1e9))}\n`, ['0\n', '1000000000000000000\n', '1\n'], 'largest k with k(k+1)/2 ≤ n (binary search, or the quadratic formula with an integer square root)', WEEKLY),
  P('perfect-number', 'Perfect Number', 'easy', ['math'], 'A number is **perfect** if it equals the sum of its divisors excluding itself (6 = 1 + 2 + 3). Print `YES` or `NO`.',
    ['One integer n.', 'YES or NO', '1 ≤ n ≤ 10^12'],
    ['28\n', '12\n'],
    (inp) => { const n = nums(inp)[0]; if (n === 1) return 'NO\n'; let s = 1; for (let d = 2; d * d <= n; d++) if (n % d === 0) { s += d; if (d * d !== n) s += n / d; } return `${s === n ? 'YES' : 'NO'}\n`; },
    (r) => `${[6, 28, 496, 8128, 33550336, 8589869056][int(r, 0, 5)] + (r() < 0.5 ? 0 : int(r, -3, 3))}\n`, ['1\n', '137438691328\n', '999999999999\n'], 'sum divisor pairs up to √n', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · MEDIUM
  P('last-stone', 'Last Stone Weight', 'medium', ['heap', 'simulation'], 'Repeatedly smash the two heaviest stones: equal stones both vanish; otherwise the lighter vanishes and the heavier loses that much weight. Print the weight of the last stone, or 0 if none remains.',
    ['First line: n. Second line: n weights.', 'A single integer.', '1 ≤ n ≤ 10^5, 1 ≤ weight ≤ 10^9'],
    ['6\n2 7 4 1 8 1\n'],
    (inp) => {
      const t = nums(inp);
      const h = heap((a, b) => a > b);
      for (let i = 1; i <= t[0]; i++) h.push(t[i]);
      while (h.size > 1) { const y = h.pop(); const x = h.pop(); if (y !== x) h.push(y - x); }
      return `${h.size ? h.peek() : 0}\n`;
    },
    (r) => listLine(r, int(r, 1, 2000), 1, r() < 0.5 ? 10 : 1e9), ['2\n5 5\n'], 'a max-heap', WEEKLY),
  P('min-cost-stairs', 'Cheapest Climb', 'medium', ['dp'], 'Step i costs cost_i to step **on**. You may start on step 1 or 2 and climb 1 or 2 steps at a time. Reach the top (past the last step) as cheaply as possible.',
    ['First line: n. Second line: n costs.', 'The minimum cost.', '2 ≤ n ≤ 10^5, 0 ≤ cost ≤ 10^4'],
    ['3\n10 15 20\n', '10\n1 100 1 1 1 100 1 1 100 1\n'],
    (inp) => { const t = nums(inp); let a = 0; let b = 0; for (let i = 2; i <= t[0]; i++) [a, b] = [b, Math.min(b + t[i], a + t[i - 1])]; return `${b}\n`; },
    (r) => listLine(r, int(r, 2, 3000), 0, 1e4), ['2\n0 0\n'], 'best(i) = min(best(i−1) + cost(i−1), best(i−2) + cost(i−2))', WEEKLY),
  P('longest-palindrome-letters', 'Biggest Palindrome From Letters', 'medium', ['greedy', 'hashing'], 'Using the given letters (case-sensitive: `A` ≠ `a`), what is the length of the **longest palindrome** you can build?',
    ['One line: a string of letters.', 'A single integer.', '1 ≤ length ≤ 10^5'],
    ['abccccdd\n', 'Aa\n'],
    (inp) => { let even = 0; let odd = false; for (const x of cnt(inp.trim()).values()) { even += x - (x % 2); if (x % 2) odd = true; } return `${even + (odd ? 1 : 0)}\n`; },
    (r) => `${word(r, int(r, 1, 3000), 'aAbBcC')}\n`, ['z\n'], 'use every pair; one odd letter may sit in the middle', WEEKLY),
  P('gray-code', 'Gray Code', 'medium', ['bit-manipulation'], 'Print the standard **reflected Gray code** sequence of n bits: 2^n numbers starting from 0, where neighbours differ in exactly one bit. (The k-th number is k XOR (k >> 1).)',
    ['One integer n.', '2^n integers on one line.', '1 ≤ n ≤ 16'],
    ['2\n', '3\n'],
    (inp) => { const n = nums(inp)[0]; return `${Array.from({ length: 1 << n }, (_, k) => k ^ (k >> 1)).join(' ')}\n`; },
    (r) => `${int(r, 1, 12)}\n`, ['1\n', '16\n'], 'k XOR (k >> 1)', WEEKLY),
  P('bulls-and-cows', 'Bulls and Cows', 'medium', ['hashing', 'strings'], 'Compare a secret with a guess (same length, digits). **Bulls** are digits in the right place. **Cows** are digits present but in the wrong place, counted without reusing digits. Print `xAyB`.',
    ['Two lines: secret and guess.', 'xAyB', '1 ≤ length ≤ 1000'],
    ['1807\n7810\n', '1123\n0111\n'],
    (inp) => {
      const [s, g] = lines(inp).map((x) => x.trim());
      let bulls = 0;
      const cs = new Array(10).fill(0);
      const cg = new Array(10).fill(0);
      for (let i = 0; i < s.length; i++) { if (s[i] === g[i]) bulls++; else { cs[s[i]]++; cg[g[i]]++; } }
      let cows = 0;
      for (let d = 0; d < 10; d++) cows += Math.min(cs[d], cg[d]);
      return `${bulls}A${cows}B\n`;
    },
    (r) => { const n = int(r, 1, 1000); return `${Array.from({ length: n }, () => int(r, 0, 9)).join('')}\n${Array.from({ length: n }, () => int(r, 0, 9)).join('')}\n`; }, ['0\n0\n'], 'count bulls; for the rest, cows = Σ min(secret count, guess count) per digit', WEEKLY),
  P('unique-frequencies', 'Make Frequencies Unique', 'medium', ['greedy', 'hashing'], 'Delete the **fewest** characters so that no two different letters have the same (non-zero) frequency.',
    ['One line: a lowercase string.', 'A single integer.', '1 ≤ length ≤ 10^5'],
    ['aab\n', 'aaabbbcc\n', 'ceabaacb\n'],
    (inp) => {
      const f = [...cnt(inp.trim()).values()].sort((a, b) => b - a);
      const used = new Set();
      let del = 0;
      for (let x of f) { while (x > 0 && used.has(x)) { x--; del++; } if (x > 0) used.add(x); }
      return `${del}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), 'abcdefgh')}\n`, ['a\n', `${'a'.repeat(50000)}${'b'.repeat(50000)}\n`], 'lower each frequency until it is unused (or zero)', WEEKLY),
  P('wiggle-subsequence', 'Wiggle Subsequence', 'medium', ['greedy', 'dp'], 'A **wiggle** sequence has differences that strictly alternate between positive and negative (zero differences break it). Print the length of the longest wiggle **subsequence**.',
    ['First line: n. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9'],
    ['6\n1 7 4 9 2 5\n', '10\n1 17 5 10 13 15 10 5 16 8\n', '4\n3 3 3 3\n'],
    (inp) => { const t = nums(inp); let up = 1; let down = 1; for (let i = 2; i <= t[0]; i++) { if (t[i] > t[i - 1]) up = down + 1; else if (t[i] < t[i - 1]) down = up + 1; } return `${Math.max(up, down)}\n`; },
    (r) => listLine(r, int(r, 1, 3000), 0, r() < 0.5 ? 5 : 1e9), ['1\n7\n'], 'track the best length ending with an up move and with a down move', WEEKLY),
  P('car-fleet', 'Car Fleets', 'medium', ['sorting', 'monotonic-stack'], 'Cars drive toward a target on a one-lane road; a faster car that catches a slower one slows down and they form a **fleet**. How many fleets arrive at the target (a car catching up exactly at the target joins the fleet)?',
    ['First line: target n. Second line: n distinct positions (< target). Third line: n speeds.', 'The number of fleets.', '1 ≤ n ≤ 10^5, 1 ≤ target, speed ≤ 10^6'],
    ['12 5\n10 8 0 5 3\n2 4 1 1 3\n'],
    (inp) => {
      const t = nums(inp);
      const [T, n] = t;
      const cars = Array.from({ length: n }, (_, i) => [t[2 + i], t[2 + n + i]]).sort((a, b) => b[0] - a[0]);
      let fleets = 0;
      let lead = null; // [distance, speed] of the current front fleet
      for (const [p, s] of cars) {
        // this car reaches the target no later than the lead fleet → it joins
        if (lead && (T - p) * lead[1] <= lead[0] * s) continue;
        fleets++;
        lead = [T - p, s];
      }
      return `${fleets}\n`;
    },
    (r) => { const T = int(r, 2, 1000); const n = int(r, 1, Math.min(T, 300)); const pos = new Set(); while (pos.size < n) pos.add(int(r, 0, T - 1)); return `${T} ${n}\n${[...pos].join(' ')}\n${arr(r, n, 1, 10).join(' ')}\n`; },
    ['10 1\n3\n3\n'], 'sort by position from the target; compare arrival times exactly with cross-multiplication', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · HARD
  P('count-range-sums', 'Count of Range Sums', 'hard', ['divide-and-conquer', 'fenwick-tree', 'prefix-sums'], 'Count the contiguous subarrays whose sum lies in **[lo, hi]**. O(n²) is too slow.',
    ['First line: n lo hi. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^5, |lo| ≤ hi ≤ 10^10'],
    ['3 -2 2\n-2 5 -1\n'],
    (inp) => {
      const t = nums(inp);
      const [n, lo, hi] = t;
      const pre = [0];
      for (let i = 0; i < n; i++) pre.push(pre[i] + t[3 + i]);
      const sorted = [...new Set(pre)].sort((a, b) => a - b);
      const bit = new Int32Array(sorted.length + 1);
      const add = (i) => { for (i++; i <= sorted.length; i += i & -i) bit[i]++; };
      const sum = (i) => { let s = 0; for (; i > 0; i -= i & -i) s += bit[i]; return s; };
      let c = 0;
      for (const p of pre) {
        // earlier prefixes q with lo ≤ p − q ≤ hi  ⇔  p − hi ≤ q ≤ p − lo
        c += sum(upperBound(sorted, p - lo)) - sum(lowerBound(sorted, p - hi));
        add(lowerBound(sorted, p));
      }
      return `${c}\n`;
    },
    (r) => { const n = int(r, 1, 2000); const lo = int(r, -20, 20); return `${n} ${lo} ${lo + int(r, 0, 30)}\n${arr(r, n, -10, 10).join(' ')}\n`; },
    ['1 0 0\n0\n', `100000 -10000000000 10000000000\n${Array.from({ length: 100000 }, (_, i) => (i % 2 ? 100000 : -100000)).join(' ')}\n`], 'prefix sums + a Fenwick tree over compressed values (or merge-sort counting)', WEEKLY),
  P('russian-doll', 'Nesting Envelopes', 'hard', ['dp', 'binary-search', 'lis'], 'An envelope fits inside another if **both** its width and height are strictly smaller. What is the largest number of envelopes you can nest (like Russian dolls)?',
    ['First line: n. Then n lines: w h.', 'A single integer.', '1 ≤ n ≤ 10^5, 1 ≤ w, h ≤ 10^9'],
    ['4\n5 4\n6 4\n6 7\n2 3\n'],
    (inp) => {
      const t = nums(inp);
      const env = Array.from({ length: t[0] }, (_, i) => [t[1 + 2 * i], t[2 + 2 * i]]).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
      const tails = [];
      for (const [, h] of env) { const i = lowerBound(tails, h); tails[i] = h; }
      return `${tails.length}\n`;
    },
    (r) => { const n = int(r, 1, 2000); return `${n}\n${Array.from({ length: n }, () => `${int(r, 1, 50)} ${int(r, 1, 50)}`).join('\n')}\n`; },
    ['1\n1 1\n', `100000\n${Array.from({ length: 100000 }, (_, i) => `${i + 1} ${i + 1}`).join('\n')}\n`], 'sort by width ascending and height DESCENDING, then LIS on heights', WEEKLY),
  P('job-scheduling', 'Weighted Job Scheduling', 'hard', ['dp', 'binary-search'], 'Each job has a start, an end and a profit. Choose non-overlapping jobs (a job may start exactly when another ends) for the **maximum total profit**.',
    ['First line: n. Then n lines: start end profit (start < end).', 'The maximum profit.', '1 ≤ n ≤ 10^5, 1 ≤ start < end ≤ 10^9, 1 ≤ profit ≤ 10^4'],
    ['4\n1 3 50\n2 4 10\n3 5 40\n3 6 70\n'],
    (inp) => {
      const t = nums(inp);
      const jobs = Array.from({ length: t[0] }, (_, i) => [t[1 + 3 * i], t[2 + 3 * i], t[3 + 3 * i]]).sort((a, b) => a[1] - b[1]);
      const ends = jobs.map((j) => j[1]);
      const dp = [0];
      jobs.forEach(([s, , p], i) => { dp.push(Math.max(dp[i], dp[upperBound(ends, s)] + p)); });
      return `${dp.at(-1)}\n`;
    },
    (r) => { const n = int(r, 1, 2000); return `${n}\n${Array.from({ length: n }, () => { const s = int(r, 1, 500); return `${s} ${s + int(r, 1, 50)} ${int(r, 1, 1e4)}`; }).join('\n')}\n`; },
    ['1\n1 2 5\n'], 'sort by end; dp[i] = max(skip job i, its profit + best among jobs ending by its start)', WEEKLY),
  P('bridges', 'Critical Roads', 'hard', ['graphs', 'dfs', 'tarjan'], 'A road is **critical** (a bridge) if removing it disconnects two cities that were connected. Count the critical roads. There may be several roads between the same two cities.',
    ['First line: n m. Then m lines: u v (u ≠ v).', 'The number of bridges.', '2 ≤ n ≤ 10^5, 1 ≤ m ≤ 2·10^5'],
    ['4 4\n1 2\n2 3\n3 1\n3 4\n', '2 2\n1 2\n1 2\n'],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const adj = Array.from({ length: n + 1 }, () => []);
      for (let e = 0; e < m; e++) { adj[t[2 + 2 * e]].push([t[3 + 2 * e], e]); adj[t[3 + 2 * e]].push([t[2 + 2 * e], e]); }
      const tin = new Int32Array(n + 1).fill(-1);
      const low = new Int32Array(n + 1);
      let timer = 0;
      let bridges = 0;
      for (let s = 1; s <= n; s++) {
        if (tin[s] >= 0) continue;
        const st = [[s, -1, 0]];
        tin[s] = low[s] = timer++;
        while (st.length) {
          const top = st.at(-1);
          const [u, pe] = top;
          if (top[2] < adj[u].length) {
            const [v, e] = adj[u][top[2]++];
            if (e === pe) continue;
            if (tin[v] >= 0) low[u] = Math.min(low[u], tin[v]);
            else { tin[v] = low[v] = timer++; st.push([v, e, 0]); }
          } else {
            st.pop();
            if (st.length) { const p = st.at(-1)[0]; low[p] = Math.min(low[p], low[u]); if (low[u] > tin[p]) bridges++; }
          }
        }
      }
      return `${bridges}\n`;
    },
    (r) => { const n = int(r, 2, 300); const m = int(r, 1, 400); return `${n} ${m}\n${Array.from({ length: m }, () => { const a = int(r, 1, n); let b = int(r, 1, n - 1); if (b >= a) b++; return `${a} ${b}`; }).join('\n')}\n`; },
    [`100000 99999\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2}`).join('\n')}\n`], "Tarjan's low-link values; skip the parent EDGE (not node) to handle parallel roads", WEEKLY),
];

void shuffle;
