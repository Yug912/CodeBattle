/**
 * 16 more official problems. Same shape as problems.js: samples, solve() (the reference solution,
 * so hidden-test outputs are always right), gen(rand), and hand-picked edge cases.
 * Sizes are chosen so every test fits comfortably in the judge's 1 MB output cap and Mongo's document limit.
 */
import { int, arr, starters } from './helpers.js';

const lines = (inp) => inp.replace(/\r/g, '').split('\n');
const nums = (inp) => inp.trim().split(/\s+/).map(Number);
const MOD = 1_000_000_007n;

// ---------- reference helpers ----------
function lisLength(a) {
  const tails = [];
  for (const x of a) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    tails[lo] = x;
  }
  return tails.length;
}

class MinHeap {
  constructor() {
    this.a = [];
  }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() {
    return this.a.length;
  }
}

function randomWord(r, len, alphabet = 'abcdefghijklmnopqrstuvwxyz') {
  let s = '';
  for (let i = 0; i < len; i++) s += alphabet[int(r, 0, alphabet.length - 1)];
  return s;
}
const shuffle = (r, s) => {
  const a = s.split('');
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, 0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.join('');
};
const grid = (r, rows, cols, wallP) =>
  Array.from({ length: rows }, () => Array.from({ length: cols }, () => (r() < wallP ? '#' : '.')).join(''));

