/**
 * Batch 4: 40 classic interview / contest problems (original wording).
 *  - 24 go straight into Practice
 *  - 16 form the WEEKLY RESERVE (pool: 'weekly', unlisted): the weekly-contest scheduler uses 4 per week
 *    (easy, medium, medium, hard) and releases them to Practice after each contest.
 * Every answer is unique. Every problem is verified by scripts/verify-problems.js.
 */
import { int, arr, starters } from './helpers.js';

const nums = (inp) => inp.trim().split(/\s+/).map(Number);
const lines = (inp) => inp.replace(/\r/g, '').split('\n');
const M = 1_000_000_007;
const word = (r, len, abc = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: len }, () => abc[int(r, 0, abc.length - 1)]).join('');
const shuffle = (r, a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
/** (a·b) mod M without overflowing doubles: split b into 16-bit halves */
const mulmod = (a, b) => ((((a * (b >>> 16)) % M) * 65536) + a * (b & 65535)) % M;

/** Generic binary heap with a comparator */
function heap(less) {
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

const ROMAN = [
  [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
  [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
];
const toRoman = (n) => ROMAN.reduce((s, [v, sym]) => {
  while (n >= v) {
    s += sym;
    n -= v;
  }
  return s;
}, '');

/** Compact problem constructor: P(slug, title, difficulty, tags, statement, io, samples, solve, gen, edge, hint, extra) */
function P(slug, title, difficulty, tags, description, [inputFormat, outputFormat, constraints], samples, solve, gen, edge, hint, extra = {}) {
  return {
    slug,
    title,
    difficulty,
    tags,
    description,
    inputFormat,
    outputFormat,
    constraints,
    samples: samples.map(([input, output, explanation]) => ({ input, output, ...(explanation && { explanation }) })),
    solve,
    gen,
    edge,
    starterCode: starters(hint),
    ...extra,
  };
}
const WEEKLY = { pool: 'weekly', visibility: 'unlisted' };

export const BATCH4_PROBLEMS = [
  // ============================================================ PRACTICE · EASY
  P('two-sum', 'Two Sum', 'easy', ['hashing', 'arrays'],
    'Find two different positions **i < j** with **a_i + a_j = target**. If several pairs work, print the one with the smallest i, and then the smallest j. Print -1 if no pair exists.',
    ['First line: n target. Second line: n integers.', 'i j (1-based), or -1.', '2 ≤ n ≤ 10^5, |a_i|, |target| ≤ 10^9'],
    [['4 9\n2 7 11 15\n', '1 2\n'], ['3 6\n3 2 4\n', '2 3\n'], ['3 100\n1 2 3\n', '-1\n']],
    (inp) => {
      const t = nums(inp);
      const [n, target] = t;
      const a = t.slice(2, 2 + n);
      const pos = new Map();
      a.forEach((v, i) => (pos.has(v) ? pos.get(v).push(i) : pos.set(v, [i])));
      for (let i = 0; i < n; i++) {
        const list = pos.get(target - a[i]);
        if (!list) continue;
        let lo = 0;
        let hi = list.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (list[mid] <= i) lo = mid + 1;
          else hi = mid;
        }
        if (lo < list.length) return `${i + 1} ${list[lo] + 1}\n`;
      }
      return '-1\n';
    },
    (r) => {
      const n = int(r, 2, 2000);
      const span = r() < 0.5 ? 30 : 1e9;
      return `${n} ${int(r, -span, span)}\n${arr(r, n, -span, span).join(' ')}\n`;
    },
    ['2 2\n1 1\n', `100000 3\n${Array(99998).fill(5).join(' ')} 1 2\n`],
    'map each value to the positions where it appears'),
  P('valid-anagram', 'Valid Anagram', 'easy', ['strings', 'hashing'],
    'Are the two strings **anagrams** of each other (the same letters with the same counts, in any order)? Print `YES` or `NO`.',
    ['Two lines: strings a and b (lowercase).', 'YES or NO', '1 ≤ |a|, |b| ≤ 10^5'],
    [['listen\nsilent\n', 'YES\n'], ['rat\ncar\n', 'NO\n']],
    (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      return `${[...a].sort().join('') === [...b].sort().join('') ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const a = word(r, int(r, 1, 2000), 'abcde');
      const b = r() < 0.5 ? shuffle(r, [...a]).join('') : word(r, a.length + int(r, -1, 1) || 1, 'abcde');
      return `${a}\n${b}\n`;
    },
    ['a\na\n', 'ab\nabc\n', `${'ab'.repeat(50000)}\n${'ba'.repeat(50000)}\n`],
    'count letters in both strings and compare'),
  P('remove-duplicates', 'Remove Duplicates from a Sorted List', 'easy', ['arrays', 'two-pointers'],
    'A list is sorted in non-decreasing order. Print how many **distinct** values it has, then the distinct values in order.',
    ['First line: n. Second line: n sorted integers.', 'First line: k. Second line: the k distinct values.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['6\n1 1 2 3 3 3\n', '3\n1 2 3\n']],
    (inp) => {
      const t = nums(inp);
      const out = [];
      for (let i = 1; i <= t[0]; i++) if (!out.length || out.at(-1) !== t[i]) out.push(t[i]);
      return `${out.length}\n${out.join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -20, 20).sort((a, b) => a - b).join(' ')}\n`;
    },
    ['1\n7\n', `100000\n${Array(100000).fill(-1000000000).join(' ')}\n`],
    'compare each value with the previous one'),
  P('move-zeroes', 'Move the Zeroes', 'easy', ['arrays', 'two-pointers'],
    'Move all zeroes to the **end** of the list while keeping the relative order of the other values.',
    ['First line: n. Second line: n integers.', 'The rearranged list on one line.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['5\n0 1 0 3 12\n', '1 3 12 0 0\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const nz = a.filter((x) => x !== 0);
      return `${[...nz, ...Array(a.length - nz.length).fill(0)].join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${Array.from({ length: n }, () => (r() < 0.4 ? 0 : int(r, -1e9, 1e9))).join(' ')}\n`;
    },
    ['1\n0\n', '3\n1 2 3\n'],
    'write non-zero values forward, then fill the rest with zeroes'),
  P('best-time-to-trade', 'Best Time to Trade', 'easy', ['arrays', 'greedy'],
    'You know the price of a stock for the next **n** days. Buy once and sell once on a **later** day to maximise profit. Print the best profit (0 if no profit is possible).',
    ['First line: n. Second line: n prices.', 'The maximum profit.', '1 ≤ n ≤ 10^5, 0 ≤ price ≤ 10^9'],
    [['6\n7 1 5 3 6 4\n', '5\n', 'Buy at 1, sell at 6.'], ['5\n7 6 4 3 1\n', '0\n']],
    (inp) => {
      const t = nums(inp);
      let lo = Infinity;
      let best = 0;
      for (let i = 1; i <= t[0]; i++) {
        lo = Math.min(lo, t[i]);
        best = Math.max(best, t[i] - lo);
      }
      return `${best}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, 1e9).join(' ')}\n`;
    },
    ['1\n5\n', `100000\n${Array.from({ length: 100000 }, (_, i) => i * 10000).join(' ')}\n`],
    'track the cheapest price so far'),
  P('missing-number', 'The Missing Number', 'easy', ['math', 'bit-manipulation'],
    'You are given **n** distinct numbers from the range 0..n. Exactly one number of that range is missing. Find it.',
    ['First line: n. Second line: n distinct integers.', 'The missing number.', '1 ≤ n ≤ 10^5'],
    [['3\n3 0 1\n', '2\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      let s = (n * (n + 1)) / 2;
      for (let i = 1; i <= n; i++) s -= t[i];
      return `${s}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      const all = shuffle(r, Array.from({ length: n + 1 }, (_, i) => i));
      all.pop();
      return `${n}\n${all.join(' ')}\n`;
    },
    ['1\n0\n', '1\n1\n'],
    'expected sum n(n+1)/2 minus the actual sum'),
  P('count-set-bits', 'Count the 1 Bits', 'easy', ['bit-manipulation'],
    'For each number, print how many **1 bits** its binary representation has.',
    ['First line: q. Then q non-negative integers.', 'q lines.', '1 ≤ q ≤ 10^5, 0 ≤ x ≤ 10^18 (use 64-bit integers)'],
    [['3\n0\n7\n1024\n', '0\n3\n1\n']],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      return `${t.slice(1, Number(t[0]) + 1).map((x) => [...BigInt(x).toString(2)].filter((c) => c === '1').length).join('\n')}\n`;
    },
    (r) => {
      const q = int(r, 1, 2000);
      return `${q}\n${Array.from({ length: q }, () => BigInt(int(r, 0, 1e9)) * BigInt(int(r, 0, 1e9))).join('\n')}\n`;
    },
    ['1\n1000000000000000000\n', '2\n1\n576460752303423487\n'],
    'x & (x - 1) removes the lowest 1 bit'),
  P('roman-to-integer', 'Roman to Integer', 'easy', ['strings', 'math'],
    'Convert a Roman numeral to an integer. Symbols: I=1, V=5, X=10, L=50, C=100, D=500, M=1000. A smaller symbol before a larger one is subtracted (IV = 4, XC = 90).',
    ['One line: a valid Roman numeral.', 'The integer value.', 'The value is between 1 and 3999.'],
    [['MCMXCIV\n', '1994\n'], ['LVIII\n', '58\n']],
    (inp) => {
      const v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
      const s = inp.trim();
      let total = 0;
      for (let i = 0; i < s.length; i++) total += v[s[i]] < (v[s[i + 1]] ?? 0) ? -v[s[i]] : v[s[i]];
      return `${total}\n`;
    },
    (r) => `${toRoman(int(r, 1, 3999))}\n`,
    ['I\n', 'MMMCMXCIX\n', 'XLIX\n'],
    'subtract a symbol when the next one is larger, otherwise add it'),

  // ============================================================ PRACTICE · MEDIUM
  P('integer-to-roman', 'Integer to Roman', 'medium', ['strings', 'greedy'],
    'Convert an integer to a Roman numeral using the standard subtractive forms (4 = IV, 9 = IX, 40 = XL, 90 = XC, 400 = CD, 900 = CM).',
    ['One integer n.', 'The Roman numeral.', '1 ≤ n ≤ 3999'],
    [['1994\n', 'MCMXCIV\n'], ['58\n', 'LVIII\n']],
    (inp) => `${toRoman(nums(inp)[0])}\n`,
    (r) => `${int(r, 1, 3999)}\n`,
    ['1\n', '3999\n', '444\n'],
    'greedily take the largest value (including the subtractive pairs) that fits'),
  P('three-sum', 'Three Numbers Summing to Zero', 'medium', ['two-pointers', 'sorting'],
    'Count the **distinct value triplets** {x, y, z} (taken from different positions) with x + y + z = 0. Triplets with the same values in any order count once.',
    ['First line: n. Second line: n integers.', 'The number of distinct triplets.', '1 ≤ n ≤ 1000, |a_i| ≤ 10^5'],
    [['6\n-1 0 1 2 -1 -4\n', '2\n', '{-1, -1, 2} and {-1, 0, 1}.'], ['3\n0 0 0\n', '1\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1).sort((x, y) => x - y);
      let count = 0;
      for (let i = 0; i < a.length - 2; i++) {
        if (i && a[i] === a[i - 1]) continue;
        let l = i + 1;
        let rr = a.length - 1;
        while (l < rr) {
          const s = a[i] + a[l] + a[rr];
          if (s < 0) l++;
          else if (s > 0) rr--;
          else {
            count++;
            const lv = a[l];
            const rv = a[rr];
            while (l < rr && a[l] === lv) l++;
            while (l < rr && a[rr] === rv) rr--;
          }
        }
      }
      return `${count}\n`;
    },
    (r) => {
      const n = int(r, 1, 400);
      return `${n}\n${arr(r, n, -30, 30).join(' ')}\n`;
    },
    ['2\n0 0\n', `1000\n${Array.from({ length: 1000 }, (_, i) => i - 500).join(' ')}\n`],
    'sort, fix the first value, then two pointers; skip repeated values'),
  P('product-except-self', 'Product of Everything Else', 'medium', ['prefix-sums', 'math'],
    'For every position, print the product of **all other** elements, modulo **1 000 000 007** (as a number in 0..10^9+6). Division is not allowed (some values may be 0).',
    ['First line: n. Second line: n integers.', 'n values on one line.', '2 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['4\n1 2 3 4\n', '24 12 8 6\n'], ['3\n-1 0 5\n', '0 1000000002 0\n', '−5 mod 10^9+7 = 1000000002.']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1).map((x) => ((x % M) + M) % M);
      const n = a.length;
      const pre = new Array(n + 1);
      pre[0] = 1;
      for (let i = 0; i < n; i++) pre[i + 1] = mulmod(pre[i], a[i]);
      const out = new Array(n);
      let suf = 1;
      for (let i = n - 1; i >= 0; i--) {
        out[i] = mulmod(pre[i], suf);
        suf = mulmod(suf, a[i]);
      }
      return `${out.join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 2, 2000);
      return `${n}\n${Array.from({ length: n }, () => (r() < 0.05 ? 0 : int(r, -1e9, 1e9))).join(' ')}\n`;
    },
    ['2\n0 0\n', `100000\n${Array.from({ length: 100000 }, (_, i) => 1e9 - i).join(' ')}\n`],
    'prefix products times suffix products'),
  P('rotate-array', 'Rotate the List', 'medium', ['arrays'],
    'Rotate the list to the **right** by **k** steps (the last element moves to the front, k times).',
    ['First line: n k. Second line: n integers.', 'The rotated list.', '1 ≤ n ≤ 10^5, 0 ≤ k ≤ 10^9'],
    [['7 3\n1 2 3 4 5 6 7\n', '5 6 7 1 2 3 4\n']],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const a = t.slice(2, 2 + n);
      const s = k % n;
      return `${[...a.slice(n - s), ...a.slice(0, n - s)].join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n} ${int(r, 0, 1e9)}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    ['1 1000000000\n5\n', '3 3\n1 2 3\n'],
    'k mod n, then join the last k elements with the first n−k'),
  P('longest-consecutive-run', 'Longest Consecutive Run', 'medium', ['hashing'],
    'Find the length of the longest run of **consecutive integers** (like 4, 5, 6, 7) that can be formed from the values, in any order. Duplicates don\'t help. O(n log n) or better.',
    ['First line: n. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['6\n100 4 200 1 3 2\n', '4\n', '1, 2, 3, 4.']],
    (inp) => {
      const t = nums(inp);
      const s = new Set(t.slice(1, t[0] + 1));
      let best = 0;
      for (const x of s) {
        if (s.has(x - 1)) continue;
        let y = x;
        while (s.has(y + 1)) y++;
        best = Math.max(best, y - x + 1);
      }
      return `${best}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -200, 200).join(' ')}\n`;
    },
    ['1\n5\n', `100000\n${shuffle(() => 0.42, Array.from({ length: 100000 }, (_, i) => i * 2)).join(' ')}\n`],
    'put everything in a set; only start counting at values with no predecessor'),
  P('jump-game', 'Jump Game', 'medium', ['greedy'],
    'You start at position 1. The value at each position is the **maximum** jump length from there. Can you reach the last position? Print `YES` or `NO`.',
    ['First line: n. Second line: n non-negative integers.', 'YES or NO', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^5'],
    [['5\n2 3 1 1 4\n', 'YES\n'], ['5\n3 2 1 0 4\n', 'NO\n']],
    (inp) => {
      const t = nums(inp);
      let reach = 0;
      for (let i = 0; i < t[0]; i++) {
        if (i > reach) return 'NO\n';
        reach = Math.max(reach, i + t[1 + i]);
      }
      return 'YES\n';
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 2 : 5).join(' ')}\n`;
    },
    ['1\n0\n', `100000\n${Array(100000).fill(1).join(' ')}\n`],
    'track the furthest position reachable so far'),
  P('min-path-sum', 'Cheapest Path Through a Grid', 'medium', ['dp', 'grid'],
    'Walk from the top-left to the bottom-right cell of a grid, moving only **right** or **down**. Every cell has a cost. Print the minimum total cost, including the start and end cells.',
    ['First line: r c. Then r lines with c non-negative integers.', 'The minimum cost.', '1 ≤ r, c ≤ 300, 0 ≤ cost ≤ 1000'],
    [['3 3\n1 3 1\n1 5 1\n4 2 1\n', '7\n', '1 → 3 → 1 → 1 → 1.']],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const dp = new Array(C).fill(Infinity);
      dp[0] = 0;
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) dp[j] = Math.min(dp[j], j ? dp[j - 1] : Infinity) + t[2 + i * C + j];
      return `${dp[C - 1]}\n`;
    },
    (r) => {
      const R = int(r, 1, 40);
      const C = int(r, 1, 40);
      return `${R} ${C}\n${Array.from({ length: R }, () => arr(r, C, 0, 1000).join(' ')).join('\n')}\n`;
    },
    ['1 1\n5\n', `300 300\n${Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => (i * 7 + j * 13) % 1001).join(' ')).join('\n')}\n`],
    'dp[i][j] = cost[i][j] + min(dp[i-1][j], dp[i][j-1])'),
  P('house-robber', 'Quiet Thief', 'medium', ['dp'],
    'Houses stand in a row, each holding some money. You cannot take from **two neighbouring houses**. What is the most money you can collect?',
    ['First line: n. Second line: n non-negative integers.', 'The maximum total.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9'],
    [['4\n1 2 3 1\n', '4\n'], ['5\n2 7 9 3 1\n', '12\n']],
    (inp) => {
      const t = nums(inp);
      let take = 0;
      let skip = 0;
      for (let i = 1; i <= t[0]; i++) [take, skip] = [skip + t[i], Math.max(take, skip)];
      return `${Math.max(take, skip)}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, 1e9).join(' ')}\n`;
    },
    ['1\n9\n', `100000\n${Array(100000).fill(1000000000).join(' ')}\n`],
    'best(i) = max(best(i-1), best(i-2) + a_i)'),
  P('decode-ways', 'Decode the Message', 'medium', ['dp', 'strings'],
    'Letters are encoded as numbers: A = 1, B = 2, …, Z = 26. Given a string of digits, count the ways it can be decoded, **modulo 1 000 000 007**. Codes cannot have leading zeros ("06" is not 6).',
    ['One line: a string of digits.', 'The number of decodings mod 10^9 + 7.', '1 ≤ length ≤ 10^5'],
    [['226\n', '3\n', '"BZ", "VF", "BBF".'], ['06\n', '0\n']],
    (inp) => {
      const s = inp.trim();
      let prev = 1;
      let cur = s[0] === '0' ? 0 : 1;
      for (let i = 1; i < s.length; i++) {
        let next = s[i] !== '0' ? cur : 0;
        const two = Number(s.slice(i - 1, i + 1));
        if (s[i - 1] !== '0' && two <= 26) next = (next + prev) % M;
        [prev, cur] = [cur, next];
      }
      return `${cur}\n`;
    },
    (r) => `${Array.from({ length: int(r, 1, 3000) }, () => (r() < 0.6 ? int(r, 1, 2) : int(r, 0, 9))).join('')}\n`,
    ['0\n', '10\n', `${'1'.repeat(100000)}\n`],
    'ways(i) = ways(i-1) if s[i] ≠ 0, plus ways(i-2) if s[i-1..i] is 10..26'),
  P('coin-change-min', 'Fewest Coins', 'medium', ['dp'],
    'Using unlimited coins of the given values, make exactly **target** with as **few coins** as possible. Print the number of coins, or -1 if it is impossible.',
    ['First line: n target. Second line: n coin values.', 'The fewest coins, or -1.', '1 ≤ n ≤ 100, 0 ≤ target ≤ 10^4, 1 ≤ coin ≤ 10^4'],
    [['3 11\n1 2 5\n', '3\n', '5 + 5 + 1.'], ['1 3\n2\n', '-1\n']],
    (inp) => {
      const t = nums(inp);
      const [n, target] = t;
      const best = new Array(target + 1).fill(Infinity);
      best[0] = 0;
      for (let v = 1; v <= target; v++) for (let i = 0; i < n; i++) if (t[2 + i] <= v) best[v] = Math.min(best[v], best[v - t[2 + i]] + 1);
      return `${best[target] === Infinity ? -1 : best[target]}\n`;
    },
    (r) => {
      const n = int(r, 1, 15);
      return `${n} ${int(r, 0, 3000)}\n${arr(r, n, 2, 80).join(' ')}\n`;
    },
    ['1 0\n5\n', `100 10000\n${Array.from({ length: 100 }, (_, i) => 3 * i + 7).join(' ')}\n`],
    'best[v] = min over coins of best[v − coin] + 1'),

  // ============================================================ PRACTICE · HARD
  P('trapping-rain-water', 'Trapping Rain Water', 'hard', ['two-pointers', 'stack'],
    'Bars of width 1 have the given heights. After it rains, how many units of water are trapped between the bars?',
    ['First line: n. Second line: n heights.', 'Total trapped water.', '1 ≤ n ≤ 2·10^5, 0 ≤ h ≤ 10^9'],
    [['12\n0 1 0 2 1 0 1 3 2 1 2 1\n', '6\n']],
    (inp) => {
      const t = nums(inp);
      const h = t.slice(1, t[0] + 1);
      let l = 0;
      let rr = h.length - 1;
      let lm = 0;
      let rm = 0;
      let water = 0;
      while (l < rr) {
        if (h[l] < h[rr]) {
          lm = Math.max(lm, h[l]);
          water += lm - h[l++];
        } else {
          rm = Math.max(rm, h[rr]);
          water += rm - h[rr--];
        }
      }
      return `${water}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 10 : 1e9).join(' ')}\n`;
    },
    ['1\n5\n', `200000\n${Array.from({ length: 200000 }, (_, i) => (i === 0 || i === 199999 ? 1e9 : 0)).join(' ')}\n`],
    'two pointers with the best wall seen from each side'),
  P('running-median', 'Running Median', 'hard', ['heap', 'data-structures'],
    'Numbers arrive one at a time. After each one, print the **median** of all numbers so far. When the count is even, print the **smaller** of the two middle values.',
    ['First line: n. Second line: n integers.', 'n medians on one line.', '1 ≤ n ≤ 5·10^4, |a_i| ≤ 10^6'],
    [['5\n5 15 1 3 8\n', '5 5 5 3 5\n']],
    (inp) => {
      const t = nums(inp);
      const lo = heap((a, b) => a > b); // max-heap: lower half
      const hi = heap((a, b) => a < b); // min-heap: upper half
      const out = [];
      for (let i = 1; i <= t[0]; i++) {
        const x = t[i];
        if (!lo.size || x <= lo.peek()) lo.push(x);
        else hi.push(x);
        if (lo.size > hi.size + 1) hi.push(lo.pop());
        else if (hi.size > lo.size) lo.push(hi.pop());
        out.push(lo.peek());
      }
      return `${out.join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${arr(r, n, -1e6, 1e6).join(' ')}\n`;
    },
    ['1\n-7\n', `50000\n${Array.from({ length: 50000 }, (_, i) => ((i * 7919) % 2000001) - 1000000).join(' ')}\n`],
    'two heaps: a max-heap for the lower half, a min-heap for the upper half'),
  P('longest-valid-parentheses', 'Longest Valid Parentheses', 'hard', ['stack', 'dp'],
    'Find the length of the longest **contiguous** substring of `(` and `)` that is a correctly matched parentheses sequence.',
    ['One line: a string of ( and ).', 'A single integer (0 if none).', '1 ≤ length ≤ 10^5'],
    [['(()\n', '2\n'], [')()())\n', '4\n']],
    (inp) => {
      const s = inp.trim();
      const st = [-1];
      let best = 0;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') st.push(i);
        else {
          st.pop();
          if (!st.length) st.push(i);
          else best = Math.max(best, i - st.at(-1));
        }
      }
      return `${best}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), '()')}\n`,
    [')\n', `${'()'.repeat(50000)}\n`, `${'('.repeat(50000)}${')'.repeat(50000)}\n`],
    'a stack of indices, with the index of the last unmatched ) at the bottom'),
  P('negative-cycle', 'Money Loop', 'hard', ['graphs', 'bellman-ford'],
    'A directed graph has **n** nodes and **m** weighted edges (weights may be negative). Is there a **cycle with negative total weight** anywhere in the graph? Print `YES` or `NO`.',
    ['First line: n m. Then m lines: u v w (edge from u to v).', 'YES or NO', '1 ≤ n ≤ 300, 0 ≤ m ≤ 2000, |w| ≤ 1000'],
    [['3 3\n1 2 1\n2 3 -2\n3 1 -1\n', 'YES\n'], ['3 3\n1 2 1\n2 3 -2\n3 1 2\n', 'NO\n']],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const dist = new Array(n + 1).fill(0); // virtual source to every node
      for (let k = 0; k < n; k++) {
        let changed = false;
        for (let i = 0; i < m; i++) {
          const u = t[2 + 3 * i];
          const v = t[3 + 3 * i];
          const w = t[4 + 3 * i];
          if (dist[u] + w < dist[v]) {
            dist[v] = dist[u] + w;
            changed = true;
          }
        }
        if (!changed) return 'NO\n';
      }
      return 'YES\n';
    },
    (r) => {
      const n = int(r, 1, 60);
      const m = int(r, 0, 200);
      return `${n} ${m}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)} ${int(r, -5, 30)}`).join('\n')}${m ? '\n' : ''}`;
    },
    ['1 0\n', '1 1\n1 1 -1\n', `300 299\n${Array.from({ length: 299 }, (_, i) => `${i + 1} ${i + 2} -1000`).join('\n')}\n`],
    'Bellman-Ford from a virtual source: if round n still relaxes an edge, there is a negative cycle'),
  P('lru-cache', 'LRU Cache', 'hard', ['design', 'hashing'],
    'Simulate a cache that holds at most **c** keys. `PUT k v` stores a value (updating it if present). `GET k` prints the value, or -1 if absent. Both operations make k the **most recently used** key. When a PUT would exceed the capacity, first evict the **least recently used** key.',
    ['First line: c q. Then q lines: GET k or PUT k v.', 'One line per GET.', '1 ≤ c ≤ 10^5, 1 ≤ q ≤ 2·10^5, keys and values are integers ≤ 10^9'],
    [['2 7\nPUT 1 1\nPUT 2 2\nGET 1\nPUT 3 3\nGET 2\nGET 3\nGET 1\n', '1\n-1\n3\n1\n']],
    (inp) => {
      const L = lines(inp);
      const [c, q] = L[0].trim().split(/\s+/).map(Number);
      const cache = new Map();
      const out = [];
      for (let i = 1; i <= q; i++) {
        const [op, k, v] = L[i].trim().split(/\s+/);
        if (op === 'GET') {
          if (!cache.has(k)) out.push(-1);
          else {
            const val = cache.get(k);
            cache.delete(k);
            cache.set(k, val);
            out.push(val);
          }
        } else {
          if (cache.has(k)) cache.delete(k);
          else if (cache.size >= c) cache.delete(cache.keys().next().value);
          cache.set(k, v);
        }
      }
      return `${out.join('\n')}\n`;
    },
    (r) => {
      const c = int(r, 1, 20);
      const q = int(r, 1, 2000);
      const ops = Array.from({ length: q }, (_, i) => (i === q - 1 || r() < 0.5 ? `GET ${int(r, 1, 40)}` : `PUT ${int(r, 1, 40)} ${int(r, 0, 1e9)}`));
      return `${c} ${q}\n${ops.join('\n')}\n`;
    },
    ['1 3\nPUT 5 9\nPUT 6 8\nGET 5\n', `100000 200000\n${Array.from({ length: 200000 }, (_, i) => (i % 2 ? `GET ${(i * 31) % 150000}` : `PUT ${i % 150000} ${i}`)).join('\n')}\n`],
    'a hash map plus a recency order (an ordered dict, or a hash map + doubly linked list)'),
  P('equal-partition', 'Split Into Two Equal Halves', 'hard', ['dp', 'knapsack', 'bitset'],
    'Can the numbers be split into **two groups with equal sums**? Every number goes into exactly one group. Print `YES` or `NO`.',
    ['First line: n. Second line: n positive integers.', 'YES or NO', '1 ≤ n ≤ 100, 1 ≤ a_i ≤ 100'],
    [['4\n1 5 11 5\n', 'YES\n', '{1, 5, 5} and {11}.'], ['4\n1 2 3 5\n', 'NO\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const total = a.reduce((x, y) => x + y, 0);
      if (total % 2) return 'NO\n';
      const can = new Uint8Array(total / 2 + 1);
      can[0] = 1;
      for (const x of a) for (let s = total / 2; s >= x; s--) if (can[s - x]) can[s] = 1;
      return `${can[total / 2] ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const n = int(r, 1, 100);
      return `${n}\n${arr(r, n, 1, r() < 0.5 ? 10 : 100).join(' ')}\n`;
    },
    ['1\n2\n', '2\n100 100\n', `100\n${Array.from({ length: 100 }, (_, i) => (i % 2 ? 100 : 99)).join(' ')}\n`],
    'subset sum to total/2'),

  // ============================================================ WEEKLY RESERVE · EASY (4)
  P('string-rotation', 'Rotated String', 'easy', ['strings'],
    'String b is a **rotation** of a if you can move some prefix of a to its end and get b (e.g. `waterbottle` → `erbottlewat`). Print `YES` or `NO`.',
    ['Two lines: a and b.', 'YES or NO', '1 ≤ |a|, |b| ≤ 10^5'],
    [['waterbottle\nerbottlewat\n', 'YES\n'], ['abc\nacb\n', 'NO\n']],
    (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      return `${a.length === b.length && (a + a).includes(b) ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const a = word(r, int(r, 1, 2000), 'ab');
      const k = int(r, 0, a.length - 1);
      return `${a}\n${r() < 0.6 ? a.slice(k) + a.slice(0, k) : word(r, a.length, 'ab')}\n`;
    },
    ['a\na\n', 'ab\nabc\n'],
    'b is a rotation of a exactly when |a| = |b| and b appears inside a + a', WEEKLY),
  P('word-count', 'Word Count', 'easy', ['strings'],
    'Count the **words** in a line of text, where a word is a maximal run of letters (A–Z, a–z). Everything else separates words.',
    ['One line of text.', 'The number of words.', '1 ≤ length ≤ 10^5'],
    [["It's a beautiful day... isn't it?\n", '8\n', 'It, s, a, beautiful, day, isn, t, it.']],
    (inp) => `${(lines(inp)[0].match(/[A-Za-z]+/g) ?? []).length}\n`,
    (r) => `${word(r, int(r, 1, 3000), 'abAB  .,!-\'1').replace(/^ /, 'x')}\n`,
    ['...\n', 'one\n'],
    'scan and count where a letter follows a non-letter', WEEKLY),
  P('alternating-sum', 'Alternating Sum', 'easy', ['math', 'warmup'],
    'Compute a_1 − a_2 + a_3 − a_4 + … for the given numbers.',
    ['First line: n. Second line: n integers.', 'The alternating sum.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['4\n5 3 8 1\n', '9\n']],
    (inp) => {
      const t = nums(inp);
      let s = 0;
      for (let i = 1; i <= t[0]; i++) s += i % 2 ? t[i] : -t[i];
      return `${s}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    ['1\n-9\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i % 2 ? -1e9 : 1e9)).join(' ')}\n`],
    'add values at odd positions and subtract the others', WEEKLY),
  P('max-consecutive-ones', 'Longest Streak of Ones', 'easy', ['strings', 'arrays'],
    'Given a binary string, print the length of its longest block of consecutive `1`s.',
    ['One line: a string of 0s and 1s.', 'A single integer.', '1 ≤ length ≤ 10^5'],
    [['1101110\n', '3\n']],
    (inp) => `${Math.max(0, ...inp.trim().split('0').map((x) => x.length))}\n`,
    (r) => `${Array.from({ length: int(r, 1, 3000) }, () => (r() < 0.7 ? 1 : 0)).join('')}\n`,
    ['0\n', `${'1'.repeat(100000)}\n`],
    'count the current streak and reset it at every 0', WEEKLY),

  // ============================================================ WEEKLY RESERVE · MEDIUM (8)
  P('gas-station', 'Round Trip', 'medium', ['greedy'],
    'A circular road has **n** fuel stations. Station i gives gas_i fuel, and driving to the next station costs cost_i. With an empty tank, from which station (1-based) can you complete the full circle? If several work, print the smallest index; print -1 if none does.',
    ['First line: n. Second line: gas. Third line: cost.', 'The starting station, or -1.', '1 ≤ n ≤ 10^5, 0 ≤ gas_i, cost_i ≤ 10^4'],
    [['5\n1 2 3 4 5\n3 4 5 1 2\n', '4\n'], ['3\n2 3 4\n3 4 3\n', '-1\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      // greedy: if starting at j fails at k, every start between j and k fails too, so this is the SMALLEST valid start
      let total = 0;
      let tank = 0;
      let start = 0;
      for (let i = 0; i < n; i++) {
        const d = t[1 + i] - t[1 + n + i];
        total += d;
        tank += d;
        if (tank < 0) {
          start = i + 1;
          tank = 0;
        }
      }
      if (total < 0) return '-1\n';
      return `${start + 1}\n`;
    },
    (r) => {
      const n = int(r, 1, 1500);
      return `${n}\n${arr(r, n, 0, 10).join(' ')}\n${arr(r, n, 0, 10).join(' ')}\n`;
    },
    ['1\n0\n0\n', '2\n1 1\n1 1\n'],
    'if the total gas covers the total cost, the station after the last point where the tank dipped below zero works', WEEKLY),
  P('meeting-rooms', 'Meeting Rooms', 'medium', ['sorting', 'greedy', 'sweep-line'],
    'Meetings are half-open time intervals [s, e) (a meeting ending at 10 frees the room for one starting at 10). What is the **minimum number of rooms** needed to hold them all?',
    ['First line: n. Then n lines: s e.', 'A single integer.', '1 ≤ n ≤ 10^5, 0 ≤ s < e ≤ 10^9'],
    [['3\n0 30\n5 10\n15 20\n', '2\n'], ['2\n7 10\n10 12\n', '1\n']],
    (inp) => {
      const t = nums(inp);
      const ev = [];
      for (let i = 0; i < t[0]; i++) ev.push([t[1 + 2 * i], 1], [t[2 + 2 * i], -1]);
      ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let cur = 0;
      let best = 0;
      for (const [, d] of ev) best = Math.max(best, (cur += d));
      return `${best}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${Array.from({ length: n }, () => {
        const s = int(r, 0, 1000);
        return `${s} ${s + int(r, 1, 100)}`;
      }).join('\n')}\n`;
    },
    ['1\n0 1\n', `100000\n${Array(100000).fill('0 1000000000').join('\n')}\n`],
    'sort start and end events; ends before starts at the same time', WEEKLY),
  P('daily-temperatures', 'Warmer Days', 'medium', ['monotonic-stack'],
    'For each day, print how many days you must wait for a **strictly warmer** temperature, or 0 if it never comes.',
    ['First line: n. Second line: n temperatures.', 'n integers on one line.', '1 ≤ n ≤ 10^5, 0 ≤ t ≤ 100'],
    [['8\n73 74 75 71 69 72 76 73\n', '1 1 4 2 1 1 0 0\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const res = new Array(a.length).fill(0);
      const st = [];
      a.forEach((x, i) => {
        while (st.length && a[st.at(-1)] < x) {
          const j = st.pop();
          res[j] = i - j;
        }
        st.push(i);
      });
      return `${res.join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, 100).join(' ')}\n`;
    },
    ['1\n50\n', `100000\n${Array.from({ length: 100000 }, (_, i) => 100 - (i % 101)).join(' ')}\n`],
    'monotonic stack of days still waiting', WEEKLY),
  P('rotting-oranges', 'Spreading Rot', 'medium', ['bfs', 'grid'],
    'In a grid, 0 is empty, 1 is a fresh orange and 2 is a rotten one. Every minute, fresh oranges next to (up/down/left/right) a rotten one become rotten. How many minutes until no fresh orange is left? Print -1 if some can never rot.',
    ['First line: r c. Then r lines with c values (0, 1 or 2).', 'Minutes, or -1.', '1 ≤ r, c ≤ 300'],
    [['3 3\n2 1 1\n1 1 0\n0 1 1\n', '4\n'], ['1 2\n0 2\n', '0\n']],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const g = t.slice(2, 2 + R * C);
      let q = [];
      let fresh = 0;
      g.forEach((v, i) => (v === 2 ? q.push(i) : v === 1 && fresh++));
      let minutes = 0;
      while (q.length && fresh) {
        const next = [];
        for (const cell of q) {
          const x = Math.floor(cell / C);
          const y = cell % C;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < R && ny < C && g[nx * C + ny] === 1) {
              g[nx * C + ny] = 2;
              fresh--;
              next.push(nx * C + ny);
            }
          }
        }
        q = next;
        minutes++;
      }
      return `${fresh ? -1 : minutes}\n`;
    },
    (r) => {
      const R = int(r, 1, 30);
      const C = int(r, 1, 30);
      return `${R} ${C}\n${Array.from({ length: R }, () => Array.from({ length: C }, () => (r() < 0.1 ? 2 : r() < 0.8 ? 1 : 0)).join(' ')).join('\n')}\n`;
    },
    ['1 1\n1\n', `300 300\n${Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => (i === 0 && j === 0 ? 2 : 1)).join(' ')).join('\n')}\n`],
    'multi-source BFS, one layer per minute', WEEKLY),
  P('kth-missing-positive', 'K-th Missing Positive', 'medium', ['binary-search'],
    'A sorted list of distinct positive integers is given. Counting 1, 2, 3, …, find the **k-th positive integer that is missing** from it.',
    ['First line: n k. Second line: n sorted distinct positive integers.', 'A single integer.', '1 ≤ n ≤ 10^5, 1 ≤ a_i ≤ 10^9, 1 ≤ k ≤ 10^9'],
    [['5 5\n2 3 4 7 11\n', '9\n', 'Missing: 1, 5, 6, 8, 9, …']],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      let lo = 0;
      let hi = n;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (t[2 + mid] - (mid + 1) < k) lo = mid + 1;
        else hi = mid;
      }
      return `${lo + k}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      const s = [...new Set(arr(r, n, 1, 5000))].sort((a, b) => a - b);
      return `${s.length} ${int(r, 1, 6000)}\n${s.join(' ')}\n`;
    },
    ['1 1\n1\n', `100000 1000000000\n${Array.from({ length: 100000 }, (_, i) => i + 1).join(' ')}\n`],
    'before index i there are a_i − (i+1) missing numbers; binary search on that', WEEKLY),
  P('pascal-row', "Pascal's Row", 'medium', ['math', 'combinatorics', 'modular-arithmetic'],
    "Print row **n** of Pascal's triangle (C(n,0) … C(n,n)) modulo **1 000 000 007**. Row 0 is `1`.",
    ['One integer n.', 'n + 1 integers on one line.', '0 ≤ n ≤ 5·10^4'],
    [['4\n', '1 4 6 4 1\n']],
    (inp) => {
      const n = nums(inp)[0];
      const inv = new Array(n + 2).fill(1);
      for (let i = 2; i <= n + 1; i++) inv[i] = (M - mulmod(Math.floor(M / i), inv[M % i])) % M;
      const row = [1];
      for (let k = 1; k <= n; k++) row.push(mulmod(mulmod(row[k - 1], n - k + 1), inv[k]));
      return `${row.join(' ')}\n`;
    },
    (r) => `${int(r, 0, 3000)}\n`,
    ['0\n', '1\n', '50000\n'],
    'C(n,k) = C(n,k−1) · (n−k+1) / k, dividing with modular inverses', WEEKLY),
  P('zigzag-text', 'Zigzag Writing', 'medium', ['strings', 'simulation'],
    'Write the string in a **zigzag** over r rows (down the rows, then diagonally back up, and repeat), then read it row by row. With r = 3, `PAYPALISHIRING` becomes `PAHNAPLSIIGYIR`.',
    ['First line: r. Second line: the string.', 'The string read row by row.', '1 ≤ r ≤ 1000, 1 ≤ length ≤ 10^5'],
    [['3\nPAYPALISHIRING\n', 'PAHNAPLSIIGYIR\n'], ['1\nAB\n', 'AB\n']],
    (inp) => {
      const L = lines(inp);
      const rows = Number(L[0].trim());
      const s = L[1].trim();
      if (rows === 1) return `${s}\n`;
      const buf = Array.from({ length: rows }, () => []);
      let row = 0;
      let dir = 1;
      for (const ch of s) {
        buf[row].push(ch);
        if (row === 0) dir = 1;
        else if (row === rows - 1) dir = -1;
        row += dir;
      }
      return `${buf.map((b) => b.join('')).join('')}\n`;
    },
    (r) => `${int(r, 1, 12)}\n${word(r, int(r, 1, 2000), 'ABCDEFGH')}\n`,
    ['1000\nA\n', `2\n${'XY'.repeat(50000)}\n`],
    'walk the rows down and up, appending each character to its row', WEEKLY),
  P('partition-labels', 'Partition Labels', 'medium', ['greedy', 'strings'],
    'Cut the string into as **many parts as possible** so that every letter appears in at most one part. Print the sizes of the parts from left to right.',
    ['One line: a lowercase string.', 'The part sizes on one line.', '1 ≤ length ≤ 10^5'],
    [['ababcbacadefegdehijhklij\n', '9 7 8\n']],
    (inp) => {
      const s = inp.trim();
      const last = {};
      [...s].forEach((c, i) => (last[c] = i));
      const out = [];
      let start = 0;
      let end = 0;
      [...s].forEach((c, i) => {
        end = Math.max(end, last[c]);
        if (i === end) {
          out.push(end - start + 1);
          start = i + 1;
        }
      });
      return `${out.join(' ')}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), 'abcdefghij'.slice(0, int(r, 1, 10)))}\n`,
    ['a\n', 'abcdefghijklmnopqrstuvwxyz\n'],
    'extend the current part to the last occurrence of every letter in it', WEEKLY),

  // ============================================================ WEEKLY RESERVE · HARD (4)
  P('minimum-window', 'Minimum Window', 'hard', ['sliding-window', 'hashing'],
    'Find the length of the **shortest substring of s** that contains every character of t (with multiplicity: if t has two `a`s, the window needs two). Print -1 if there is none.',
    ['Two lines: s and t.', 'The length, or -1.', '1 ≤ |s|, |t| ≤ 10^5 (letters only)'],
    [['ADOBECODEBANC\nABC\n', '4\n', '"BANC".'], ['a\naa\n', '-1\n']],
    (inp) => {
      const [s, t] = lines(inp).map((x) => x.trim());
      const need = new Map();
      for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);
      let missing = t.length;
      let best = Infinity;
      for (let l = 0, rr = 0; rr < s.length; rr++) {
        if (need.has(s[rr])) {
          if (need.get(s[rr]) > 0) missing--;
          need.set(s[rr], need.get(s[rr]) - 1);
        }
        while (!missing) {
          best = Math.min(best, rr - l + 1);
          if (need.has(s[l])) {
            need.set(s[l], need.get(s[l]) + 1);
            if (need.get(s[l]) > 0) missing++;
          }
          l++;
        }
      }
      return `${best === Infinity ? -1 : best}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), 'abcdAB')}\n${word(r, int(r, 1, 6), 'abcdAB')}\n`,
    ['a\na\n', `${'a'.repeat(99999)}b\nab\n`],
    'sliding window: grow right until everything is covered, then shrink left', WEEKLY),
  P('distinct-substrings', 'Distinct Substrings', 'hard', ['strings', 'hashing', 'suffix-structures'],
    'How many **different non-empty substrings** does the string have?',
    ['One line: a lowercase string.', 'A single integer.', '1 ≤ |s| ≤ 500'],
    [['abab\n', '7\n', 'a, b, ab, ba, aba, bab, abab.']],
    (inp) => {
      const s = inp.trim();
      const set = new Set();
      for (let i = 0; i < s.length; i++) for (let j = i + 1; j <= s.length; j++) set.add(s.slice(i, j));
      return `${set.size}\n`;
    },
    (r) => `${word(r, int(r, 1, 200), 'ab'.concat(r() < 0.5 ? 'c' : ''))}\n`,
    ['a\n', `${'a'.repeat(500)}\n`, `${'abcdefghij'.repeat(50)}\n`],
    'compare every substring with a set of hashes (or count new prefixes per suffix)', WEEKLY),
  P('word-ladder', 'Word Ladder', 'hard', ['bfs', 'graphs', 'strings'],
    'Turn the start word into the end word by changing **one letter at a time**, where every intermediate word (and the end word) must be in the dictionary. Print the number of words in the shortest such sequence (including start and end), or 0 if impossible.',
    ['First line: start end. Second line: n. Third line: n dictionary words. All words have the same length.', 'The ladder length, or 0.', '1 ≤ n ≤ 5000, word length ≤ 5, lowercase'],
    [['hit cog\n6\nhot dot dog lot log cog\n', '5\n', 'hit → hot → dot → dog → cog.'], ['hit cog\n5\nhot dot dog lot log\n', '0\n']],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      const [start, end] = t;
      const dict = new Set(t.slice(3, 3 + Number(t[2])));
      if (!dict.has(end)) return '0\n';
      if (start === end) return '1\n';
      const seen = new Set([start]);
      let layer = [start];
      for (let steps = 2; layer.length; steps++) {
        const next = [];
        for (const w of layer) {
          for (let i = 0; i < w.length; i++) {
            for (let c = 97; c < 123; c++) {
              const nw = w.slice(0, i) + String.fromCharCode(c) + w.slice(i + 1);
              if (!dict.has(nw) || seen.has(nw)) continue;
              if (nw === end) return `${steps}\n`;
              seen.add(nw);
              next.push(nw);
            }
          }
        }
        layer = next;
      }
      return '0\n';
    },
    (r) => {
      const len = int(r, 2, 4);
      const abc = 'abcdef';
      const n = int(r, 1, 800);
      const dict = Array.from({ length: n }, () => word(r, len, abc));
      return `${word(r, len, abc)} ${dict[int(r, 0, n - 1)]}\n${n}\n${dict.join(' ')}\n`;
    },
    ['a c\n3\na b c\n', 'aa aa\n1\naa\n'],
    'BFS over words; neighbours differ in one position', WEEKLY),
  P('all-pairs-shortest', 'Route Planner', 'hard', ['graphs', 'floyd-warshall'],
    'A directed road map has **n** cities and **m** one-way roads with lengths. Answer **q** queries "shortest distance from u to v", printing -1 when v cannot be reached. (The distance from a city to itself is 0.)',
    ['First line: n m q. Then m lines: u v w. Then q lines: u v.', 'q lines.', '1 ≤ n ≤ 100, 0 ≤ m ≤ 5000, 1 ≤ q ≤ 10^4, 1 ≤ w ≤ 10^6'],
    [['3 3 3\n1 2 4\n2 3 1\n1 3 10\n1 3\n3 1\n2 2\n', '5\n-1\n0\n']],
    (inp) => {
      const t = nums(inp);
      const [n, m, q] = t;
      const INF = Infinity;
      const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? 0 : INF)));
      for (let i = 0; i < m; i++) {
        const [u, v, w] = [t[3 + 3 * i], t[4 + 3 * i], t[5 + 3 * i]];
        d[u][v] = Math.min(d[u][v], w);
      }
      for (let k = 1; k <= n; k++) for (let i = 1; i <= n; i++) for (let j = 1; j <= n; j++) if (d[i][k] + d[k][j] < d[i][j]) d[i][j] = d[i][k] + d[k][j];
      const base = 3 + 3 * m;
      const out = [];
      for (let i = 0; i < q; i++) {
        const x = d[t[base + 2 * i]][t[base + 2 * i + 1]];
        out.push(x === INF ? -1 : x);
      }
      return `${out.join('\n')}\n`;
    },
    (r) => {
      const n = int(r, 1, 40);
      const m = int(r, 0, 200);
      const q = int(r, 1, 300);
      return `${n} ${m} ${q}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)} ${int(r, 1, 1e6)}`).join('\n')}${m ? '\n' : ''}${Array.from({ length: q }, () => `${int(r, 1, n)} ${int(r, 1, n)}`).join('\n')}\n`;
    },
    ['1 0 1\n1 1\n', `100 99 3\n${Array.from({ length: 99 }, (_, i) => `${i + 1} ${i + 2} 1000000`).join('\n')}\n1 100\n100 1\n50 50\n`],
    'Floyd–Warshall: try every city k as a stop-over', WEEKLY),
];
