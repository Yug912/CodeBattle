/**
 * Seed problems. Each has:
 *   samples: shown to users
 *   solve(input) → expected output (reference solution, so hidden tests are always correct)
 *   gen(rand) → random input string (used to make the hidden tests)
 *   edge: hand-written edge-case inputs (added to the hidden tests)
 */

import { MORE_PROBLEMS } from './problems-more.js';
import { BATCH3_PROBLEMS } from './problems-batch3.js';
import { BATCH4_PROBLEMS } from './problems-batch4.js';
import { BATCH5_PROBLEMS } from './problems-batch5.js';
import { BATCH6_PROBLEMS } from './problems-batch6.js';
import { BATCH7_PROBLEMS } from './problems-batch7.js';
import { BATCH8_PROBLEMS } from './problems-batch8.js';

import { int, arr, starters, mulberry32 } from './helpers.js';

export { mulberry32 };

const BASE_PROBLEMS = [
  {
    slug: 'sum-of-two',
    title: 'Sum of Two',
    difficulty: 'easy',
    tags: ['math', 'warmup'],
    description: 'Given two integers **a** and **b**, print their sum.',
    inputFormat: 'A single line with two integers a and b.',
    outputFormat: 'Print a + b.',
    constraints: '-10^9 ≤ a, b ≤ 10^9',
    samples: [
      { input: '2 3\n', output: '5\n' },
      { input: '-7 10\n', output: '3\n' },
    ],
    solve: (inp) => { const [a, b] = inp.trim().split(/\s+/).map(BigInt); return `${a + b}\n`; },
    gen: (r) => `${int(r, -1e9, 1e9)} ${int(r, -1e9, 1e9)}\n`,
    edge: ['1000000000 1000000000\n', '-1000000000 -1000000000\n', '0 0\n'],
    starterCode: starters('read a and b, print a + b'),
  },
  {
    slug: 'reverse-words',
    title: 'Reverse the Words',
    difficulty: 'easy',
    tags: ['strings'],
    description: 'Given a line of words separated by single spaces, print the words in reverse order.',
    inputFormat: 'One line containing 1 to 1000 words of lowercase letters.',
    outputFormat: 'The words in reverse order, separated by single spaces.',
    constraints: 'Total length ≤ 10^4',
    samples: [
      { input: 'hello world\n', output: 'world hello\n' },
      { input: 'code battle is fun\n', output: 'fun is battle code\n' },
    ],
    solve: (inp) => `${inp.trim().split(/\s+/).reverse().join(' ')}\n`,
    gen: (r) => {
      const n = int(r, 1, 300);
      return `${Array.from({ length: n }, () =>
        Array.from({ length: int(r, 1, 8) }, () => String.fromCharCode(97 + int(r, 0, 25))).join(''),
      ).join(' ')}\n`;
    },
    edge: ['a\n', 'x y\n'],
    starterCode: starters('print the words in reverse order'),
  },
  {
    slug: 'max-subarray',
    title: 'Maximum Subarray Sum',
    difficulty: 'medium',
    tags: ['dp', 'kadane'],
    description:
      'Given an array of **n** integers, find the largest sum of a contiguous, non-empty subarray.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'A single integer: the maximum subarray sum.',
    constraints: '1 ≤ n ≤ 2·10^5, -10^9 ≤ a_i ≤ 10^9 (use 64-bit integers!)',
    samples: [
      { input: '5\n-2 1 -3 4 -1\n', output: '4\n', explanation: 'The subarray [4] has the largest sum.' },
      { input: '6\n2 -1 2 3 -9 4\n', output: '6\n', explanation: '[2, -1, 2, 3] sums to 6.' },
    ],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/).map(BigInt);
      const n = Number(t[0]);
      let best = t[1], cur = 0n;
      for (let i = 1; i <= n; i++) {
        cur = cur + t[i] > t[i] ? cur + t[i] : t[i];
        if (cur > best) best = cur;
      }
      return `${best}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    edge: [
      '1\n-5\n',
      '3\n-1 -2 -3\n',
      `200000\n${Array(200000).fill(1000000000).join(' ')}\n`, // overflow and perf test
    ],
    starterCode: starters('read n and the array, print the max subarray sum'),
  },
  {
    slug: 'count-primes',
    title: 'Count the Primes',
    difficulty: 'medium',
    tags: ['math', 'sieve'],
    description: 'Answer **q** queries. Each query gives **n**: print how many primes are ≤ n.',
    inputFormat: 'First line: q. Then q lines, each with one integer n.',
    outputFormat: 'q lines, the answer to each query.',
    constraints: '1 ≤ q ≤ 10^5, 1 ≤ n ≤ 10^6',
    samples: [{ input: '3\n10\n1\n100\n', output: '4\n0\n25\n' }],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/).map(Number);
      const MAX = 1e6;
      const sieve = new Uint8Array(MAX + 1);
      const cnt = new Int32Array(MAX + 1);
      for (let i = 2; i <= MAX; i++) {
        if (!sieve[i]) for (let j = i * i; j <= MAX; j += i) sieve[j] = 1;
        cnt[i] = cnt[i - 1] + (sieve[i] ? 0 : 1);
      }
      return `${t.slice(1, t[0] + 1).map((n) => cnt[n]).join('\n')}\n`;
    },
    gen: (r) => {
      const q = int(r, 1, 1000);
      return `${q}\n${arr(r, q, 1, 1e6).join('\n')}\n`;
    },
    edge: ['1\n2\n', `100000\n${Array(100000).fill(1000000).join('\n')}\n`],
    starterCode: starters('precompute a sieve, then answer each query'),
  },
  {
    slug: 'longest-unique-substring',
    title: 'Longest Unique Substring',
    difficulty: 'hard',
    tags: ['strings', 'sliding-window'],
    description:
      'Given a string **s** of lowercase letters, print the length of the longest substring with no repeated characters.',
    inputFormat: 'One line containing s.',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ |s| ≤ 10^6',
    samples: [
      { input: 'abcabcbb\n', output: '3\n', explanation: '"abc"' },
      { input: 'bbbbb\n', output: '1\n' },
    ],
    solve: (inp) => {
      const s = inp.trim();
      const last = new Int32Array(26).fill(-1);
      let best = 0, left = 0;
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i) - 97;
        if (last[c] >= left) left = last[c] + 1;
        last[c] = i;
        best = Math.max(best, i - left + 1);
      }
      return `${best}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 5000);
      const k = int(r, 1, 26);
      return `${Array.from({ length: n }, () => String.fromCharCode(97 + int(r, 0, k - 1))).join('')}\n`;
    },
    edge: ['a\n', 'abcdefghijklmnopqrstuvwxyz\n', `${'abcdefghijklmnopqrstuvwxyz'.repeat(38462)}\n`],
    starterCode: starters('sliding window over the string'),
  },
];

// New problems are appended AFTER the originals, so the seeded random sequence (and therefore the original
// problems' hidden tests) stays exactly the same.
export const PROBLEMS = [...BASE_PROBLEMS, ...MORE_PROBLEMS, ...BATCH3_PROBLEMS, ...BATCH4_PROBLEMS, ...BATCH5_PROBLEMS, ...BATCH6_PROBLEMS, ...BATCH7_PROBLEMS, ...BATCH8_PROBLEMS];

/** Build the DB documents: hidden tests = edge cases + 8 random cases. */
export function buildProblemDocs(seed = 1337) {
  const r = mulberry32(seed);
  return PROBLEMS.map(({ solve, gen, edge, ...p }) => {
    // sanity check: the reference solution must agree with every sample
    for (const s of p.samples) {
      if (solve(s.input) !== s.output) throw new Error(`Sample mismatch in ${p.slug}: ${JSON.stringify(s)}`);
    }
    const inputs = [...edge, ...Array.from({ length: 8 }, () => gen(r))];
    return { ...p, hiddenTests: inputs.map((input) => ({ input, output: solve(input) })) };
  });
}