export const MORE_PROBLEMS = [
  // =====================================================================  EASY
  {
    slug: 'fizzbuzz',
    title: 'FizzBuzz',
    difficulty: 'easy',
    tags: ['warmup', 'loops'],
    description:
      'Print the numbers from **1** to **n**, one per line. But for multiples of 3 print `Fizz`, for multiples of 5 print `Buzz`, and for multiples of both print `FizzBuzz`.',
    inputFormat: 'A single integer n.',
    outputFormat: 'n lines.',
    constraints: '1 ≤ n ≤ 20000',
    samples: [{ input: '5\n', output: '1\n2\nFizz\n4\nBuzz\n' }],
    solve: (inp) => {
      const n = nums(inp)[0];
      const out = [];
      for (let i = 1; i <= n; i++) out.push(i % 15 === 0 ? 'FizzBuzz' : i % 3 === 0 ? 'Fizz' : i % 5 === 0 ? 'Buzz' : String(i));
      return `${out.join('\n')}\n`;
    },
    gen: (r) => `${int(r, 1, 3000)}\n`,
    edge: ['1\n', '15\n', '20000\n'],
    starterCode: starters('print 1..n with Fizz / Buzz / FizzBuzz'),
  },
  {
    slug: 'palindrome-check',
    title: 'Palindrome Check',
    difficulty: 'easy',
    tags: ['strings', 'two-pointers'],
    description: 'A string is a **palindrome** if it reads the same forwards and backwards. Given a string of lowercase letters, print `YES` if it is a palindrome and `NO` otherwise.',
    inputFormat: 'One line containing the string s.',
    outputFormat: 'YES or NO',
    constraints: '1 ≤ |s| ≤ 10^5',
    samples: [
      { input: 'racecar\n', output: 'YES\n' },
      { input: 'battle\n', output: 'NO\n' },
    ],
    solve: (inp) => {
      const s = inp.trim();
      return `${s === [...s].reverse().join('') ? 'YES' : 'NO'}\n`;
    },
    gen: (r) => {
      const half = randomWord(r, int(r, 1, 3000), 'abc'.slice(0, int(r, 1, 3)));
      const mid = r() < 0.5 ? randomWord(r, 1) : '';
      const pal = half + mid + [...half].reverse().join('');
      if (r() < 0.5) return `${pal}\n`;
      const i = int(r, 0, pal.length - 1);
      const c = pal[i] === 'z' ? 'y' : 'z';
      return `${pal.slice(0, i)}${c}${pal.slice(i + 1)}\n`; // break it (may still be a palindrome if i is the middle, which the solver handles)
    },
    edge: ['a\n', 'ab\n', 'aa\n', `${'ab'.repeat(25000)}${'ba'.repeat(25000)}\n`],
    starterCode: starters('compare the string with its reverse'),
  },
  {
    slug: 'count-vowels',
    title: 'Count the Vowels',
    difficulty: 'easy',
    tags: ['strings'],
    description: 'Count how many vowels (**a, e, i, o, u**, upper or lower case) appear in a line of text. The text may contain spaces and punctuation.',
    inputFormat: 'One line of text (it may contain spaces).',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ length ≤ 10^5',
    samples: [
      { input: 'Hello, World!\n', output: '3\n' },
      { input: 'rhythm\n', output: '0\n' },
    ],
    solve: (inp) => `${(lines(inp)[0].match(/[aeiou]/gi) ?? []).length}\n`,
    gen: (r) => `${randomWord(r, int(r, 1, 3000), 'abcdefghijklmnopqrstuvwxyzAEIOU .,!?')}\n`.replace(/^ +/, 'x'),
    edge: ['xyz\n', 'AEIOU aeiou\n', `${'The quick brown fox jumps over the lazy dog. '.repeat(2000)}\n`],
    starterCode: starters('read the whole line and count a, e, i, o, u in any case'),
  },
  {
    slug: 'second-largest',
    title: 'Second Largest',
    difficulty: 'easy',
    tags: ['arrays'],
    description:
      'Given **n** integers, print the **second largest distinct** value. If all values are equal (there is no second distinct value), print `NONE`.',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'The second largest distinct value, or NONE.',
    constraints: '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9',
    samples: [
      { input: '5\n2 9 4 9 7\n', output: '7\n', explanation: '9 is the largest; the next distinct value is 7.' },
      { input: '3\n5 5 5\n', output: 'NONE\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const max = Math.max(...a);
      let second = -Infinity;
      for (const x of a) if (x < max && x > second) second = x;
      return `${second === -Infinity ? 'NONE' : second}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      const span = r() < 0.3 ? 2 : 1e9;
      return `${n}\n${arr(r, n, -span, span).join(' ')}\n`;
    },
    edge: ['1\n42\n', '2\n-1000000000 1000000000\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i % 2 ? 7 : -7)).join(' ')}\n`],
    starterCode: starters('track the largest and the second largest distinct values'),
  },
  {
    slug: 'diagonal-difference',
    title: 'Diagonal Difference',
    difficulty: 'easy',
    tags: ['matrix'],
    description: 'Given an **n × n** matrix, print the absolute difference between the sum of its main diagonal (top-left to bottom-right) and its other diagonal (top-right to bottom-left).',
    inputFormat: 'First line: n. Then n lines with n integers each.',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ n ≤ 300, |a_ij| ≤ 100',
    samples: [{ input: '3\n11 2 4\n4 5 6\n10 8 -12\n', output: '15\n', explanation: '11 + 5 − 12 = 4 and 4 + 5 + 10 = 19, so |4 − 19| = 15.' }],
    solve: (inp) => {
      const t = nums(inp);
      const n = t[0];
      let d1 = 0;
      let d2 = 0;
      for (let i = 0; i < n; i++) {
        d1 += t[1 + i * n + i];
        d2 += t[1 + i * n + (n - 1 - i)];
      }
      return `${Math.abs(d1 - d2)}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 40);
      return `${n}\n${Array.from({ length: n }, () => arr(r, n, -100, 100).join(' ')).join('\n')}\n`;
    },
    edge: ['1\n-5\n', `300\n${Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => (i === j ? 100 : i + j === 299 ? -100 : 1)).join(' ')).join('\n')}\n`],
    starterCode: starters('sum a[i][i] and a[i][n-1-i]'),
  },
  {
    slug: 'gcd-and-lcm',
    title: 'GCD and LCM',
    difficulty: 'easy',
    tags: ['math', 'number-theory'],
    description: 'Given two positive integers **a** and **b**, print their greatest common divisor and their least common multiple.',
    inputFormat: 'One line: a b',
    outputFormat: 'Two integers: gcd(a, b) and lcm(a, b), separated by a space.',
    constraints: '1 ≤ a, b ≤ 10^9 (the LCM can reach 10^18, so use 64-bit integers!)',
    samples: [{ input: '12 18\n', output: '6 36\n' }],
    solve: (inp) => {
      let [a, b] = inp.trim().split(/\s+/).map(BigInt);
      const prod = a * b;
      while (b) [a, b] = [b, a % b];
      return `${a} ${prod / a}\n`;
    },
    gen: (r) => `${int(r, 1, 1e9)} ${int(r, 1, 1e9)}\n`,
    edge: ['1 1\n', '999999937 999999929\n', '1000000000 1000000000\n', '7 49\n'],
    starterCode: starters('Euclid: gcd(a, b) = gcd(b, a mod b); lcm = a / gcd * b'),
  },

  // =====================================================================  MEDIUM
  {
    slug: 'pair-sum-count',
    title: 'Pair Sum Count',
    difficulty: 'medium',
    tags: ['hashing', 'arrays'],
    description: 'Given **n** integers and a target **k**, count the pairs of indices **i < j** with **a_i + a_j = k**.',
    inputFormat: 'First line: n k. Second line: n integers.',
    outputFormat: 'The number of pairs (it can exceed 32 bits).',
    constraints: '1 ≤ n ≤ 2·10^5, |a_i| ≤ 10^9, |k| ≤ 2·10^9',
    samples: [
      { input: '5 6\n1 5 3 3 7\n', output: '2\n', explanation: '(1, 5) and (3, 3).' },
      { input: '4 2\n1 1 1 1\n', output: '6\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const seen = new Map();
      let count = 0;
      for (let i = 2; i < 2 + n; i++) {
        count += seen.get(k - t[i]) ?? 0;
        seen.set(t[i], (seen.get(t[i]) ?? 0) + 1);
      }
      return `${count}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      const span = r() < 0.5 ? 20 : 1e9;
      return `${n} ${int(r, -span, span)}\n${arr(r, n, -span, span).join(' ')}\n`;
    },
    edge: ['1 2\n1\n', `200000 2\n${Array(200000).fill(1).join(' ')}\n`],
    starterCode: starters('for each value, count how many earlier values equal k - value'),
  },
  {
    slug: 'anagram-groups',
    title: 'Anagram Groups',
    difficulty: 'medium',
    tags: ['hashing', 'strings', 'sorting'],
    description: 'Two words are **anagrams** if one is a rearrangement of the other. Given **n** words, how many groups of mutual anagrams are there?',
    inputFormat: 'First line: n. Then n words of lowercase letters, separated by whitespace.',
    outputFormat: 'The number of distinct anagram groups.',
    constraints: '1 ≤ n ≤ 10^5, 1 ≤ |word| ≤ 20',
    samples: [{ input: '6\neat tea tan ate nat bat\n', output: '3\n', explanation: '{eat, tea, ate}, {tan, nat}, {bat}.' }],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/);
      const n = Number(t[0]);
      return `${new Set(t.slice(1, n + 1).map((w) => [...w].sort().join(''))).size}\n`;
    },
    gen: (r) => {
      const bases = Array.from({ length: int(r, 1, 50) }, () => randomWord(r, int(r, 1, 6), 'abcde'));
      const n = int(r, 1, 2000);
      return `${n}\n${Array.from({ length: n }, () => shuffle(r, bases[int(r, 0, bases.length - 1)])).join(' ')}\n`;
    },
    edge: ['1\na\n', '3\nab ba ab\n', `100000\n${Array.from({ length: 100000 }, (_, i) => `w${i.toString(26)}`.replace(/[0-9]/g, (d) => 'pqrstuvwxy'[d])).join(' ')}\n`],
    starterCode: starters('use the sorted letters of each word as a key'),
  },
  {
    slug: 'binary-search-queries',
    title: 'Find the Index',
    difficulty: 'medium',
    tags: ['binary-search'],
    description: 'You are given a **sorted** list of **n distinct** integers and **q** queries. For each query x, print the **1-based** position of x in the list, or `-1` if it is not there.',
    inputFormat: 'First line: n. Second line: n sorted distinct integers. Third line: q. Then q lines with one integer each.',
    outputFormat: 'q lines with the answers.',
    constraints: '1 ≤ n, q ≤ 5·10^4, |values| ≤ 10^9',
    samples: [{ input: '5\n1 3 5 7 9\n3\n7\n4\n1\n', output: '4\n-1\n1\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const n = t[0];
      const a = t.slice(1, n + 1);
      const q = t[n + 1];
      const out = [];
      for (let i = 0; i < q; i++) {
        const x = t[n + 2 + i];
        let lo = 0;
        let hi = n - 1;
        let ans = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (a[mid] === x) {
            ans = mid + 1;
            break;
          }
          if (a[mid] < x) lo = mid + 1;
          else hi = mid - 1;
        }
        out.push(ans);
      }
      return `${out.join('\n')}\n`;
    },
    gen: (r) => {
      const set = new Set(arr(r, int(r, 1, 2000), -1e6, 1e6));
      const a = [...set].sort((x, y) => x - y);
      const q = int(r, 1, 2000);
      const qs = Array.from({ length: q }, () => (r() < 0.5 ? a[int(r, 0, a.length - 1)] : int(r, -1e6, 1e6)));
      return `${a.length}\n${a.join(' ')}\n${q}\n${qs.join('\n')}\n`;
    },
    edge: [
      '1\n5\n2\n5\n6\n',
      `50000\n${Array.from({ length: 50000 }, (_, i) => i * 3).join(' ')}\n50000\n${Array.from({ length: 50000 }, (_, i) => i * 2).join('\n')}\n`,
    ],
    starterCode: starters('binary search each query in the sorted array'),
  },
  {
    slug: 'range-sum-queries',
    title: 'Range Sum Queries',
    difficulty: 'medium',
    tags: ['prefix-sums'],
    description: 'Given **n** integers and **q** queries (l, r), print the sum of elements from position **l** to **r** inclusive (1-based) for each query.',
    inputFormat: 'First line: n. Second line: n integers. Third line: q. Then q lines: l r',
    outputFormat: 'q lines with the sums.',
    constraints: '1 ≤ n, q ≤ 5·10^4, |a_i| ≤ 10^9, 1 ≤ l ≤ r ≤ n',
    samples: [{ input: '5\n3 -1 4 1 5\n3\n1 3\n2 5\n4 4\n', output: '6\n9\n1\n' }],
    solve: (inp) => {
      const t = nums(inp);
      const n = t[0];
      const pre = [0];
      for (let i = 1; i <= n; i++) pre.push(pre[i - 1] + t[i]);
      const q = t[n + 1];
      const out = [];
      for (let i = 0; i < q; i++) {
        const l = t[n + 2 + 2 * i];
        const r = t[n + 3 + 2 * i];
        out.push(pre[r] - pre[l - 1]);
      }
      return `${out.join('\n')}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 2000);
      const q = int(r, 1, 2000);
      const qs = Array.from({ length: q }, () => {
        const a = int(r, 1, n);
        const b = int(r, 1, n);
        return `${Math.min(a, b)} ${Math.max(a, b)}`;
      });
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n${q}\n${qs.join('\n')}\n`;
    },
    edge: ['1\n-7\n1\n1 1\n', `50000\n${Array(50000).fill(1000000000).join(' ')}\n3\n1 50000\n1 1\n25000 50000\n`],
    starterCode: starters('build prefix sums: sum(l..r) = pre[r] - pre[l-1]'),
  },
  {
    slug: 'grid-paths',
    title: 'Grid Paths',
    difficulty: 'medium',
    tags: ['dp', 'grid'],
    description:
      'A robot starts in the top-left cell of an **r × c** grid and wants to reach the bottom-right cell, moving only **right** or **down**. Cells marked `#` are blocked. How many different paths are there? Print the answer **modulo 1 000 000 007**.',
    inputFormat: 'First line: r c. Then r lines of c characters, each `.` (free) or `#` (blocked).',
    outputFormat: 'The number of paths modulo 10^9 + 7 (0 if the start or the end is blocked).',
    constraints: '1 ≤ r, c ≤ 500',
    samples: [
      { input: '3 3\n...\n.#.\n...\n', output: '2\n' },
      { input: '2 2\n.#\n#.\n', output: '0\n' },
    ],
    solve: (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      const g = L.slice(1, R + 1);
      const dp = Array(C).fill(0n);
      for (let i = 0; i < R; i++) {
        for (let j = 0; j < C; j++) {
          if (g[i][j] === '#') dp[j] = 0n;
          else if (i === 0 && j === 0) dp[j] = 1n;
          else dp[j] = (dp[j] + (j > 0 ? dp[j - 1] : 0n)) % MOD;
        }
      }
      return `${dp[C - 1]}\n`;
    },
    gen: (r) => {
      const R = int(r, 1, 40);
      const C = int(r, 1, 40);
      return `${R} ${C}\n${grid(r, R, C, 0.2).join('\n')}\n`;
    },
    edge: ['1 1\n.\n', '1 1\n#\n', `300 300\n${Array(300).fill('.'.repeat(300)).join('\n')}\n`, `1 500\n${'.'.repeat(500)}\n`],
    starterCode: starters('dp[i][j] = dp[i-1][j] + dp[i][j-1] for free cells, mod 1e9+7'),
  },
  {
    slug: 'count-islands',
    title: 'Count the Islands',
    difficulty: 'medium',
    tags: ['graphs', 'bfs', 'grid'],
    description: 'A map is an **r × c** grid of land (`#`) and water (`.`). Land cells that touch **up, down, left or right** belong to the same island. How many islands are there?',
    inputFormat: 'First line: r c. Then r lines of c characters.',
    outputFormat: 'The number of islands.',
    constraints: '1 ≤ r, c ≤ 300',
    samples: [{ input: '4 5\n##..#\n#...#\n..#..\n.....\n', output: '3\n' }],
    solve: (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      const g = L.slice(1, R + 1).map((row) => row.split(''));
      let count = 0;
      const stack = [];
      for (let i = 0; i < R; i++) {
        for (let j = 0; j < C; j++) {
          if (g[i][j] !== '#') continue;
          count++;
          g[i][j] = '.';
          stack.push(i * C + j);
          while (stack.length) {
            const cell = stack.pop();
            const x = Math.floor(cell / C);
            const y = cell % C;
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const nx = x + dx;
              const ny = y + dy;
              if (nx >= 0 && ny >= 0 && nx < R && ny < C && g[nx][ny] === '#') {
                g[nx][ny] = '.';
                stack.push(nx * C + ny);
              }
            }
          }
        }
      }
      return `${count}\n`;
    },
    gen: (r) => {
      const R = int(r, 1, 60);
      const C = int(r, 1, 60);
      return `${R} ${C}\n${grid(r, R, C, r() * 0.6).join('\n')}\n`;
    },
    edge: [
      '1 1\n.\n',
      '1 1\n#\n',
      `300 300\n${Array.from({ length: 300 }, (_, i) => Array.from({ length: 300 }, (_, j) => ((i + j) % 2 ? '.' : '#')).join('')).join('\n')}\n`, // checkerboard: 45000 islands
      `300 300\n${Array.from({ length: 300 }, (_, i) => (i % 2 ? (i % 4 === 1 ? `${'.'.repeat(299)}#` : `#${'.'.repeat(299)}`) : '#'.repeat(300))).join('\n')}\n`, // one long snake
    ],
    starterCode: starters('flood-fill each unvisited land cell (use an explicit stack/queue, not recursion)'),
  },
  {
    slug: 'coin-change-ways',
    title: 'Coin Change Ways',
    difficulty: 'medium',
    tags: ['dp'],
    description:
      'You have **n** coin types (unlimited supply of each). In how many ways can you make the amount **target**? Order does not matter: 1+2 and 2+1 are the same way. Print the answer **modulo 1 000 000 007**.',
    inputFormat: 'First line: n target. Second line: n distinct coin values.',
    outputFormat: 'The number of ways modulo 10^9 + 7.',
    constraints: '1 ≤ n ≤ 100, 0 ≤ target ≤ 10^4, 1 ≤ coin ≤ 10^4',
    samples: [
      { input: '3 5\n1 2 5\n', output: '4\n', explanation: '5, 2+2+1, 2+1+1+1, 1+1+1+1+1.' },
      { input: '1 3\n2\n', output: '0\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, target] = t;
      const ways = new Array(target + 1).fill(0);
      ways[0] = 1;
      const M = 1_000_000_007;
      for (let i = 2; i < 2 + n; i++) {
        const c = t[i];
        for (let v = c; v <= target; v++) ways[v] = (ways[v] + ways[v - c]) % M;
      }
      return `${ways[target]}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 20);
      const coins = [...new Set(arr(r, n, 1, 60))];
      return `${coins.length} ${int(r, 0, 2000)}\n${coins.join(' ')}\n`;
    },
    edge: ['1 0\n7\n', `100 10000\n${Array.from({ length: 100 }, (_, i) => i + 1).join(' ')}\n`, '2 10000\n3 7\n'],
    starterCode: starters('ways[v] += ways[v - coin], looping over coins in the OUTER loop'),
  },

  // =====================================================================  HARD
  {
    slug: 'longest-increasing-subsequence',
    title: 'Longest Increasing Subsequence',
    difficulty: 'hard',
    tags: ['dp', 'binary-search'],
    description:
      'Find the length of the longest **strictly increasing** subsequence of an array. A subsequence keeps the original order but may skip elements. An O(n²) solution will be too slow!',
    inputFormat: 'First line: n. Second line: n integers.',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ n ≤ 2·10^5, |a_i| ≤ 10^9',
    samples: [
      { input: '8\n10 9 2 5 3 7 101 18\n', output: '4\n', explanation: 'For example 2, 3, 7, 18.' },
      { input: '4\n7 7 7 7\n', output: '1\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      return `${lisLength(t.slice(1, t[0] + 1))}\n`;
    },
    gen: (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`;
    },
    edge: [
      '1\n5\n',
      `100000\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n`,
      `100000\n${Array.from({ length: 100000 }, (_, i) => 100000 - i).join(' ')}\n`,
      `200000\n${Array.from({ length: 200000 }, (_, i) => (i * 7919) % 200003).join(' ')}\n`,
    ],
    starterCode: starters('patience sorting: keep the smallest tail of every length, binary-search where each value goes'),
  },
  {
    slug: 'shortest-path',
    title: 'Shortest Path',
    difficulty: 'hard',
    tags: ['graphs', 'dijkstra'],
    description:
      'A country has **n** cities and **m** two-way roads, each with a length. Find the length of the shortest route from city **1** to city **n**, or print `-1` if city n cannot be reached.',
    inputFormat: 'First line: n m. Then m lines: u v w (a road of length w between u and v).',
    outputFormat: 'The shortest distance, or -1.',
    constraints: '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5, 1 ≤ w ≤ 10^6 (distances can exceed 32 bits)',
    samples: [
      { input: '4 4\n1 2 5\n2 4 5\n1 3 2\n3 4 10\n', output: '10\n', explanation: '1 → 2 → 4 costs 10; 1 → 3 → 4 costs 12.' },
      { input: '3 1\n1 2 7\n', output: '-1\n' },
    ],
    solve: (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const adj = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) {
        const u = t[2 + 3 * i];
        const v = t[3 + 3 * i];
        const w = t[4 + 3 * i];
        adj[u].push([v, w]);
        adj[v].push([u, w]);
      }
      const dist = new Array(n + 1).fill(Infinity);
      dist[1] = 0;
      const h = new MinHeap();
      h.push([0, 1]);
      while (h.size) {
        const [d, u] = h.pop();
        if (d > dist[u]) continue;
        for (const [v, w] of adj[u]) {
          if (d + w < dist[v]) {
            dist[v] = d + w;
            h.push([dist[v], v]);
          }
        }
      }
      return `${dist[n] === Infinity ? -1 : dist[n]}\n`;
    },
    gen: (r) => {
      const n = int(r, 2, 400);
      const m = int(r, 0, 1500);
      const edges = Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)} ${int(r, 1, 1e6)}`);
      return `${n} ${m}\n${edges.join('\n')}${m ? '\n' : ''}`;
    },
    edge: [
      '1 0\n',
      '2 1\n1 2 1000000\n',
      // a long chain: answer = (n-1) * 10^6, beyond 32-bit signed
      `30000 29999\n${Array.from({ length: 29999 }, (_, i) => `${i + 1} ${i + 2} 1000000`).join('\n')}\n`,
      // a dense-ish random graph with a cheap detour
      (() => {
        const n = 20000;
        const lines2 = [];
        let s = 12345;
        const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
        for (let i = 0; i < 60000; i++) lines2.push(`${1 + Math.floor(rnd() * n)} ${1 + Math.floor(rnd() * n)} ${1 + Math.floor(rnd() * 1e6)}`);
        return `${n} ${lines2.length}\n${lines2.join('\n')}\n`;
      })(),
    ],
    starterCode: starters("Dijkstra with a priority queue (Python: heapq, C++: priority_queue)"),
  },
  {
    slug: 'edit-distance',
    title: 'Edit Distance',
    difficulty: 'hard',
    tags: ['dp', 'strings'],
    description:
      'The **edit distance** between two strings is the minimum number of single-character **insertions**, **deletions** or **substitutions** needed to turn one into the other. Compute it.',
    inputFormat: 'Two lines: the strings a and b (lowercase letters).',
    outputFormat: 'A single integer.',
    constraints: '1 ≤ |a|, |b| ≤ 1000',
    samples: [
      { input: 'kitten\nsitting\n', output: '3\n', explanation: 'k→s, e→i, insert g.' },
      { input: 'flaw\nlawn\n', output: '2\n' },
    ],
    solve: (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        for (let j = 1; j <= b.length; j++) {
          cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
      }
      return `${prev[b.length]}\n`;
    },
    gen: (r) => {
      const a = randomWord(r, int(r, 1, 200), 'abcd');
      let b = a;
      for (let k = int(r, 0, 30); k > 0; k--) {
        const i = int(r, 0, b.length);
        const op = int(r, 0, 2);
        if (op === 0) b = b.slice(0, i) + randomWord(r, 1, 'abcd') + b.slice(i);
        else if (op === 1 && b.length > 1) b = b.slice(0, i) + b.slice(i + 1);
        else if (b.length) b = b.slice(0, i) + randomWord(r, 1, 'abcd') + b.slice(i + 1);
      }
      return `${a}\n${b || 'a'}\n`;
    },
    edge: ['a\na\n', 'a\nb\n', `${'ab'.repeat(500)}\n${'ba'.repeat(500)}\n`, `${'a'.repeat(1000)}\n${'b'.repeat(1000)}\n`],
    starterCode: starters('dp[i][j] = edit distance of a[:i] and b[:j]; keep only two rows'),
  },
  {
    slug: 'top-k-frequent',
    title: 'Top K Frequent Words',
    difficulty: 'medium',
    tags: ['hashing', 'sorting'],
    description:
      'Given **n** words, print the **k** most frequent ones, most frequent first. Break ties **alphabetically**.',
    inputFormat: 'First line: n k. Then n words (lowercase), separated by whitespace.',
    outputFormat: 'k lines: word count',
    constraints: '1 ≤ n ≤ 10^5, 1 ≤ k ≤ number of distinct words',
    samples: [
      {
        input: '7 2\ncode battle code fun battle code win\n',
        output: 'code 3\nbattle 2\n',
      },
    ],
    solve: (inp) => {
      const t = inp.trim().split(/\s+/);
      const n = Number(t[0]);
      const k = Number(t[1]);
      const freq = new Map();
      for (const w of t.slice(2, 2 + n)) freq.set(w, (freq.get(w) ?? 0) + 1);
      const sorted = [...freq].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
      return `${sorted.slice(0, k).map(([w, c]) => `${w} ${c}`).join('\n')}\n`;
    },
    gen: (r) => {
      const vocab = Array.from({ length: int(r, 1, 40) }, () => randomWord(r, int(r, 1, 5), 'abcdef'));
      const n = int(r, 1, 3000);
      const words = Array.from({ length: n }, () => vocab[Math.floor(r() ** 2 * vocab.length)]);
      const k = int(r, 1, new Set(words).size);
      return `${n} ${k}\n${words.join(' ')}\n`;
    },
    edge: ['1 1\nsolo\n', '4 3\nb a c a\n', '6 3\nzz yy xx zz yy xx\n'],
    starterCode: starters('count with a hash map, then sort by (-count, word)'),
  },
];
