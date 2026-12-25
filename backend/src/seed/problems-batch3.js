/**
 * Batch 3: 35 more official problems covering data structures, graphs, strings, math and classic DP.
 * Same shape as problems.js. Every answer is unique (no "print any valid answer"), so plain output comparison works.
 * All of them are verified by scripts/verify-problems.js (an independent Python solution must pass every test).
 */
import { int, arr, starters } from './helpers.js';

const nums = (inp) => inp.trim().split(/\s+/).map(Number);
const lines = (inp) => inp.replace(/\r/g, '').split('\n');
const M = 1_000_000_007;
const word = (r, len, abc = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: len }, () => abc[int(r, 0, abc.length - 1)]).join('');
const matrixText = (rows) => rows.map((row) => row.join(' ')).join('\n');

/** Small binary min-heap of numbers (for the lexicographic topological order) */
function minHeap() {
  const a = [];
  return {
    get size() {
      return a.length;
    },
    push(x) {
      a.push(x);
      let i = a.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (a[p] <= a[i]) break;
        [a[p], a[i]] = [a[i], a[p]];
        i = p;
      }
    },
    pop() {
      const top = a[0];
      const last = a.pop();
      if (a.length) {
        a[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const rr = l + 1;
          let m = i;
          if (l < a.length && a[l] < a[m]) m = l;
          if (rr < a.length && a[rr] < a[m]) m = rr;
          if (m === i) break;
          [a[m], a[i]] = [a[i], a[m]];
          i = m;
        }
      }
      return top;
    },
  };
}

function dsu(n) {
  const p = Array.from({ length: n + 1 }, (_, i) => i);
  const find = (x) => {
    while (p[x] !== x) {
      p[x] = p[p[x]];
      x = p[x];
    }
    return x;
  };
  return {
    find,
    union(a, b) {
      a = find(a);
      b = find(b);
      if (a === b) return false;
      p[a] = b;
      return true;
    },
  };
}

/** Random tree on n nodes as "u v [w]" lines */
function randomTreeEdges(r, n, weighted) {
  const out = [];
  for (let v = 2; v <= n; v++) out.push(`${int(r, 1, v - 1)} ${v}${weighted ? ` ${int(r, 1, 1e6)}` : ''}`);
  return out;
}

export const BATCH3_PROBLEMS = [
  // =========================================================================  EASY (11)
  {
    slug: 'even-odd-count',
    title: 'Evens and Odds',
    difficulty: 'easy',
    tags: ['warmup', 'arrays'],
    description: 'Given **n** integers, print how many are even and how many are odd.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'Two integers: the number of evens, then the number of odds.',
    constraints: '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9',
    samples: [{ input: '5\n1 2 3 4 6\n', output: '3 2\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const even = a.filter((x) => x % 2 === 0).length;
      return `${even} ${a.length - even}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    edge: ['1\n0\n', '3\n-1 -2 -3\n'],
    starterCode: starters('count values with a % 2 == 0 (careful with negatives in some languages)'),
  },
  {
    slug: 'reverse-number',
    title: 'Reverse the Digits',
    difficulty: 'easy',
    tags: ['math', 'strings'],
    description: 'Reverse the digits of an integer **n**, keeping its sign and dropping leading zeros. For example 1200 → 21 and −345 → −543.',
    inputFormat: 'One integer n.',
    outputFormat: 'The reversed integer.',
    constraints: '|n| ≤ 10^18 (use 64-bit integers or strings!)',
    samples: [
      { input: '1200\n', output: '21\n' },
      { input: '-345\n', output: '-543\n' },
    ],
    solve: (inp) => {
      const s = inp.trim();
      const neg = s.startsWith('-');
      const rev = s.replace('-', '').split('').reverse().join('').replace(/^0+/, '') || '0';
      return `${neg && rev !== '0' ? '-' : ''}${rev}\n`;
    },
    gen: (r) => `${r() < 0.3 ? '-' : ''}${int(r, 1, 9)}${Array.from({ length: int(r, 0, 17) }, () => int(r, 0, 9)).join('')}\n`,
    edge: ['0\n', '-10\n', '1000000000000000000\n', '-987654321012345678\n'],
    starterCode: starters('work with the digits as a string, then strip leading zeros'),
  },
  {
    slug: 'min-and-max',
    title: 'Min and Max',
    difficulty: 'easy',
    tags: ['warmup', 'arrays'],
    description: 'Print the smallest and the largest of **n** integers.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'min max',
    constraints: '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9',
    samples: [{ input: '4\n3 -7 12 0\n', output: '-7 12\n' }],
    solve: (inp) => {
      const t = nums(inp);
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 1; i <= t[0]; i++) {
        lo = Math.min(lo, t[i]);
        hi = Math.max(hi, t[i]);
      }
      return `${lo} ${hi}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    edge: ['1\n5\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i % 2 ? i : -i)).join(' ')}\n`],
    starterCode: starters('one pass, tracking the smallest and largest'),
  },
  {
    slug: 'leap-years',
    title: 'Leap Years',
    difficulty: 'easy',
    tags: ['math', 'warmup'],
    description:
      'A year is a **leap year** if it is divisible by 4, except years divisible by 100, which are leap years only if they are also divisible by 400. Answer `YES` or `NO` for each year.',
    inputFormat: 'First line: q. Then q lines with one year each.',
    outputFormat: 'q lines: YES or NO.',
    constraints: '1 ≤ q ≤ 10^5, 1 ≤ year ≤ 10^9',
    samples: [{ input: '4\n2024\n1900\n2000\n2023\n', output: 'YES\nNO\nYES\nNO\n' }],
    solve: (inp) => {
      const t = nums(inp);
      return `${t.slice(1, t[0] + 1).map((y) => ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 'YES' : 'NO')).join('\n')}\n`;
    },
    gen: (r) => {
      const q = int(r, 1, 2000);
      return `${q}\n${Array.from({ length: q }, () => (r() < 0.3 ? int(r, 1, 1e7) * 100 : int(r, 1, 1e9))).join('\n')}\n`;
    },
    edge: ['1\n1\n', '3\n400\n100\n4\n'],
    starterCode: starters('divisible by 4 and not by 100, or divisible by 400'),
  },
  {
    slug: 'digit-sum',
    title: 'Digit Sum',
    difficulty: 'easy',
    tags: ['strings', 'math'],
    description: 'Given a (possibly enormous) non-negative integer, print the sum of its digits.',
    inputFormat: 'One line with the number (no leading zeros unless it is 0).',
    outputFormat: 'The sum of its digits.',
    constraints: 'The number has 1 to 10^5 digits.',
    samples: [{ input: '98765\n', output: '35\n' }],
    solve: (inp) => `${[...inp.trim()].reduce((n, d) => n + Number(d), 0)}\n`,
    gen: (r) => `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 3000) }, () => int(r, 0, 9)).join('')}\n`,
    edge: ['0\n', `${'9'.repeat(100000)}\n`],
    starterCode: starters('read it as a string; it is far too big for any integer type'),
  },
  {
    slug: 'string-compression',
    title: 'String Compression',
    difficulty: 'easy',
    tags: ['strings', 'two-pointers'],
    description: 'Compress a string by replacing every run of the same letter with the letter followed by the run length. For example `aaabcc` becomes `a3b1c2`.',
    inputFormat: 'One line: a string of lowercase letters.',
    outputFormat: 'The compressed string.',
    constraints: '1 ≤ |s| ≤ 10^5',
    samples: [{ input: 'aaabcc\n', output: 'a3b1c2\n' }],
    solve: (inp) => {
      const s = inp.trim();
      let out = '';
      for (let i = 0; i < s.length; ) {
        let j = i;
        while (j < s.length && s[j] === s[i]) j++;
        out += `${s[i]}${j - i}`;
        i = j;
      }
      return `${out}\n`;
    },
    gen: (r) => {
      let s = '';
      const runs = int(r, 1, 300);
      for (let i = 0; i < runs; i++) s += word(r, 1, 'abc').repeat(int(r, 1, 12));
      return `${s}\n`;
    },
    edge: ['z\n', `${'a'.repeat(100000)}\n`, 'abcdefg\n'],
    starterCode: starters('walk through runs of equal letters'),
  },
  {
    slug: 'factorial-mod',
    title: 'Factorial Modulo',
    difficulty: 'easy',
    tags: ['math', 'modular-arithmetic'],
    description: 'Print **n!** (n factorial) modulo **1 000 000 007**. Remember that 0! = 1.',
    inputFormat: 'One integer n.',
    outputFormat: 'n! mod 10^9 + 7',
    constraints: '0 ≤ n ≤ 10^6',
    samples: [
      { input: '5\n', output: '120\n' },
      { input: '20\n', output: '146326063\n' },
    ],
    solve: (inp) => {
      const n = nums(inp)[0];
      let f = 1;
      for (let i = 2; i <= n; i++) f = (f * i) % M; // f < 1e9+7 and i ≤ 1e6, so f*i < 2^53
      return `${f}\n`;
    },
    gen: (r) => `${int(r, 0, 200000)}\n`,
    edge: ['0\n', '1\n', '1000000\n', '1000006\n'.replace('1000006', '999999')],
    starterCode: starters('multiply step by step and take the remainder each time'),
  },
  {
    slug: 'sum-of-multiples',
    title: 'Multiples of 3 or 5',
    difficulty: 'easy',
    tags: ['math'],
    description: 'Find the sum of all natural numbers **below n** that are multiples of 3 or 5. A loop up to 10^9 is too slow, so think of a formula!',
    inputFormat: 'One integer n.',
    outputFormat: 'The sum (it can exceed 2^53, so use 64-bit integers).',
    constraints: '1 ≤ n ≤ 10^9',
    samples: [{ input: '10\n', output: '23\n', explanation: '3 + 5 + 6 + 9 = 23.' }],
    solve: (inp) => {
      const n = BigInt(inp.trim());
      const f = (d) => {
        const m = (n - 1n) / d;
        return (d * m * (m + 1n)) / 2n;
      };
      return `${f(3n) + f(5n) - f(15n)}\n`;
    },
    gen: (r) => `${int(r, 1, 1e9)}\n`,
    edge: ['1\n', '3\n', '4\n', '1000000000\n'],
    starterCode: starters('sum of multiples of d below n = d·m·(m+1)/2 with m = (n-1)/d; inclusion-exclusion with 15'),
  },
  {
    slug: 'caesar-cipher',
    title: 'Caesar Cipher',
    difficulty: 'easy',
    tags: ['strings'],
    description:
      'Shift every letter of the text **k** places forward in the alphabet, wrapping around from z to a. Keep the case. Characters that are not letters stay unchanged.',
    inputFormat: 'First line: k. Second line: the text (it may contain spaces and punctuation).',
    outputFormat: 'The encrypted text.',
    constraints: '0 ≤ k ≤ 10^9, 1 ≤ length ≤ 10^5',
    samples: [{ input: '3\nHello, World!\n', output: 'Khoor, Zruog!\n' }],
    solve: (inp) => {
      const L = lines(inp);
      const k = Number(L[0].trim()) % 26;
      return `${L[1].replace(/[a-z]/gi, (c) => {
        const base = c <= 'Z' ? 65 : 97;
        return String.fromCharCode(((c.charCodeAt(0) - base + k) % 26) + base);
      })}\n`;
    },
    gen: (r) => `${int(r, 0, 1e9)}\n${word(r, int(r, 1, 2000), 'abcxyzABCXYZ .,!?-').replace(/^ +/, 'q')}\n`,
    edge: ['0\nunchanged\n', '26\nWrap Zz\n', '1000000000\nThe quick brown fox.\n'],
    starterCode: starters('reduce k mod 26 and shift a..z and A..Z separately'),
  },
  {
    slug: 'matrix-transpose',
    title: 'Transpose a Matrix',
    difficulty: 'easy',
    tags: ['matrix'],
    description: 'Print the **transpose** of an r × c matrix: row i of the output is column i of the input.',
    inputFormat: 'First line: r c. Then r lines with c integers.',
    outputFormat: 'c lines with r integers each.',
    constraints: '1 ≤ r, c ≤ 300, |a_ij| ≤ 10^9',
    samples: [{ input: '2 3\n1 2 3\n4 5 6\n', output: '1 4\n2 5\n3 6\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const out = [];
      for (let j = 0; j < C; j++) {
        const row = [];
        for (let i = 0; i < R; i++) row.push(t[2 + i * C + j]);
        out.push(row.join(' '));
      }
      return `${out.join('\n')}\n`;
    },
    gen: (r) => {
      const R = int(r, 1, 30);
      const C = int(r, 1, 30);
      return `${R} ${C}\n${matrixText(Array.from({ length: R }, () => arr(r, C, -1e9, 1e9)))}\n`;
    },
    edge: ['1 1\n7\n', `1 300\n${Array.from({ length: 300 }, (_, i) => i).join(' ')}\n`, `300 300\n${matrixText(Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => i * 300 + j)))}\n`],
    starterCode: starters('output[j][i] = input[i][j]'),
  },
  {
    slug: 'single-number',
    title: 'The Lonely Number',
    difficulty: 'easy',
    tags: ['bit-manipulation', 'hashing'],
    description: 'Every value in the list appears **exactly twice**, except one value that appears once. Find it. (Bonus: O(1) extra memory using XOR.)',
    inputFormat: 'First line: n (odd). Second line: n integers.',
    outputFormat: 'The value that appears once.',
    constraints: '1 ≤ n < 2·10^5, 0 ≤ a_i ≤ 10^9',
    samples: [{ input: '5\n4 1 2 1 2\n', output: '4\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const count = new Map();
      for (let i = 1; i <= t[0]; i++) count.set(t[i], (count.get(t[i]) ?? 0) + 1);
      for (const [v, c] of count) if (c === 1) return `${v}\n`;
      return '\n';
    },
    gen: (r) => {
      const pairs = int(r, 0, 1500);
      const used = new Set();
      const vals = [];
      while (used.size < pairs + 1) used.add(int(r, 0, 1e9));
      const [lonely, ...rest] = [...used];
      for (const v of rest) vals.push(v, v);
      vals.push(lonely);
      for (let i = vals.length - 1; i > 0; i--) {
        const j = int(r, 0, i);
        [vals[i], vals[j]] = [vals[j], vals[i]];
      }
      return `${vals.length}\n${vals.join(' ')}\n`;
    },
    edge: ['1\n0\n', '3\n1000000000 7 1000000000\n'],
    starterCode: starters('XOR of all values cancels the pairs'),
  },

  // =========================================================================  MEDIUM (14)
  {
    slug: 'majority-element',
    title: 'Majority Element',
    difficulty: 'medium',
    tags: ['arrays', 'voting'],
    description: 'Find the value that appears **more than n/2 times**, or print `NONE` if there is no such value. (Boyer-Moore voting does it in O(1) memory.)',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'The majority value, or NONE.',
    constraints: '1 ≤ n ≤ 2·10^5, |a_i| ≤ 10^9',
    samples: [
      { input: '7\n2 2 1 1 1 2 2\n', output: '2\n' },
      { input: '4\n1 2 1 2\n', output: 'NONE\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const n = t[0];
      const c = new Map();
      for (let i = 1; i <= n; i++) {
        c.set(t[i], (c.get(t[i]) ?? 0) + 1);
        if (c.get(t[i]) * 2 > n) return `${t[i]}\n`;
      }
      return 'NONE\n';
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      if (r() < 0.6) {
        const maj = int(r, -1e9, 1e9);
        const k = Math.floor(n / 2) + 1 + int(r, 0, Math.floor(n / 4));
        const a = [...Array(Math.min(k, n)).fill(maj), ...arr(r, Math.max(0, n - k), -5, 5)];
        for (let i = a.length - 1; i > 0; i--) {
          const j = int(r, 0, i);
          [a[i], a[j]] = [a[j], a[i]];
        }
        return `${a.length}\n${a.join(' ')}\n`;
      }
      return `${n}\n${arr(r, n, -3, 3).join(' ')}\n`;
    },
    edge: ['1\n-5\n', '2\n1 2\n', `200000\n${Array.from({ length: 200000 }, (_, i) => (i < 100001 ? 9 : i)).join(' ')}\n`],
    starterCode: starters('Boyer-Moore: keep a candidate and a counter, then verify the candidate'),
  },
  {
    slug: 'longest-common-prefix',
    title: 'Longest Common Prefix',
    difficulty: 'medium',
    tags: ['strings'],
    description: 'Find the longest string that is a **prefix of every word**. Print `-` if the words have no common prefix.',
    inputFormat: 'First line: n. Then n words (lowercase), separated by whitespace.',
    outputFormat: 'The longest common prefix, or -',
    constraints: '1 ≤ n ≤ 10^5, total length ≤ 10^6',
    samples: [
      { input: '3\nflower flow flight\n', output: 'fl\n' },
      { input: '3\ndog racecar car\n', output: '-\n' },
    ],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/);
      const w = t.slice(1, Number(t[0]) + 1);
      let p = w[0];
      for (const x of w) while (!x.startsWith(p)) p = p.slice(0, -1);
      return `${p || '-'}\n`;
    },
    gen: (r) => {
      const prefix = word(r, int(r, 0, 8), 'ab');
      const n = int(r, 1, 500);
      return `${n}\n${Array.from({ length: n }, () => prefix + word(r, int(r, prefix ? 0 : 1, 6), 'abc')).join(' ')}\n`;
    },
    edge: ['1\nalone\n', '2\nab abc\n', `100000\n${Array(100000).fill('prefix').join(' ')}\n`],
    starterCode: starters('shrink a candidate prefix until every word starts with it'),
  },
  {
    slug: 'merge-intervals',
    title: 'Merge Intervals',
    difficulty: 'medium',
    tags: ['sorting', 'greedy'],
    description:
      'Merge all overlapping intervals. Two intervals overlap if they share at least one point, so [1, 3] and [3, 5] merge into [1, 5]. Print the merged intervals sorted by start.',
    inputFormat: 'First line: n. Then n lines: l r (l ≤ r).',
    outputFormat: 'First line: k, the number of merged intervals. Then k lines: l r.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ l ≤ r ≤ 10^9',
    samples: [{ input: '4\n1 3\n8 10\n2 6\n15 18\n', output: '3\n1 6\n8 10\n15 18\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const iv = [];
      for (let i = 0; i < t[0]; i++) iv.push([t[1 + 2 * i], t[2 + 2 * i]]);
      iv.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const out = [];
      for (const [l, rr] of iv) {
        if (out.length && l <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], rr);
        else out.push([l, rr]);
      }
      return `${out.length}\n${out.map((x) => x.join(' ')).join('\n')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${Array.from({ length: n }, () => {
        const l = int(r, 0, 5000);
        return `${l} ${l + int(r, 0, 40)}`;
      }).join('\n')}\n`;
    },
    edge: ['1\n5 5\n', '2\n1 3\n3 5\n', '2\n1 2\n3 4\n', `3\n0 1000000000\n5 6\n7 8\n`],
    starterCode: starters('sort by start, then extend or start a new interval'),
  },
  {
    slug: 'next-greater-element',
    title: 'Next Greater Element',
    difficulty: 'medium',
    tags: ['stack', 'monotonic-stack'],
    description: 'For every element, print the **first element to its right that is strictly greater**, or -1 if there is none. O(n²) is too slow.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'n integers on one line.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9',
    samples: [{ input: '5\n2 1 2 4 3\n', output: '4 2 4 -1 -1\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const res = Array(a.length).fill(-1);
      const st = [];
      for (let i = 0; i < a.length; i++) {
        while (st.length && a[st.at(-1)] < a[i]) res[st.pop()] = a[i];
        st.push(i);
      }
      return `${res.join(' ')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 10 : 1e9).join(' ')}\n`;
    },
    // outputs stay well under the judge's 1 MB output cap
    edge: ['1\n5\n', `100000\n${Array.from({ length: 100000 }, (_, i) => 100000 - i).join(' ')}\n`, `100000\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n`],
    starterCode: starters('monotonic stack of indices still waiting for a greater value'),
  },
  {
    slug: 'sliding-window-max',
    title: 'Sliding Window Maximum',
    difficulty: 'medium',
    tags: ['deque', 'sliding-window'],
    description: 'Print the maximum of every window of **k** consecutive elements, from left to right.',
    inputFormat: 'First line: n k. Second line: n integers.',
    outputFormat: 'n − k + 1 integers on one line.',
    constraints: '1 ≤ k ≤ n ≤ 10^5, |a_i| ≤ 10^9',
    samples: [{ input: '8 3\n1 3 -1 -3 5 3 6 7\n', output: '3 3 5 5 6 7\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const a = t.slice(2, 2 + n);
      const dq = [];
      let head = 0;
      const out = [];
      for (let i = 0; i < n; i++) {
        while (dq.length > head && a[dq.at(-1)] <= a[i]) dq.pop();
        dq.push(i);
        if (dq[head] <= i - k) head++;
        if (i >= k - 1) out.push(a[dq[head]]);
      }
      return `${out.join(' ')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n} ${int(r, 1, n)}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    edge: ['1 1\n-4\n', '5 5\n1 2 3 4 5\n', `100000 1000\n${Array.from({ length: 100000 }, (_, i) => (i * 7919) % 100003).join(' ')}\n`],
    starterCode: starters('deque of indices with decreasing values'),
  },
  {
    slug: 'kth-largest',
    title: 'K-th Largest',
    difficulty: 'medium',
    tags: ['sorting', 'heap'],
    description: 'Print the **k-th largest** value (duplicates count separately, so in [5, 5, 3] the 2nd largest is 5).',
    inputFormat: 'First line: n k. Second line: n integers.',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ k ≤ n ≤ 2·10^5, |a_i| ≤ 10^9',
    samples: [{ input: '6 2\n3 2 1 5 6 4\n', output: '5\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      return `${t.slice(2, 2 + n).sort((a, b) => b - a)[k - 1]}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n} ${int(r, 1, n)}\n${arr(r, n, -50, r() < 0.5 ? 50 : 1e9).join(' ')}\n`;
    },
    edge: ['1 1\n7\n', '3 2\n5 5 3\n', `200000 100000\n${Array.from({ length: 200000 }, (_, i) => (i * 104729) % 200003).join(' ')}\n`],
    starterCode: starters('sort descending, or keep a min-heap of size k'),
  },
  {
    slug: 'grid-shortest-path',
    title: 'Escape the Maze',
    difficulty: 'medium',
    tags: ['bfs', 'grid', 'graphs'],
    description:
      'Find the minimum number of moves from `S` to `E` in a grid, moving up, down, left or right through free cells (`.`). Walls are `#`. Print -1 if `E` cannot be reached.',
    inputFormat: 'First line: r c. Then r lines of c characters, with exactly one S and one E.',
    outputFormat: 'The minimum number of moves, or -1.',
    constraints: '1 ≤ r, c ≤ 500',
    samples: [
      { input: '3 4\nS..#\n.#..\n...E\n', output: '5\n' },
      { input: '2 2\nS#\n#E\n', output: '-1\n' },
    ],
    solve: (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      const g = L.slice(1, R + 1);
      let s = -1;
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (g[i][j] === 'S') s = i * C + j;
      const dist = new Int32Array(R * C).fill(-1);
      const q = new Int32Array(R * C);
      let h = 0;
      let tl = 0;
      q[tl++] = s;
      dist[s] = 0;
      while (h < tl) {
        const cur = q[h++];
        const x = Math.floor(cur / C);
        const y = cur % C;
        if (g[x][y] === 'E') return `${dist[cur]}\n`;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= R || ny >= C || g[nx][ny] === '#' || dist[nx * C + ny] !== -1) continue;
          dist[nx * C + ny] = dist[cur] + 1;
          q[tl++] = nx * C + ny;
        }
      }
      return '-1\n';
    },
    gen: (r) => {
      const R = int(r, 2, 40);
      const C = int(r, 2, 40);
      const g = Array.from({ length: R }, () => Array.from({ length: C }, () => (r() < 0.25 ? '#' : '.')));
      g[int(r, 0, R - 1)][int(r, 0, C - 1)] = 'S';
      let ex;
      let ey;
      do {
        ex = int(r, 0, R - 1);
        ey = int(r, 0, C - 1);
      } while (g[ex][ey] === 'S');
      g[ex][ey] = 'E';
      return `${R} ${C}\n${g.map((row) => row.join('')).join('\n')}\n`;
    },
    edge: [
      '1 2\nSE\n',
      `500 500\n${Array.from({ length: 500 }, (_, i) => Array.from({ length: 500 }, (_, j) => (i === 0 && j === 0 ? 'S' : i === 499 && j === 499 ? 'E' : '.')).join('')).join('\n')}\n`,
      // serpentine corridor: a long path
      `99 99\n${Array.from({ length: 99 }, (_, i) =>
        Array.from({ length: 99 }, (_, j) => {
          if (i === 0 && j === 0) return 'S';
          if (i === 98 && j === 98) return 'E';
          if (i % 2 === 0) return '.';
          return (i % 4 === 1 ? j === 98 : j === 0) ? '.' : '#';
        }).join(''),
      ).join('\n')}\n`,
    ],
    starterCode: starters('breadth-first search from S; the first time you reach E is the shortest'),
  },
  {
    slug: 'connected-components',
    title: 'Connected Components',
    difficulty: 'medium',
    tags: ['union-find', 'graphs'],
    description: 'A network has **n** computers and **m** cables (each connects two computers). How many separate groups of connected computers are there?',
    inputFormat: 'First line: n m. Then m lines: u v.',
    outputFormat: 'The number of connected components.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5',
    samples: [{ input: '5 3\n1 2\n2 3\n4 5\n', output: '2\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const d = dsu(n);
      let comps = n;
      for (let i = 0; i < m; i++) if (d.union(t[2 + 2 * i], t[3 + 2 * i])) comps--;
      return `${comps}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      const m = int(r, 0, n);
      return `${n} ${m}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)}`).join('\n')}${m ? '\n' : ''}`;
    },
    edge: ['1 0\n', '3 0\n', `100000 99999\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2}`).join('\n')}\n`],
    starterCode: starters('union-find (disjoint set union) with path compression'),
  },
  {
    slug: 'lcs-length',
    title: 'Longest Common Subsequence',
    difficulty: 'medium',
    tags: ['dp', 'strings'],
    description: 'Find the length of the longest sequence of characters that appears **in order** (not necessarily contiguously) in both strings.',
    inputFormat: 'Two lines: strings a and b (lowercase).',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ |a|, |b| ≤ 1000',
    samples: [{ input: 'abcde\nace\n', output: '3\n', explanation: '"ace".' }],
    solve: (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      let prev = new Int32Array(b.length + 1);
      for (let i = 1; i <= a.length; i++) {
        const cur = new Int32Array(b.length + 1);
        for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
        prev = cur;
      }
      return `${prev[b.length]}\n`;
    },
    gen: (r) => `${word(r, int(r, 1, 300), 'abcd')}\n${word(r, int(r, 1, 300), 'abcd')}\n`,
    edge: ['a\nb\n', 'same\nsame\n', `${'ab'.repeat(500)}\n${'ba'.repeat(500)}\n`],
    starterCode: starters('dp[i][j] = dp[i-1][j-1]+1 if a[i]==b[j] else max(dp[i-1][j], dp[i][j-1])'),
  },
  {
    slug: 'knapsack-01',
    title: '0/1 Knapsack',
    difficulty: 'medium',
    tags: ['dp'],
    description: 'You have **n** items, each with a weight and a value, and a bag that holds weight **W**. Each item can be taken at most once. What is the largest total value that fits?',
    inputFormat: 'First line: n W. Then n lines: weight value.',
    outputFormat: 'The maximum total value.',
    constraints: '1 ≤ n ≤ 100, 1 ≤ W ≤ 10^4, 1 ≤ weight ≤ 10^4, 0 ≤ value ≤ 10^6',
    samples: [{ input: '3 50\n10 60\n20 100\n30 120\n', output: '220\n', explanation: 'Take the items of weight 20 and 30.' }],
    solve: (inp) => {
      const t = nums(inp);
      const [n, W] = t;
      const best = new Float64Array(W + 1);
      for (let i = 0; i < n; i++) {
        const w = t[2 + 2 * i];
        const v = t[3 + 2 * i];
        for (let c = W; c >= w; c--) best[c] = Math.max(best[c], best[c - w] + v);
      }
      return `${best[W]}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 40);
      return `${n} ${int(r, 1, 1000)}\n${Array.from({ length: n }, () => `${int(r, 1, 300)} ${int(r, 0, 1e6)}`).join('\n')}\n`;
    },
    edge: ['1 5\n10 100\n', '1 10\n10 100\n', `100 10000\n${Array.from({ length: 100 }, (_, i) => `${(i * 37) % 900 + 100} ${(i * 7919) % 1000000}`).join('\n')}\n`],
    starterCode: starters('best[c] = max(best[c], best[c-w] + v), looping capacity DOWNWARDS'),
  },
  {
    slug: 'climbing-stairs',
    title: 'Climbing Stairs',
    difficulty: 'medium',
    tags: ['dp', 'math'],
    description: 'You climb a staircase of **n** steps, taking 1 or 2 steps at a time. In how many different ways can you reach the top? Print the answer **modulo 1 000 000 007**.',
    inputFormat: 'One integer n.',
    outputFormat: 'The number of ways modulo 10^9 + 7.',
    constraints: '1 ≤ n ≤ 10^6',
    samples: [
      { input: '3\n', output: '3\n', explanation: '1+1+1, 1+2, 2+1.' },
      { input: '5\n', output: '8\n' },
    ],
    solve: (inp) => {
      const n = nums(inp)[0];
      let a = 1;
      let b = 1;
      for (let i = 2; i <= n; i++) [a, b] = [b, (a + b) % M];
      return `${b}\n`;
    },
    gen: (r) => `${int(r, 1, 200000)}\n`,
    edge: ['1\n', '2\n', '1000000\n'],
    starterCode: starters('ways(n) = ways(n-1) + ways(n-2)'),
  },
  {
    slug: 'spiral-matrix',
    title: 'Spiral Order',
    difficulty: 'medium',
    tags: ['matrix', 'simulation'],
    description: 'Print the elements of an r × c matrix in **clockwise spiral order**, starting from the top-left corner.',
    inputFormat: 'First line: r c. Then r lines with c integers.',
    outputFormat: 'r·c integers on one line.',
    constraints: '1 ≤ r, c ≤ 300',
    samples: [{ input: '3 3\n1 2 3\n4 5 6\n7 8 9\n', output: '1 2 3 6 9 8 7 4 5\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const at = (i, j) => t[2 + i * C + j];
      const out = [];
      let top = 0;
      let bottom = R - 1;
      let left = 0;
      let right = C - 1;
      while (top <= bottom && left <= right) {
        for (let j = left; j <= right; j++) out.push(at(top, j));
        for (let i = top + 1; i <= bottom; i++) out.push(at(i, right));
        if (top < bottom) for (let j = right - 1; j >= left; j--) out.push(at(bottom, j));
        if (left < right) for (let i = bottom - 1; i > top; i--) out.push(at(i, left));
        top++;
        bottom--;
        left++;
        right--;
      }
      return `${out.join(' ')}\n`;
    },
    gen: (r) => {
      const R = int(r, 1, 20);
      const C = int(r, 1, 20);
      return `${R} ${C}\n${matrixText(Array.from({ length: R }, () => arr(r, C, 0, 99)))}\n`;
    },
    edge: ['1 1\n5\n', '1 4\n1 2 3 4\n', '4 1\n1\n2\n3\n4\n', `300 300\n${matrixText(Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => i * 300 + j)))}\n`],
    starterCode: starters('shrink four borders (top, bottom, left, right) as you go'),
  },
  {
    slug: 'subarray-sum-equals-k',
    title: 'Subarrays Summing to K',
    difficulty: 'medium',
    tags: ['prefix-sums', 'hashing'],
    description: 'Count the **contiguous subarrays** whose sum is exactly **k**.',
    inputFormat: 'First line: n k. Second line: n integers.',
    outputFormat: 'The count (it can exceed 32 bits).',
    constraints: '1 ≤ n ≤ 2·10^5, |a_i| ≤ 10^4, |k| ≤ 10^9',
    samples: [
      { input: '3 2\n1 1 1\n', output: '2\n' },
      { input: '5 3\n1 2 3 -3 3\n', output: '5\n', explanation: '[1,2], [3], [1,2,3,-3], [3,-3,3] and the last [3].' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const seen = new Map([[0, 1]]);
      let sum = 0;
      let count = 0;
      for (let i = 2; i < 2 + n; i++) {
        sum += t[i];
        count += seen.get(sum - k) ?? 0;
        seen.set(sum, (seen.get(sum) ?? 0) + 1);
      }
      return `${count}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n} ${int(r, -10, 10)}\n${arr(r, n, -3, 3).join(' ')}\n`;
    },
    edge: ['1 0\n0\n', `200000 0\n${Array(200000).fill(0).join(' ')}\n`],
    starterCode: starters('count earlier prefix sums equal to (current prefix − k)'),
  },
  {
    slug: 'prefix-count',
    title: 'Autocomplete Counter',
    difficulty: 'medium',
    tags: ['trie', 'strings', 'hashing'],
    description: 'Given a dictionary of **n** words and **q** query prefixes, print how many dictionary words start with each prefix.',
    inputFormat: 'First line: n. Then n words. Then q. Then q prefixes. Everything is separated by whitespace (lowercase).',
    outputFormat: 'q lines with the counts.',
    constraints: '1 ≤ n, q ≤ 10^5, total length of words ≤ 10^6',
    samples: [{ input: '4\napple app apply bat\n3\napp a bat\n', output: '3\n3\n1\n' }],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/);
      const n = Number(t[0]);
      const cnt = new Map();
      for (const w of t.slice(1, 1 + n)) for (let i = 1; i <= w.length; i++) cnt.set(w.slice(0, i), (cnt.get(w.slice(0, i)) ?? 0) + 1);
      const q = Number(t[1 + n]);
      return `${t.slice(2 + n, 2 + n + q).map((p) => cnt.get(p) ?? 0).join('\n')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 1000);
      const q = int(r, 1, 1000);
      return `${n}\n${Array.from({ length: n }, () => word(r, int(r, 1, 7), 'abc')).join(' ')}\n${q}\n${Array.from({ length: q }, () => word(r, int(r, 1, 4), 'abcd')).join(' ')}\n`;
    },
    edge: ['1\na\n1\nb\n', '2\nab ab\n2\na ab\n'],
    starterCode: starters('a trie that stores how many words pass through each node'),
  },

  // =========================================================================  HARD (10)
  {
    slug: 'count-inversions',
    title: 'Count Inversions',
    difficulty: 'hard',
    tags: ['divide-and-conquer', 'sorting', 'fenwick-tree'],
    description: 'An **inversion** is a pair of positions i < j with a_i > a_j. Count the inversions. O(n²) is too slow for n = 2·10^5.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'The number of inversions (it can exceed 32 bits).',
    constraints: '1 ≤ n ≤ 2·10^5, |a_i| ≤ 10^9',
    samples: [{ input: '5\n2 4 1 3 5\n', output: '3\n', explanation: '(2,1), (4,1), (4,3).' }],
    solve: (inp) => {
      const t = nums(inp);
      let a = t.slice(1, t[0] + 1);
      let count = 0;
      let tmp = new Array(a.length);
      for (let width = 1; width < a.length; width *= 2) {
        for (let lo = 0; lo < a.length; lo += 2 * width) {
          const mid = Math.min(lo + width, a.length);
          const hi = Math.min(lo + 2 * width, a.length);
          let i = lo;
          let j = mid;
          let k = lo;
          while (i < mid && j < hi) {
            if (a[i] <= a[j]) tmp[k++] = a[i++];
            else {
              count += mid - i;
              tmp[k++] = a[j++];
            }
          }
          while (i < mid) tmp[k++] = a[i++];
          while (j < hi) tmp[k++] = a[j++];
        }
        [a, tmp] = [tmp, a];
      }
      return `${count}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -1e9, r() < 0.5 ? 1e9 : -1e9 + 5).join(' ')}\n`;
    },
    edge: ['1\n5\n', `200000\n${Array.from({ length: 200000 }, (_, i) => 200000 - i).join(' ')}\n`, `200000\n${Array(200000).fill(3).join(' ')}\n`],
    starterCode: starters('merge sort: when the right element is smaller, it forms inversions with all remaining left elements'),
  },
  {
    slug: 'course-schedule',
    title: 'Course Schedule',
    difficulty: 'hard',
    tags: ['graphs', 'topological-sort', 'heap'],
    description:
      'There are **n** courses and **m** rules "u before v". Print an order to take all courses that respects every rule. If several orders work, print the **lexicographically smallest** one (always take the smallest-numbered available course). If it is impossible because of a cycle, print `CYCLE`.',
    inputFormat: 'First line: n m. Then m lines: u v (course u must come before v).',
    outputFormat: 'n course numbers on one line, or CYCLE.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5',
    samples: [
      { input: '4 3\n1 2\n3 2\n2 4\n', output: '1 3 2 4\n' },
      { input: '2 2\n1 2\n2 1\n', output: 'CYCLE\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const adj = Array.from({ length: n + 1 }, () => []);
      const indeg = new Int32Array(n + 1);
      for (let i = 0; i < m; i++) {
        adj[t[2 + 2 * i]].push(t[3 + 2 * i]);
        indeg[t[3 + 2 * i]]++;
      }
      const h = minHeap();
      for (let v = 1; v <= n; v++) if (!indeg[v]) h.push(v);
      const order = [];
      while (h.size) {
        const u = h.pop();
        order.push(u);
        for (const v of adj[u]) if (--indeg[v] === 0) h.push(v);
      }
      return `${order.length < n ? 'CYCLE' : order.join(' ')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 500);
      const m = int(r, 0, 2 * n);
      const perm = Array.from({ length: n }, (_, i) => i + 1);
      for (let i = n - 1; i > 0; i--) {
        const j = int(r, 0, i);
        [perm[i], perm[j]] = [perm[j], perm[i]];
      }
      const cyclic = r() < 0.25 && n > 1;
      const edges = Array.from({ length: m }, () => {
        const a = int(r, 0, n - 1);
        const b = int(r, 0, n - 1);
        if (a === b) return null;
        return cyclic && r() < 0.05 ? `${perm[Math.max(a, b)]} ${perm[Math.min(a, b)]}` : `${perm[Math.min(a, b)]} ${perm[Math.max(a, b)]}`;
      }).filter(Boolean);
      return `${n} ${edges.length}\n${edges.join('\n')}${edges.length ? '\n' : ''}`;
    },
    edge: ['1 0\n', '3 0\n', '3 3\n1 2\n2 3\n3 1\n', `100000 99999\n${Array.from({ length: 99999 }, (_, i) => `${100000 - i} ${99999 - i}`).join('\n')}\n`],
    starterCode: starters("Kahn's algorithm with a MIN-heap instead of a queue"),
  },
  {
    slug: 'pattern-occurrences',
    title: 'Pattern Occurrences',
    difficulty: 'hard',
    tags: ['strings', 'kmp'],
    description: 'Count how many times the pattern occurs in the text, **including overlapping** occurrences (`aa` occurs 3 times in `aaaa`). Naive matching is too slow on the largest tests.',
    inputFormat: 'Two lines: the text, then the pattern (lowercase).',
    outputFormat: 'The number of occurrences.',
    constraints: '1 ≤ |pattern| ≤ |text| ≤ 10^6',
    samples: [
      { input: 'abababa\naba\n', output: '3\n' },
      { input: 'aaaa\naa\n', output: '3\n' },
    ],
    solve: (inp) => {
      const [text, pat] = lines(inp).map((x) => x.trim());
      const fail = new Int32Array(pat.length);
      for (let i = 1, k = 0; i < pat.length; i++) {
        while (k && pat[i] !== pat[k]) k = fail[k - 1];
        if (pat[i] === pat[k]) k++;
        fail[i] = k;
      }
      let count = 0;
      for (let i = 0, k = 0; i < text.length; i++) {
        while (k && text[i] !== pat[k]) k = fail[k - 1];
        if (text[i] === pat[k]) k++;
        if (k === pat.length) {
          count++;
          k = fail[k - 1];
        }
      }
      return `${count}\n`;
    },
    gen: (r) => {
      const text = word(r, int(r, 1, 3000), 'ab');
      const start = int(r, 0, text.length - 1);
      return `${text}\n${text.slice(start, start + int(r, 1, 6))}\n`;
    },
    edge: ['a\na\n', `${'a'.repeat(1000000)}\n${'a'.repeat(500000)}\n`, `${'ab'.repeat(500000)}\n${'ab'.repeat(1000)}b\n`],
    starterCode: starters('KMP: precompute the failure function of the pattern'),
  },
  {
    slug: 'minimum-spanning-tree',
    title: 'Cheapest Network',
    difficulty: 'hard',
    tags: ['graphs', 'mst', 'union-find'],
    description:
      'Connect all **n** cities with roads at minimum total cost. You are given **m** possible roads with costs. Print the minimum total cost, or -1 if the cities cannot all be connected.',
    inputFormat: 'First line: n m. Then m lines: u v w.',
    outputFormat: 'The minimum total cost, or -1.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5, 1 ≤ w ≤ 10^6',
    samples: [
      { input: '4 5\n1 2 1\n2 3 2\n3 4 3\n1 4 10\n1 3 5\n', output: '6\n' },
      { input: '3 1\n1 2 4\n', output: '-1\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const edges = [];
      for (let i = 0; i < m; i++) edges.push([t[4 + 3 * i], t[2 + 3 * i], t[3 + 3 * i]]);
      edges.sort((a, b) => a[0] - b[0]);
      const d = dsu(n);
      let cost = 0;
      let used = 0;
      for (const [w, u, v] of edges) {
        if (d.union(u, v)) {
          cost += w;
          used++;
        }
      }
      return `${used === n - 1 ? cost : -1}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 500);
      const edges = r() < 0.8 ? randomTreeEdges(r, n, true) : [];
      for (let i = int(r, 0, 2 * n); i > 0; i--) edges.push(`${int(r, 1, n)} ${int(r, 1, n)} ${int(r, 1, 1e6)}`);
      return `${n} ${edges.length}\n${edges.join('\n')}${edges.length ? '\n' : ''}`;
    },
    edge: ['1 0\n', '2 0\n', '2 2\n1 2 5\n1 2 3\n'],
    starterCode: starters("Kruskal: sort edges by cost and add each one that joins two different components"),
  },
  {
    slug: 'range-sum-updates',
    title: 'Range Sums with Updates',
    difficulty: 'hard',
    tags: ['fenwick-tree', 'segment-tree'],
    description:
      'Process **q** operations on an array: `U i v` sets a_i = v, and `Q l r` asks for a_l + … + a_r (1-based, inclusive). Recomputing each sum is too slow.',
    inputFormat: 'First line: n q. Second line: n integers. Then q lines with operations.',
    outputFormat: 'One line per Q operation.',
    constraints: '1 ≤ n, q ≤ 10^5, |values| ≤ 10^9',
    samples: [{ input: '5 4\n1 2 3 4 5\nQ 1 5\nU 3 10\nQ 2 4\nQ 3 3\n', output: '15\n16\n10\n' }],
    solve: (inp) => {
      const L = lines(inp);
      const [n, q] = L[0].trim().split(/\s+/).map(Number);
      const a = L[1].trim().split(/\s+/).map(Number);
      const out = [];
      // sqrt decomposition is plenty for the reference (seeded sizes are modest); outputs are exact
      const B = 256;
      const blocks = new Float64Array(Math.ceil(n / B));
      a.forEach((v, i) => (blocks[Math.floor(i / B)] += v));
      for (let k = 0; k < q; k++) {
        const [op, x, y] = L[2 + k].trim().split(/\s+/);
        const i = Number(x) - 1;
        if (op === 'U') {
          blocks[Math.floor(i / B)] += Number(y) - a[i];
          a[i] = Number(y);
        } else {
          let l = i;
          const rgt = Number(y) - 1;
          let s = 0;
          while (l <= rgt && l % B) s += a[l++];
          while (l + B - 1 <= rgt) {
            s += blocks[l / B];
            l += B;
          }
          while (l <= rgt) s += a[l++];
          out.push(s);
        }
      }
      return `${out.join('\n')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      const q = int(r, 1, 2000);
      const ops = Array.from({ length: q }, (_, k) => {
        if (k === q - 1 || r() < 0.5) {
          const a = int(r, 1, n);
          const b = int(r, 1, n);
          return `Q ${Math.min(a, b)} ${Math.max(a, b)}`;
        }
        return `U ${int(r, 1, n)} ${int(r, -1e9, 1e9)}`;
      });
      return `${n} ${q}\n${arr(r, n, -1e9, 1e9).join(' ')}\n${ops.join('\n')}\n`;
    },
    edge: [
      '1 2\n5\nU 1 -5\nQ 1 1\n',
      `100000 100000\n${Array(100000).fill(1000000000).join(' ')}\n${Array.from({ length: 100000 }, (_, k) => (k % 2 ? `Q 1 ${100000 - (k % 1000)}` : `U ${(k % 100000) + 1} ${-k}`)).join('\n')}\n`,
    ],
    starterCode: starters('Fenwick tree (binary indexed tree): point add, prefix sum'),
  },
  {
    slug: 'fibonacci-huge',
    title: 'Huge Fibonacci',
    difficulty: 'hard',
    tags: ['math', 'matrix-exponentiation'],
    description: 'Print **F(n) mod 1 000 000 007**, where F(0) = 0, F(1) = 1 and F(n) = F(n−1) + F(n−2). n can be up to 10^18, so a loop is far too slow.',
    inputFormat: 'One integer n.',
    outputFormat: 'F(n) mod 10^9 + 7',
    constraints: '0 ≤ n ≤ 10^18',
    samples: [
      { input: '10\n', output: '55\n' },
      { input: '100\n', output: '687995182\n' },
    ],
    solve: (inp) => {
      const MB = 1_000_000_007n;
      // fast doubling: F(2k) = F(k)(2F(k+1) − F(k)), F(2k+1) = F(k)² + F(k+1)²
      const fib = (n) => {
        if (n === 0n) return [0n, 1n];
        const [a, b] = fib(n >> 1n);
        const c = (a * ((2n * b - a + MB) % MB)) % MB;
        const d = (a * a + b * b) % MB;
        return n & 1n ? [d, (c + d) % MB] : [c, d];
      };
      return `${fib(BigInt(inp.trim()))[0]}\n`;
    },
    gen: (r) => `${BigInt(int(r, 0, 1e9)) * BigInt(int(r, 1, 1e9)) + BigInt(int(r, 0, 1e6))}\n`,
    edge: ['0\n', '1\n', '2\n', '1000000000000000000\n', '1000000006\n'],
    starterCode: starters('matrix power [[1,1],[1,0]]^n, or fast doubling, all mod 1e9+7'),
  },
  {
    slug: 'n-queens',
    title: 'N Queens',
    difficulty: 'hard',
    tags: ['backtracking', 'bit-manipulation'],
    description: 'In how many ways can you place **n** queens on an n × n chessboard so that no two attack each other (same row, column or diagonal)?',
    inputFormat: 'One integer n.',
    outputFormat: 'The number of solutions.',
    constraints: '1 ≤ n ≤ 12',
    samples: [
      { input: '4\n', output: '2\n' },
      { input: '8\n', output: '92\n' },
    ],
    solve: (inp) => `${[0, 1, 0, 0, 2, 10, 4, 40, 92, 352, 724, 2680, 14200][nums(inp)[0]]}\n`,
    gen: (r) => `${int(r, 1, 11)}\n`,
    edge: ['1\n', '2\n', '3\n', '12\n'],
    starterCode: starters('place one queen per row; track used columns and diagonals with bitmasks'),
  },
  {
    slug: 'tree-diameter',
    title: 'Tree Diameter',
    difficulty: 'hard',
    tags: ['trees', 'dfs', 'graphs'],
    description: 'A tree has **n** nodes and **n−1** weighted edges. Find the length of the **longest path** between any two nodes.',
    inputFormat: 'First line: n. Then n−1 lines: u v w.',
    outputFormat: 'The diameter length.',
    constraints: '1 ≤ n ≤ 10^5, 1 ≤ w ≤ 10^6 (the answer can exceed 32 bits)',
    samples: [{ input: '5\n1 2 3\n2 3 4\n2 4 5\n4 5 1\n', output: '10\n', explanation: '3 → 2 → 4 → 5 has length 4 + 5 + 1 = 10.' }],
    solve: (inp) => {
      const t = nums(inp);
      const n = t[0];
      const adj = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < n - 1; i++) {
        const [u, v, w] = [t[1 + 3 * i], t[2 + 3 * i], t[3 + 3 * i]];
        adj[u].push([v, w]);
        adj[v].push([u, w]);
      }
      const far = (src) => {
        const dist = new Float64Array(n + 1).fill(-1);
        dist[src] = 0;
        const st = [src];
        let best = src;
        while (st.length) {
          const u = st.pop();
          if (dist[u] > dist[best]) best = u;
          for (const [v, w] of adj[u]) if (dist[v] < 0) {
            dist[v] = dist[u] + w;
            st.push(v);
          }
        }
        return [best, dist[best]];
      };
      return `${far(far(1)[0])[1]}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 1500);
      return `${n}\n${randomTreeEdges(r, n, true).join('\n')}${n > 1 ? '\n' : ''}`;
    },
    edge: ['1\n', '2\n1 2 7\n', `100000\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2} 1000000`).join('\n')}\n`],
    starterCode: starters('DFS from any node to the farthest node A, then from A to the farthest node: that distance is the diameter (use an explicit stack)'),
  },
  {
    slug: 'largest-rectangle',
    title: 'Largest Rectangle in a Histogram',
    difficulty: 'hard',
    tags: ['stack', 'monotonic-stack'],
    description: 'A histogram has **n** bars of width 1 and the given heights. Find the area of the largest rectangle that fits entirely under the bars.',
    inputFormat: 'First line: n. Second line: n heights.',
    outputFormat: 'The largest area (it can exceed 32 bits).',
    constraints: '1 ≤ n ≤ 2·10^5, 0 ≤ h_i ≤ 10^9',
    samples: [{ input: '6\n2 1 5 6 2 3\n', output: '10\n', explanation: 'Heights 5 and 6 give a 5 × 2 rectangle.' }],
    solve: (inp) => {
      const t = nums(inp);
      const h = [...t.slice(1, t[0] + 1), 0];
      const st = [];
      let best = 0;
      for (let i = 0; i < h.length; i++) {
        while (st.length && h[st.at(-1)] >= h[i]) {
          const height = h[st.pop()];
          const left = st.length ? st.at(-1) + 1 : 0;
          best = Math.max(best, height * (i - left));
        }
        st.push(i);
      }
      return `${best}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 20 : 1e9).join(' ')}\n`;
    },
    edge: ['1\n0\n', '1\n1000000000\n', `200000\n${Array(200000).fill(1000000000).join(' ')}\n`, `200000\n${Array.from({ length: 200000 }, (_, i) => i).join(' ')}\n`],
    starterCode: starters('monotonic stack: when a bar is popped, the current index is its right boundary'),
  },
  {
    slug: 'longest-palindromic-substring',
    title: 'Longest Palindromic Substring',
    difficulty: 'hard',
    tags: ['strings', 'dp'],
    description: 'Find the length of the longest **contiguous** substring that reads the same forwards and backwards.',
    inputFormat: 'One line: a string of lowercase letters.',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ |s| ≤ 1000',
    samples: [
      { input: 'babad\n', output: '3\n', explanation: '"bab" (or "aba").' },
      { input: 'cbbd\n', output: '2\n' },
    ],
    solve: (inp) => {
      const s = inp.trim();
      let best = 1;
      for (let c = 0; c < s.length; c++) {
        for (const [l0, r0] of [[c, c], [c, c + 1]]) {
          let l = l0;
          let rr = r0;
          while (l >= 0 && rr < s.length && s[l] === s[rr]) {
            l--;
            rr++;
          }
          best = Math.max(best, rr - l - 1);
        }
      }
      return `${best}\n`;
    },
    gen: (r) => `${word(r, int(r, 1, 500), 'ab'.slice(0, int(r, 1, 2)) + (r() < 0.5 ? 'c' : ''))}\n`,
    edge: ['a\n', 'ab\n', `${'a'.repeat(1000)}\n`, `${'ab'.repeat(500)}\n`],
    starterCode: starters('expand around each of the 2n−1 centres'),
  },
];
