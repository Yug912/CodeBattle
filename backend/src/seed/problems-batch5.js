/**
 * Batch 5: 40 more classics (original wording). 24 → Practice, 16 → weekly reserve.
 * Every answer is unique; every problem is verified by scripts/verify-problems.js.
 */
import { int, arr, starters } from './helpers.js';

const nums = (inp) => inp.trim().split(/\s+/).map(Number);
const lines = (inp) => inp.replace(/\r/g, '').split('\n');
const M = 1_000_000_007;
const word = (r, len, abc = 'abcdefghijklmnopqrstuvwxyz') => Array.from({ length: len }, () => abc[int(r, 0, abc.length - 1)]).join('');
const mulmod = (a, b) => ((((a * (b >>> 16)) % M) * 65536) + a * (b & 65535)) % M;
const powmod = (a, e) => {
  let r = 1;
  a %= M;
  while (e > 0) {
    if (e & 1) r = mulmod(r, a);
    a = mulmod(a, a);
    e = Math.floor(e / 2);
  }
  return r;
};
const WEEKLY = { pool: 'weekly', visibility: 'unlisted' };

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

/** Full-match regex with '.' and 'x*' */
function regexMatch(s, p) {
  const dp = Array.from({ length: s.length + 1 }, () => new Uint8Array(p.length + 1));
  dp[s.length][p.length] = 1;
  for (let i = s.length; i >= 0; i--) {
    for (let j = p.length - 1; j >= 0; j--) {
      const first = i < s.length && (p[j] === '.' || p[j] === s[i]);
      if (p[j + 1] === '*') dp[i][j] = dp[i][j + 2] || (first && dp[i + 1][j]) ? 1 : 0;
      else dp[i][j] = first && dp[i + 1][j + 1] ? 1 : 0;
    }
  }
  return dp[0][0] === 1;
}

/** Wildcard match with '?' and '*' */
function wildMatch(s, p) {
  let prev = new Uint8Array(p.length + 1);
  prev[0] = 1;
  for (let j = 1; j <= p.length; j++) prev[j] = prev[j - 1] && p[j - 1] === '*' ? 1 : 0;
  for (let i = 1; i <= s.length; i++) {
    const cur = new Uint8Array(p.length + 1);
    for (let j = 1; j <= p.length; j++) {
      if (p[j - 1] === '*') cur[j] = cur[j - 1] || prev[j] ? 1 : 0;
      else cur[j] = prev[j - 1] && (p[j - 1] === '?' || p[j - 1] === s[i - 1]) ? 1 : 0;
    }
    prev = cur;
  }
  return prev[p.length] === 1;
}

export const BATCH5_PROBLEMS = [
  // ============================================================ PRACTICE · EASY (8)
  P('palindrome-number', 'Palindrome Number', 'easy', ['math'],
    'Does the integer read the same forwards and backwards? Negative numbers never do (the minus sign). Print `YES` or `NO`.',
    ['One integer n.', 'YES or NO', '|n| ≤ 10^18'],
    [['121\n', 'YES\n'], ['-121\n', 'NO\n'], ['10\n', 'NO\n']],
    (inp) => {
      const s = inp.trim();
      return `${!s.startsWith('-') && s === [...s].reverse().join('') ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const half = `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 8) }, () => int(r, 0, 9)).join('')}`;
      const pal = half + [...half].reverse().join('').slice(r() < 0.5 ? 1 : 0);
      return `${r() < 0.2 ? '-' : ''}${r() < 0.6 ? pal : `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 17) }, () => int(r, 0, 9)).join('')}`}\n`;
    },
    ['0\n', '1000000000000000000\n', '999999999999999999\n'],
    'compare the digits with their reverse (or reverse half of the number)'),
  P('power-of-two', 'Power of Two', 'easy', ['bit-manipulation', 'math'],
    'For each number, print `YES` if it is a power of two (1, 2, 4, 8, …) and `NO` otherwise.',
    ['First line: q. Then q integers.', 'q lines.', '1 ≤ q ≤ 10^5, 0 ≤ x ≤ 10^18 (64-bit)'],
    [['4\n1\n6\n16\n0\n', 'YES\nNO\nYES\nNO\n']],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      return `${t.slice(1, Number(t[0]) + 1).map((x) => {
        const v = BigInt(x);
        return v > 0n && (v & (v - 1n)) === 0n ? 'YES' : 'NO';
      }).join('\n')}\n`;
    },
    (r) => {
      const q = int(r, 1, 2000);
      return `${q}\n${Array.from({ length: q }, () => (r() < 0.4 ? 1n << BigInt(int(r, 0, 59)) : BigInt(int(r, 0, 1e9)) * BigInt(int(r, 1, 1e9)))).join('\n')}\n`;
    },
    ['1\n576460752303423488\n', '1\n1000000000000000000\n'],
    'x > 0 and x & (x − 1) == 0'),
  P('isomorphic-strings', 'Isomorphic Strings', 'easy', ['hashing', 'strings'],
    'Two strings are **isomorphic** if the letters of the first can be replaced to get the second, where each letter always maps to the same letter and no two letters map to the same one (`egg` ↔ `add`, but not `foo` ↔ `bar`). Print `YES` or `NO`.',
    ['Two lines: a and b.', 'YES or NO', '1 ≤ |a|, |b| ≤ 10^5 (lowercase)'],
    [['egg\nadd\n', 'YES\n'], ['foo\nbar\n', 'NO\n'], ['badc\nbaba\n', 'NO\n']],
    (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      if (a.length !== b.length) return 'NO\n';
      const f = new Map();
      const g = new Map();
      for (let i = 0; i < a.length; i++) {
        if ((f.has(a[i]) && f.get(a[i]) !== b[i]) || (g.has(b[i]) && g.get(b[i]) !== a[i])) return 'NO\n';
        f.set(a[i], b[i]);
        g.set(b[i], a[i]);
      }
      return 'YES\n';
    },
    (r) => {
      const a = word(r, int(r, 1, 2000), 'abcd');
      const map = Object.fromEntries([...'abcd'].map((c, i) => [c, 'wxyz'[(i + int(r, 0, 3)) % 4]]));
      return `${a}\n${r() < 0.5 ? [...a].map((c) => map[c]).join('') : word(r, a.length, 'wxyz')}\n`;
    },
    ['a\nb\n', 'ab\naa\n', 'ab\nabc\n'],
    'two maps: a→b and b→a, both must stay consistent'),
  P('first-unique-character', 'First Unique Character', 'easy', ['hashing', 'strings'],
    'Find the first character that appears **exactly once**, and print its 1-based position, or -1 if every character repeats.',
    ['One line: a lowercase string.', 'A position, or -1.', '1 ≤ length ≤ 10^5'],
    [['leetcode\n', '1\n'], ['loveleetcode\n', '3\n'], ['aabb\n', '-1\n']],
    (inp) => {
      const s = inp.trim();
      const c = {};
      for (const ch of s) c[ch] = (c[ch] ?? 0) + 1;
      for (let i = 0; i < s.length; i++) if (c[s[i]] === 1) return `${i + 1}\n`;
      return '-1\n';
    },
    (r) => `${word(r, int(r, 1, 3000), 'abcdefghij'.slice(0, int(r, 2, 10)))}\n`,
    ['z\n', `${'ab'.repeat(50000)}c\n`],
    'count every letter, then scan again'),
  P('merge-sorted-lists', 'Merge Two Sorted Lists', 'easy', ['two-pointers', 'sorting'],
    'Merge two lists that are already sorted (non-decreasing) into one sorted list.',
    ['First line: n m. Second line: n sorted integers. Third line: m sorted integers.', 'n + m integers on one line.', '1 ≤ n, m ≤ 10^5, |a_i| ≤ 10^9'],
    [['3 3\n1 2 4\n1 3 4\n', '1 1 2 3 4 4\n']],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      return `${[...t.slice(2, 2 + n + m)].sort((x, y) => x - y).join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      const m = int(r, 1, 2000);
      const s = (k) => arr(r, k, -1e9, 1e9).sort((x, y) => x - y).join(' ');
      return `${n} ${m}\n${s(n)}\n${s(m)}\n`;
    },
    ['1 1\n5\n5\n', `1 100000\n1000000000\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n`],
    'two pointers, always take the smaller head'),
  P('contains-duplicate', 'Contains Duplicate', 'easy', ['hashing'],
    'Does any value appear **at least twice**? Print `YES` or `NO`.',
    ['First line: n. Second line: n integers.', 'YES or NO', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    [['4\n1 2 3 1\n', 'YES\n'], ['4\n1 2 3 4\n', 'NO\n']],
    (inp) => {
      const t = nums(inp);
      return `${new Set(t.slice(1, t[0] + 1)).size < t[0] ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 1, r() < 0.5 ? n * 3 : 1e9).join(' ')}\n`;
    },
    ['1\n7\n', `100000\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n`],
    'a hash set'),
  P('plus-one', 'Plus One', 'easy', ['math', 'strings'],
    'Add 1 to a (possibly huge) non-negative integer given as a string of digits.',
    ['One line: the number (no leading zeros unless it is 0).', 'The number plus one.', '1 to 10^5 digits'],
    [['129\n', '130\n'], ['999\n', '1000\n']],
    (inp) => `${(BigInt(inp.trim()) + 1n).toString()}\n`,
    (r) => `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 300) }, () => (r() < 0.5 ? 9 : int(r, 0, 9))).join('')}\n`,
    ['0\n', `${'9'.repeat(100000)}\n`],
    'carry from the last digit; a run of 9s becomes 0s'),
  P('binary-to-decimal', 'Binary to Decimal', 'easy', ['math', 'bit-manipulation'],
    'Convert a binary number to decimal.',
    ['One line: a binary string (no leading zeros unless it is 0).', 'The decimal value.', 'At most 63 binary digits (use 64-bit integers)'],
    [['1011\n', '11\n'], ['0\n', '0\n']],
    (inp) => `${BigInt(`0b${inp.trim()}`)}\n`,
    (r) => `1${Array.from({ length: int(r, 0, 62) }, () => int(r, 0, 1)).join('')}\n`,
    [`${'1'.repeat(63)}\n`, '1\n'],
    'value = value·2 + bit, from left to right'),

  // ============================================================ PRACTICE · MEDIUM (10)
  P('search-rotated', 'Search a Rotated List', 'medium', ['binary-search'],
    'A list of **distinct** values was sorted ascending and then **rotated** (e.g. 0 1 2 4 5 6 7 → 4 5 6 7 0 1 2). Answer q queries: the 1-based position of x, or -1. O(log n) per query.',
    ['First line: n. Second line: the rotated list. Third line: q. Then q values.', 'q lines.', '1 ≤ n, q ≤ 10^5, |values| ≤ 10^9'],
    [['7\n4 5 6 7 0 1 2\n3\n0\n3\n4\n', '5\n-1\n1\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const pos = new Map(t.slice(1, 1 + n).map((v, i) => [v, i + 1]));
      const q = t[1 + n];
      return `${t.slice(2 + n, 2 + n + q).map((x) => pos.get(x) ?? -1).join('\n')}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      const a = [...new Set(arr(r, n, -1e6, 1e6))].sort((x, y) => x - y);
      const k = int(r, 0, a.length - 1);
      const rot = [...a.slice(k), ...a.slice(0, k)];
      const q = int(r, 1, 1000);
      return `${rot.length}\n${rot.join(' ')}\n${q}\n${Array.from({ length: q }, () => (r() < 0.5 ? rot[int(r, 0, rot.length - 1)] : int(r, -1e6, 1e6))).join('\n')}\n`;
    },
    ['1\n5\n1\n5\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i + 50000) % 100000).join(' ')}\n3\n0\n99999\n100000\n`],
    'binary search, deciding at each step which half is sorted'),
  P('container-most-water', 'Container With the Most Water', 'medium', ['two-pointers', 'greedy'],
    'Vertical lines stand at positions 1..n with the given heights. Pick two lines that, with the x-axis, hold the **most water**: area = min(h_i, h_j) × (j − i).',
    ['First line: n. Second line: n heights.', 'The largest area.', '2 ≤ n ≤ 10^5, 0 ≤ h ≤ 10^4'],
    [['9\n1 8 6 2 5 4 8 3 7\n', '49\n']],
    (inp) => {
      const t = nums(inp);
      const h = t.slice(1, t[0] + 1);
      let l = 0;
      let rr = h.length - 1;
      let best = 0;
      while (l < rr) {
        best = Math.max(best, Math.min(h[l], h[rr]) * (rr - l));
        if (h[l] < h[rr]) l++;
        else rr--;
      }
      return `${best}\n`;
    },
    (r) => {
      const n = int(r, 2, 3000);
      return `${n}\n${arr(r, n, 0, 1e4).join(' ')}\n`;
    },
    ['2\n1 1\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i * 37) % 10001).join(' ')}\n`],
    'two pointers from both ends; move the shorter side'),
  P('bracket-sequences', 'Counting Bracket Sequences', 'medium', ['math', 'combinatorics', 'modular-arithmetic'],
    'How many **balanced** sequences of n pairs of brackets exist? (For n = 3: `((()))`, `(()())`, `(())()`, `()(())`, `()()()`.) Print the answer **modulo 1 000 000 007**.',
    ['One integer n.', 'The count mod 10^9 + 7.', '0 ≤ n ≤ 10^5'],
    [['3\n', '5\n'], ['0\n', '1\n']],
    (inp) => {
      const n = nums(inp)[0];
      let num = 1;
      let den = 1;
      for (let i = 1; i <= n; i++) {
        num = mulmod(num, n + i);
        den = mulmod(den, i);
      }
      den = mulmod(den, n + 1);
      return `${mulmod(num, powmod(den, M - 2))}\n`;
    },
    (r) => `${int(r, 0, 5000)}\n`,
    ['1\n', '100000\n', '19\n'],
    'the Catalan number C(2n, n) / (n + 1), with modular inverses'),
  P('longest-repeating-replacement', 'Longest Repeating After K Changes', 'medium', ['sliding-window'],
    'You may change at most **k** letters of the string. What is the length of the longest substring made of **one repeated letter** you can get?',
    ['First line: k. Second line: an uppercase string.', 'A single integer.', '0 ≤ k ≤ length ≤ 10^5'],
    [['2\nABAB\n', '4\n'], ['1\nAABABBA\n', '4\n']],
    (inp) => {
      const L = lines(inp);
      const k = Number(L[0].trim());
      const s = L[1].trim();
      const cnt = new Array(26).fill(0);
      let l = 0;
      let maxf = 0;
      let best = 0;
      for (let rr = 0; rr < s.length; rr++) {
        maxf = Math.max(maxf, ++cnt[s.charCodeAt(rr) - 65]);
        while (rr - l + 1 - maxf > k) cnt[s.charCodeAt(l++) - 65]--;
        best = Math.max(best, rr - l + 1);
      }
      return `${best}\n`;
    },
    (r) => {
      const s = word(r, int(r, 1, 3000), 'ABC');
      return `${int(r, 0, Math.min(s.length, 20))}\n${s}\n`;
    },
    ['0\nA\n', `0\n${'AB'.repeat(50000)}\n`, `100000\n${'AB'.repeat(50000)}\n`],
    'sliding window; it is valid while (length − most frequent count) ≤ k'),
  P('set-matrix-zeroes', 'Spread the Zeroes', 'medium', ['matrix'],
    'Wherever the **original** matrix has a 0, set that whole row and that whole column to 0. Print the resulting matrix.',
    ['First line: r c. Then r lines with c integers.', 'r lines with c integers.', '1 ≤ r, c ≤ 300, |a_ij| ≤ 10^9'],
    [['3 3\n1 1 1\n1 0 1\n1 1 1\n', '1 0 1\n0 0 0\n1 0 1\n']],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const rows = new Set();
      const cols = new Set();
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (t[2 + i * C + j] === 0) {
        rows.add(i);
        cols.add(j);
      }
      const out = [];
      for (let i = 0; i < R; i++) out.push(Array.from({ length: C }, (_, j) => (rows.has(i) || cols.has(j) ? 0 : t[2 + i * C + j])).join(' '));
      return `${out.join('\n')}\n`;
    },
    (r) => {
      const R = int(r, 1, 25);
      const C = int(r, 1, 25);
      return `${R} ${C}\n${Array.from({ length: R }, () => Array.from({ length: C }, () => (r() < 0.05 ? 0 : int(r, -9, 9) || 1)).join(' ')).join('\n')}\n`;
    },
    ['1 1\n0\n', '2 2\n1 2\n3 4\n'],
    'first record which rows and columns hold a zero, then rewrite'),
  P('sort-colors', 'Sort the Colours', 'medium', ['sorting', 'two-pointers'],
    'The list contains only 0s, 1s and 2s (red, white, blue). Sort it in one pass with O(1) extra memory (the Dutch national flag problem).',
    ['First line: n. Second line: n values in {0, 1, 2}.', 'The sorted list.', '1 ≤ n ≤ 10^5'],
    [['6\n2 0 2 1 1 0\n', '0 0 1 1 2 2\n']],
    (inp) => {
      const t = nums(inp);
      return `${t.slice(1, t[0] + 1).sort((a, b) => a - b).join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, 2).join(' ')}\n`;
    },
    ['1\n2\n', `100000\n${Array.from({ length: 100000 }, (_, i) => 2 - (i % 3)).join(' ')}\n`],
    'three pointers: low, mid, high'),
  P('interval-intersections', 'Interval Intersections', 'medium', ['two-pointers', 'intervals'],
    'Two lists of closed intervals are each sorted and pairwise disjoint. Print every **intersection** between an interval of the first list and one of the second, in order.',
    ['First line: n. Then n lines l r. Then m. Then m lines l r.', 'First line: k. Then k lines: l r.', '0 ≤ n, m ≤ 10^5, 0 ≤ l ≤ r ≤ 10^9'],
    [['3\n0 2\n5 10\n13 23\n3\n1 5\n8 12\n15 24\n', '4\n1 2\n5 5\n8 10\n15 23\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const A = Array.from({ length: n }, (_, i) => [t[1 + 2 * i], t[2 + 2 * i]]);
      const m = t[1 + 2 * n];
      const B = Array.from({ length: m }, (_, i) => [t[2 + 2 * n + 2 * i], t[3 + 2 * n + 2 * i]]);
      const out = [];
      for (let i = 0, j = 0; i < n && j < m; ) {
        const lo = Math.max(A[i][0], B[j][0]);
        const hi = Math.min(A[i][1], B[j][1]);
        if (lo <= hi) out.push(`${lo} ${hi}`);
        if (A[i][1] < B[j][1]) i++;
        else j++;
      }
      return `${out.length}\n${out.join('\n')}${out.length ? '\n' : ''}`;
    },
    (r) => {
      const list = () => {
        const k = int(r, 0, 300);
        const out = [];
        let x = int(r, 0, 5);
        for (let i = 0; i < k; i++) {
          const l = x + int(r, 0, 6);
          const rr = l + int(r, 0, 6);
          out.push(`${l} ${rr}`);
          x = rr + 1;
        }
        return `${k}\n${out.join('\n')}${k ? '\n' : ''}`;
      };
      return list() + list();
    },
    ['0\n1\n1 2\n', '1\n0 1000000000\n1\n5 5\n'],
    'two pointers; advance whichever interval ends first'),
  P('minimum-arrows', 'Minimum Arrows', 'medium', ['greedy', 'intervals'],
    'Balloons span closed intervals [l, r] on a line. An arrow shot at x bursts every balloon with l ≤ x ≤ r. What is the **fewest arrows** that burst them all?',
    ['First line: n. Then n lines: l r.', 'A single integer.', '1 ≤ n ≤ 10^5, |l|, |r| ≤ 10^9'],
    [['4\n10 16\n2 8\n1 6\n7 12\n', '2\n', 'Shoot at 6 and at 11.']],
    (inp) => {
      const t = nums(inp);
      const iv = Array.from({ length: t[0] }, (_, i) => [t[1 + 2 * i], t[2 + 2 * i]]).sort((a, b) => a[1] - b[1]);
      let arrows = 0;
      let last = -Infinity;
      for (const [l, rr] of iv) if (l > last) {
        arrows++;
        last = rr;
      }
      return `${arrows}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${Array.from({ length: n }, () => {
        const l = int(r, -1000, 1000);
        return `${l} ${l + int(r, 0, 50)}`;
      }).join('\n')}\n`;
    },
    ['1\n-1000000000 1000000000\n', '3\n1 2\n3 4\n5 6\n'],
    'sort by right end; shoot at the right end whenever a balloon is not yet burst'),
  P('perfect-squares', 'Sum of Squares', 'medium', ['dp', 'math'],
    'What is the **fewest perfect squares** (1, 4, 9, 16, …) that add up to n?',
    ['One integer n.', 'A single integer.', '1 ≤ n ≤ 10^4'],
    [['12\n', '3\n', '4 + 4 + 4.'], ['13\n', '2\n', '4 + 9.']],
    (inp) => {
      const n = nums(inp)[0];
      const dp = new Array(n + 1).fill(Infinity);
      dp[0] = 0;
      for (let v = 1; v <= n; v++) for (let k = 1; k * k <= v; k++) dp[v] = Math.min(dp[v], dp[v - k * k] + 1);
      return `${dp[n]}\n`;
    },
    (r) => `${int(r, 1, 10000)}\n`,
    ['1\n', '7\n', '10000\n', '9999\n'],
    'dp[v] = 1 + min over squares s ≤ v of dp[v − s]'),
  P('longest-common-substring', 'Longest Common Substring', 'medium', ['dp', 'strings'],
    'Find the length of the longest **contiguous** substring that appears in both strings (0 if they share no letter).',
    ['Two lines: strings a and b (lowercase).', 'A single integer.', '1 ≤ |a|, |b| ≤ 1000'],
    [['abcdxyz\nxyzabcd\n', '4\n', '"abcd".'], ['abc\ndef\n', '0\n']],
    (inp) => {
      const [a, b] = lines(inp).map((x) => x.trim());
      let prev = new Int32Array(b.length + 1);
      let best = 0;
      for (let i = 1; i <= a.length; i++) {
        const cur = new Int32Array(b.length + 1);
        for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) {
          cur[j] = prev[j - 1] + 1;
          if (cur[j] > best) best = cur[j];
        }
        prev = cur;
      }
      return `${best}\n`;
    },
    (r) => `${word(r, int(r, 1, 300), 'abc')}\n${word(r, int(r, 1, 300), 'abc')}\n`,
    ['a\na\n', `${'a'.repeat(1000)}\n${'a'.repeat(1000)}\n`, `${'ab'.repeat(500)}\n${'cd'.repeat(500)}\n`],
    'dp[i][j] = dp[i−1][j−1] + 1 when a[i] = b[j], else 0'),

  // ============================================================ PRACTICE · HARD (6)
  P('max-product-subarray', 'Maximum Product Subarray', 'hard', ['dp', 'big-integers'],
    'Find the **largest product** of a contiguous, non-empty subarray. Values are small, but products can get enormous, so use big integers.',
    ['First line: n. Second line: n integers.', 'The maximum product.', '1 ≤ n ≤ 2000, −3 ≤ a_i ≤ 3'],
    [['4\n2 3 -2 4\n', '6\n'], ['3\n-2 0 -1\n', '0\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1).map(BigInt);
      let hi = a[0];
      let lo = a[0];
      let best = a[0];
      for (let i = 1; i < a.length; i++) {
        const x = a[i];
        const c = [x, hi * x, lo * x];
        hi = c.reduce((p, q) => (q > p ? q : p));
        lo = c.reduce((p, q) => (q < p ? q : p));
        if (hi > best) best = hi;
      }
      return `${best}\n`;
    },
    (r) => {
      const n = int(r, 1, 300);
      return `${n}\n${arr(r, n, -3, 3).join(' ')}\n`;
    },
    ['1\n-3\n', `2000\n${Array(2000).fill(3).join(' ')}\n`, `2000\n${Array.from({ length: 2000 }, (_, i) => (i % 7 ? -2 : 0)).join(' ')}\n`],
    'track both the largest and the smallest product ending here'),
  P('regex-matching', 'Regex Matching', 'hard', ['dp', 'strings'],
    'Does the pattern match the **whole** string? In the pattern, `.` matches any single letter and `x*` matches zero or more of the letter (or `.`) before it. Print `YES` or `NO`.',
    ['Two lines: the string s (lowercase, may be empty) and the pattern p.', 'YES or NO', '0 ≤ |s| ≤ 1000, 1 ≤ |p| ≤ 1000; every * follows a letter or a dot'],
    [['aa\na*\n', 'YES\n'], ['ab\n.*\n', 'YES\n'], ['mississippi\nmis*is*p*.\n', 'NO\n']],
    (inp) => {
      const L = lines(inp);
      return `${regexMatch(L[0].trim(), L[1].trim()) ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const tokens = Array.from({ length: int(r, 1, 30) }, () => {
        const c = r() < 0.2 ? '.' : word(r, 1, 'ab');
        return r() < 0.35 ? `${c}*` : c;
      });
      const p = tokens.join('');
      const s = r() < 0.5
        ? tokens.map((tk) => (tk.endsWith('*') ? (tk[0] === '.' ? word(r, int(r, 0, 3), 'ab') : tk[0].repeat(int(r, 0, 3))) : tk === '.' ? word(r, 1, 'ab') : tk)).join('')
        : word(r, int(r, 0, 40), 'ab');
      return `${s}\n${p}\n`;
    },
    ['\na*\n', `${'a'.repeat(1000)}\n${'a*'.repeat(400)}b\n`, `${'ab'.repeat(500)}\n.*\n`],
    'dp[i][j] = does s[i:] match p[j:]; handle x* as "skip it" or "use it once more"'),
  P('wildcard-matching', 'Wildcard Matching', 'hard', ['dp', 'greedy', 'strings'],
    'Does the pattern match the **whole** string? `?` matches any single letter and `*` matches any sequence of letters (including none). Print `YES` or `NO`.',
    ['Two lines: the string s (lowercase, may be empty) and the pattern p.', 'YES or NO', '0 ≤ |s| ≤ 1000, 1 ≤ |p| ≤ 1000'],
    [['aa\n*\n', 'YES\n'], ['cb\n?a\n', 'NO\n'], ['adceb\n*a*b\n', 'YES\n']],
    (inp) => {
      const L = lines(inp);
      return `${wildMatch(L[0].trim(), L[1].trim()) ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const s = word(r, int(r, 0, 60), 'ab');
      const p = r() < 0.5
        ? [...s].map((c) => (r() < 0.2 ? '?' : r() < 0.15 ? '*' : c)).join('') || '*'
        : word(r, int(r, 1, 20), 'ab?*');
      return `${s}\n${p}\n`;
    },
    ['\n*\n', `${'a'.repeat(1000)}\n${'*a'.repeat(400)}b\n`],
    'dp over (i, j); a * either matches nothing or eats one more letter'),
  P('lowest-common-ancestor', 'Family Tree Queries', 'hard', ['trees', 'binary-lifting'],
    'A rooted tree has n nodes (root 1), and the parent of node i is p_i < i. Answer q queries: the **lowest common ancestor** of u and v (the deepest node that is an ancestor of both; a node is its own ancestor).',
    ['First line: n. Second line: p_2 … p_n. Third line: q. Then q lines: u v.', 'q lines.', '1 ≤ n, q ≤ 10^5'],
    [['7\n1 1 2 2 3 3\n3\n4 5\n4 6\n7 3\n', '2\n1\n3\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const LOG = 17;
      const up = Array.from({ length: LOG + 1 }, () => new Int32Array(n + 1));
      const depth = new Int32Array(n + 1);
      up[0][1] = 1;
      for (let i = 2; i <= n; i++) {
        up[0][i] = t[i - 1];
        depth[i] = depth[t[i - 1]] + 1;
      }
      for (let k = 1; k <= LOG; k++) for (let v = 1; v <= n; v++) up[k][v] = up[k - 1][up[k - 1][v]];
      const q = t[n];
      const out = [];
      for (let i = 0; i < q; i++) {
        let u = t[n + 1 + 2 * i];
        let v = t[n + 2 + 2 * i];
        if (depth[u] < depth[v]) [u, v] = [v, u];
        for (let k = LOG; k >= 0; k--) if (depth[u] - (1 << k) >= depth[v]) u = up[k][u];
        if (u !== v) {
          for (let k = LOG; k >= 0; k--) if (up[k][u] !== up[k][v]) {
            u = up[k][u];
            v = up[k][v];
          }
          u = up[0][u];
        }
        out.push(u);
      }
      return `${out.join('\n')}\n`;
    },
    (r) => {
      const n = int(r, 2, 2000);
      const q = int(r, 1, 1000);
      return `${n}\n${Array.from({ length: n - 1 }, (_, i) => int(r, Math.max(1, i - 5), i + 1)).join(' ')}\n${q}\n${Array.from({ length: q }, () => `${int(r, 1, n)} ${int(r, 1, n)}`).join('\n')}\n`;
    },
    ['1\n\n1\n1 1\n', `100000\n${Array.from({ length: 99999 }, (_, i) => i + 1).join(' ')}\n3\n100000 99999\n50000 100000\n1 77777\n`],
    'binary lifting: jump 2^k ancestors at a time'),
  P('zero-one-bfs', 'Free and Toll Roads', 'hard', ['graphs', 'bfs', 'deque'],
    'Roads between n cities are either **free** (cost 0) or **toll** roads (cost 1). Find the cheapest cost from city 1 to city n, or -1 if it is unreachable. Roads are two-way.',
    ['First line: n m. Then m lines: u v w (w is 0 or 1).', 'The cheapest cost, or -1.', '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5'],
    [['4 4\n1 2 1\n2 4 1\n1 3 0\n3 4 1\n', '1\n'], ['2 0\n', '-1\n']],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const adj = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) {
        const [u, v, w] = [t[2 + 3 * i], t[3 + 3 * i], t[4 + 3 * i]];
        adj[u].push([v, w]);
        adj[v].push([u, w]);
      }
      const dist = new Array(n + 1).fill(Infinity);
      dist[1] = 0;
      const dq = new Int32Array(4 * (n + m) + 8);
      let head = 2 * (n + m) + 4;
      let tail = head;
      dq[tail++] = 1;
      while (head < tail) {
        const u = dq[head++];
        for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          if (w === 0) dq[--head] = v;
          else dq[tail++] = v;
        }
      }
      return `${dist[n] === Infinity ? -1 : dist[n]}\n`;
    },
    (r) => {
      const n = int(r, 1, 500);
      const m = int(r, 0, 1500);
      return `${n} ${m}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)} ${int(r, 0, 1)}`).join('\n')}${m ? '\n' : ''}`;
    },
    ['1 0\n', `100000 99999\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2} ${i % 2}`).join('\n')}\n`],
    '0-1 BFS: push 0-cost neighbours to the front of a deque, 1-cost ones to the back'),
  P('dag-path-count', 'Counting Routes', 'hard', ['dp', 'graphs', 'topological-sort'],
    'A directed graph has edges only from smaller to larger numbers (so it has no cycles). Count the different paths from node 1 to node n, **modulo 1 000 000 007**.',
    ['First line: n m. Then m lines: u v (with u < v).', 'The number of paths mod 10^9 + 7.', '2 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5'],
    [['4 5\n1 2\n1 3\n2 4\n3 4\n2 3\n', '3\n', '1-2-4, 1-3-4, 1-2-3-4.']],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const out = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) out[t[2 + 2 * i]].push(t[3 + 2 * i]);
      const ways = new Array(n + 1).fill(0);
      ways[1] = 1;
      for (let u = 1; u <= n; u++) if (ways[u]) for (const v of out[u]) ways[v] = (ways[v] + ways[u]) % M;
      return `${ways[n]}\n`;
    },
    (r) => {
      const n = int(r, 2, 400);
      const m = int(r, 0, 1500);
      return `${n} ${m}\n${Array.from({ length: m }, () => {
        const a = int(r, 1, n - 1);
        return `${a} ${int(r, a + 1, n)}`;
      }).join('\n')}${m ? '\n' : ''}`;
    },
    ['2 0\n', '2 3\n1 2\n1 2\n1 2\n', `100000 199998\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2}\n${i + 1} ${i + 2}`).join('\n')}\n`],
    'process nodes in increasing order; ways[v] += ways[u] along every edge'),

  // ============================================================ WEEKLY RESERVE · EASY (4)
  P('length-of-last-word', 'Length of the Last Word', 'easy', ['strings'],
    'A line has words separated by spaces (there may be extra spaces anywhere). Print the length of the **last** word.',
    ['One line with at least one word (letters).', 'A single integer.', '1 ≤ length ≤ 10^5'],
    [['Hello World\n', '5\n'], ['   fly me   to   the moon  \n', '4\n']],
    (inp) => `${lines(inp)[0].trim().split(/ +/).at(-1).length}\n`,
    (r) => `${Array.from({ length: int(r, 1, 300) }, () => word(r, int(r, 1, 9), 'abcXYZ')).join(' '.repeat(int(r, 1, 3)))}${' '.repeat(int(r, 0, 3))}\n`,
    ['a\n', `${'x'.repeat(100000)}\n`],
    'skip trailing spaces, then count letters backwards', WEEKLY),
  P('reverse-vowels', 'Reverse the Vowels', 'easy', ['two-pointers', 'strings'],
    'Reverse the order of only the **vowels** (a, e, i, o, u in either case) in the string; everything else stays put.',
    ['One line: a string of letters.', 'The new string.', '1 ≤ length ≤ 10^5'],
    [['hello\n', 'holle\n'], ['CodeBattle\n', 'CedaBettlo\n']],
    (inp) => {
      const s = [...inp.trim()];
      const idx = s.map((c, i) => ('aeiouAEIOU'.includes(c) ? i : -1)).filter((i) => i >= 0);
      const vow = idx.map((i) => s[i]).reverse();
      idx.forEach((i, k) => (s[i] = vow[k]));
      return `${s.join('')}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), 'aeiouAEbcdXYZ')}\n`,
    ['x\n', 'aA\n'],
    'two pointers from both ends that stop at vowels', WEEKLY),
  P('pangram', 'Pangram', 'easy', ['strings', 'hashing'],
    'A **pangram** uses every letter of the English alphabet at least once (case doesn\'t matter). Is the line a pangram? Print `YES` or `NO`.',
    ['One line of text.', 'YES or NO', '1 ≤ length ≤ 10^5'],
    [['The quick brown fox jumps over the lazy dog\n', 'YES\n'], ['Hello world\n', 'NO\n']],
    (inp) => `${new Set((lines(inp)[0].toLowerCase().match(/[a-z]/g) ?? [])).size === 26 ? 'YES' : 'NO'}\n`,
    (r) => `${word(r, int(r, 20, 400), 'abcdefghijklmnopqrstuvwxyABCDEFGHIJKLMNOPQRSTUVWXYZ ,'.concat(r() < 0.5 ? 'z' : ''))}\n`.replace(/^ /, 'q'),
    ['a\n', 'AbCdEfGhIjKlMnOpQrStUvWxYz\n'],
    'collect the lowercase letters in a set', WEEKLY),
  P('excel-column-number', 'Spreadsheet Column Number', 'easy', ['math', 'strings'],
    'Spreadsheet columns are labelled A, B, …, Z, AA, AB, …, AZ, BA, …. Convert a label to its column number (A = 1, Z = 26, AA = 27).',
    ['One line: the label (uppercase).', 'The column number.', '1 ≤ length ≤ 7'],
    [['A\n', '1\n'], ['AB\n', '28\n'], ['ZY\n', '701\n']],
    (inp) => `${[...inp.trim()].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0)}\n`,
    (r) => `${word(r, int(r, 1, 7), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')}\n`,
    ['ZZZZZZZ\n', 'Z\n'],
    'base 26, but the digits run from 1 to 26', WEEKLY),

  // ============================================================ WEEKLY RESERVE · MEDIUM (8)
  P('excel-column-title', 'Spreadsheet Column Label', 'medium', ['math', 'strings'],
    'Convert a column number to its spreadsheet label (1 = A, 26 = Z, 27 = AA, 28 = AB, 701 = ZY).',
    ['One integer n.', 'The label.', '1 ≤ n ≤ 10^9'],
    [['28\n', 'AB\n'], ['701\n', 'ZY\n']],
    (inp) => {
      let n = nums(inp)[0];
      let s = '';
      while (n > 0) {
        n--;
        s = String.fromCharCode(65 + (n % 26)) + s;
        n = Math.floor(n / 26);
      }
      return `${s}\n`;
    },
    (r) => `${int(r, 1, 1e9)}\n`,
    ['1\n', '26\n', '27\n', '1000000000\n', '702\n'],
    'subtract 1 before each "digit" because there is no zero letter', WEEKLY),
  P('min-subarray-sum', 'Shortest Subarray Reaching a Target', 'medium', ['sliding-window'],
    'All values are positive. Find the length of the **shortest** contiguous subarray whose sum is **at least s**, or 0 if none exists.',
    ['First line: n s. Second line: n positive integers.', 'A single integer.', '1 ≤ n ≤ 10^5, 1 ≤ a_i ≤ 10^4, 1 ≤ s ≤ 10^9'],
    [['6 7\n2 3 1 2 4 3\n', '2\n', '[4, 3].'], ['3 100\n1 2 3\n', '0\n']],
    (inp) => {
      const t = nums(inp);
      const [n, s] = t;
      let best = Infinity;
      let sum = 0;
      for (let l = 0, rr = 0; rr < n; rr++) {
        sum += t[2 + rr];
        while (sum >= s) {
          best = Math.min(best, rr - l + 1);
          sum -= t[2 + l++];
        }
      }
      return `${best === Infinity ? 0 : best}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n} ${int(r, 1, 20000)}\n${arr(r, n, 1, 100).join(' ')}\n`;
    },
    ['1 1\n1\n', `100000 1000000000\n${Array(100000).fill(10000).join(' ')}\n`],
    'sliding window: extend right, then shrink left while the sum is still enough', WEEKLY),
  P('next-permutation', 'Next Permutation', 'medium', ['arrays', 'two-pointers'],
    'Rearrange the list into the **next** permutation in lexicographic order. If it is already the largest, print the smallest one (sorted ascending). Values may repeat.',
    ['First line: n. Second line: n integers.', 'The next permutation.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^9'],
    [['3\n1 2 3\n', '1 3 2\n'], ['3\n3 2 1\n', '1 2 3\n'], ['3\n1 1 5\n', '1 5 1\n']],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      let i = a.length - 2;
      while (i >= 0 && a[i] >= a[i + 1]) i--;
      if (i >= 0) {
        let j = a.length - 1;
        while (a[j] <= a[i]) j--;
        [a[i], a[j]] = [a[j], a[i]];
      }
      for (let l = i + 1, rr = a.length - 1; l < rr; l++, rr--) [a[l], a[rr]] = [a[rr], a[l]];
      return `${a.join(' ')}\n`;
    },
    (r) => {
      const n = int(r, 1, 2000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 3 : 1e9).join(' ')}\n`;
    },
    ['1\n5\n', `100000\n${Array.from({ length: 100000 }, (_, i) => 100000 - i).join(' ')}\n`],
    'find the last ascent, swap with the next larger value to its right, reverse the tail', WEEKLY),
  P('string-to-integer', 'String to Integer', 'medium', ['strings', 'parsing'],
    'Parse an integer like this: skip leading spaces, read an optional + or −, then read digits until the first non-digit. If no digits were read the result is 0. Clamp the result to the 32-bit range [−2147483648, 2147483647].',
    ['One line (it may start with spaces).', 'The parsed integer.', '1 ≤ length ≤ 200'],
    [['   -42\n', '-42\n'], ['4193 with words\n', '4193\n'], ['words 987\n', '0\n'], ['-91283472332\n', '-2147483648\n']],
    (inp) => {
      const s = lines(inp)[0];
      const m = s.match(/^ *([+-]?)(\d+)/);
      if (!m) return '0\n';
      let v = BigInt(m[2]) * (m[1] === '-' ? -1n : 1n);
      if (v > 2147483647n) v = 2147483647n;
      if (v < -2147483648n) v = -2147483648n;
      return `${v}\n`;
    },
    (r) => `${' '.repeat(int(r, 0, 3))}${['', '+', '-', '+-'][int(r, 0, 3)]}${r() < 0.85 ? Array.from({ length: int(r, 1, 14) }, () => int(r, 0, 9)).join('') : ''}${r() < 0.5 ? word(r, int(r, 1, 5), 'ab 1.') : ''}\n`,
    ['+\n', '00000000000012345678\n', '2147483648\n', '-2147483649\n', '  +0 123\n'],
    'scan character by character; clamp at the end (or as soon as it overflows)', WEEKLY),
  P('happy-number', 'Happy Number', 'medium', ['math', 'hashing', 'cycle-detection'],
    'Repeatedly replace a number by the **sum of the squares of its digits**. If this eventually reaches 1 the number is **happy**; otherwise it loops forever. Print `YES` if n is happy and `NO` otherwise.',
    ['One integer n.', 'YES or NO', '1 ≤ n ≤ 10^9'],
    [['19\n', 'YES\n', '19 → 82 → 68 → 100 → 1.'], ['2\n', 'NO\n']],
    (inp) => {
      let n = nums(inp)[0];
      const seen = new Set();
      while (n !== 1 && !seen.has(n)) {
        seen.add(n);
        n = [...String(n)].reduce((s, d) => s + d * d, 0);
      }
      return `${n === 1 ? 'YES' : 'NO'}\n`;
    },
    (r) => `${int(r, 1, 1e9)}\n`,
    ['1\n', '7\n', '1000000000\n', '999999999\n'],
    'remember the numbers seen (or use fast/slow pointers) to detect the loop', WEEKLY),
  P('count-and-say', 'Count and Say', 'medium', ['strings', 'simulation'],
    'The sequence starts with `1`. Each next term **describes** the previous one: `1` → "one 1" → `11` → "two 1s" → `21` → `1211` → `111221` …. Print the n-th term.',
    ['One integer n.', 'The n-th term.', '1 ≤ n ≤ 30'],
    [['1\n', '1\n'], ['5\n', '111221\n']],
    (inp) => {
      let s = '1';
      for (let k = 1; k < nums(inp)[0]; k++) s = s.replace(/(\d)\1*/g, (run) => `${run.length}${run[0]}`);
      return `${s}\n`;
    },
    (r) => `${int(r, 1, 30)}\n`,
    ['30\n', '2\n'],
    'describe runs of equal digits: count, then digit', WEEKLY),
  P('boats-to-save-people', 'Rescue Boats', 'medium', ['greedy', 'two-pointers', 'sorting'],
    'Each boat carries **at most two** people whose total weight is at most the limit. Every person weighs at most the limit. What is the **fewest boats** needed to carry everyone?',
    ['First line: n limit. Second line: n weights.', 'A single integer.', '1 ≤ n ≤ 10^5, 1 ≤ weight ≤ limit ≤ 3·10^4'],
    [['4 5\n3 5 3 4\n', '4\n'], ['4 3\n3 2 2 1\n', '3\n']],
    (inp) => {
      const t = nums(inp);
      const [n, lim] = t;
      const w = t.slice(2, 2 + n).sort((a, b) => a - b);
      let boats = 0;
      for (let l = 0, rr = n - 1; l <= rr; rr--) {
        if (w[l] + w[rr] <= lim) l++;
        boats++;
      }
      return `${boats}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      const lim = int(r, 1, 100);
      return `${n} ${lim}\n${arr(r, n, 1, lim).join(' ')}\n`;
    },
    ['1 1\n1\n', `100000 30000\n${Array.from({ length: 100000 }, (_, i) => (i % 30000) + 1).join(' ')}\n`],
    'sort; pair the heaviest remaining person with the lightest if they fit', WEEKLY),
  P('h-index', 'Researcher Score', 'medium', ['sorting'],
    'A researcher\'s **h-index** is the largest h such that at least h of their papers have h or more citations each. Compute it.',
    ['First line: n. Second line: n citation counts.', 'A single integer.', '1 ≤ n ≤ 10^5, 0 ≤ c ≤ 10^9'],
    [['5\n3 0 6 1 5\n', '3\n'], ['3\n1 3 1\n', '1\n']],
    (inp) => {
      const t = nums(inp);
      const c = t.slice(1, t[0] + 1).sort((a, b) => b - a);
      let h = 0;
      while (h < c.length && c[h] >= h + 1) h++;
      return `${h}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 50 : 1e9).join(' ')}\n`;
    },
    ['1\n0\n', `100000\n${Array(100000).fill(1000000000).join(' ')}\n`],
    'sort descending and find the last position i with c[i] ≥ i + 1', WEEKLY),

  // ============================================================ WEEKLY RESERVE · HARD (4)
  P('median-two-sorted', 'Median of Two Sorted Lists', 'hard', ['binary-search', 'divide-and-conquer'],
    'Two sorted lists are given. Print the **median** of all their values combined, with exactly one digit after the decimal point (the average of the two middle values when the total count is even). An O(log(n + m)) solution exists.',
    ['First line: n m. Second line: n sorted integers (may be empty). Third line: m sorted integers (may be empty).', 'The median with one decimal, e.g. 2.0 or -2.5', '0 ≤ n, m ≤ 10^5, 1 ≤ n + m, |values| ≤ 10^9'],
    [['2 1\n1 3\n2\n', '2.0\n'], ['2 2\n1 2\n3 4\n', '2.5\n']],
    (inp) => {
      const L = lines(inp);
      const [n, m] = L[0].trim().split(/\s+/).map(Number);
      const a = n ? L[1].trim().split(/\s+/).map(Number) : [];
      const b = m ? L[2].trim().split(/\s+/).map(Number) : [];
      const all = [...a, ...b].sort((x, y) => x - y);
      const k = all.length;
      const med = k % 2 ? all[(k - 1) / 2] : (all[k / 2 - 1] + all[k / 2]) / 2;
      return `${med.toFixed(1)}\n`;
    },
    (r) => {
      const n = int(r, 0, 2000);
      const m = int(r, n ? 0 : 1, 2000);
      const s = (k) => arr(r, k, -1e9, 1e9).sort((x, y) => x - y).join(' ');
      return `${n} ${m}\n${s(n)}\n${s(m)}\n`;
    },
    ['1 0\n-7\n\n', '0 2\n\n-3 -2\n', `100000 1\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n1000000000\n`],
    'binary search a partition of the shorter list', WEEKLY),
  P('maximal-square', 'Largest Square of Ones', 'hard', ['dp', 'matrix'],
    'In a grid of 0s and 1s, find the **area of the largest square** containing only 1s.',
    ['First line: r c. Then r lines of c characters (0 or 1).', 'The area.', '1 ≤ r, c ≤ 500'],
    [['4 5\n10100\n10111\n11111\n10010\n', '4\n']],
    (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      let prev = new Int32Array(C + 1);
      let best = 0;
      for (let i = 1; i <= R; i++) {
        const cur = new Int32Array(C + 1);
        for (let j = 1; j <= C; j++) if (L[i][j - 1] === '1') {
          cur[j] = Math.min(prev[j], cur[j - 1], prev[j - 1]) + 1;
          if (cur[j] > best) best = cur[j];
        }
        prev = cur;
      }
      return `${best * best}\n`;
    },
    (r) => {
      const R = int(r, 1, 50);
      const C = int(r, 1, 50);
      const p = r() * 0.4 + 0.55;
      return `${R} ${C}\n${Array.from({ length: R }, () => Array.from({ length: C }, () => (r() < p ? 1 : 0)).join('')).join('\n')}\n`;
    },
    ['1 1\n0\n', `500 500\n${Array(500).fill('1'.repeat(500)).join('\n')}\n`],
    'dp[i][j] = 1 + min(up, left, up-left) for each 1 cell', WEEKLY),
  P('swim-rising-water', 'Rising Water', 'hard', ['graphs', 'dijkstra', 'binary-search', 'union-find'],
    'An n × n grid of elevations is flooding: at time t you can swim through any cell with elevation ≤ t (moving up/down/left/right, instantly). What is the **earliest time** you can get from the top-left to the bottom-right corner?',
    ['First line: n. Then n lines with n elevations.', 'The earliest time.', '1 ≤ n ≤ 200, 0 ≤ elevation ≤ 10^6'],
    [['2\n0 2\n1 3\n', '3\n'], ['3\n0 1 2\n9 9 3\n6 5 4\n', '4\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const g = t.slice(1, 1 + n * n);
      const best = new Array(n * n).fill(Infinity);
      // Dijkstra on "the highest elevation along the path", bucketed by elevation
      const pq = [[g[0], 0]];
      best[0] = g[0];
      const push = (item) => {
        pq.push(item);
        for (let i = pq.length - 1; i > 0; ) {
          const p = (i - 1) >> 1;
          if (pq[p][0] <= pq[i][0]) break;
          [pq[p], pq[i]] = [pq[i], pq[p]];
          i = p;
        }
      };
      const pop = () => {
        const top = pq[0];
        const last = pq.pop();
        if (pq.length) {
          pq[0] = last;
          for (let i = 0; ; ) {
            const l = 2 * i + 1;
            const rr = l + 1;
            let m = i;
            if (l < pq.length && pq[l][0] < pq[m][0]) m = l;
            if (rr < pq.length && pq[rr][0] < pq[m][0]) m = rr;
            if (m === i) break;
            [pq[m], pq[i]] = [pq[i], pq[m]];
            i = m;
          }
        }
        return top;
      };
      while (pq.length) {
        const [h, cell] = pop();
        if (h > best[cell]) continue;
        if (cell === n * n - 1) return `${h}\n`;
        const x = Math.floor(cell / n);
        const y = cell % n;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          const nc = nx * n + ny;
          const nh = Math.max(h, g[nc]);
          if (nh < best[nc]) {
            best[nc] = nh;
            push([nh, nc]);
          }
        }
      }
      return '-1\n';
    },
    (r) => {
      const n = int(r, 1, 30);
      return `${n}\n${Array.from({ length: n }, () => arr(r, n, 0, 1000).join(' ')).join('\n')}\n`;
    },
    ['1\n5\n', `200\n${Array.from({ length: 200 }, (_, i) => Array.from({ length: 200 }, (_, j) => (i * 200 + j) * 7 % 1000001).join(' ')).join('\n')}\n`],
    'Dijkstra where a path costs its highest elevation (or binary search on t + BFS)', WEEKLY),
  P('min-jumps', 'Fewest Jumps', 'hard', ['greedy', 'bfs'],
    'You start at position 1, and the value at each position is the **maximum** jump length from there. Print the **fewest jumps** needed to reach the last position, or -1 if it cannot be reached.',
    ['First line: n. Second line: n non-negative integers.', 'A single integer.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^5'],
    [['5\n2 3 1 1 4\n', '2\n'], ['4\n1 0 1 1\n', '-1\n'], ['1\n0\n', '0\n']],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      let jumps = 0;
      let end = 0;
      let far = 0;
      for (let i = 0; i < n - 1; i++) {
        far = Math.max(far, i + t[1 + i]);
        if (i === end) {
          if (far <= i) return '-1\n';
          jumps++;
          end = far;
          if (end >= n - 1) break;
        }
      }
      return `${jumps}\n`;
    },
    (r) => {
      const n = int(r, 1, 3000);
      return `${n}\n${arr(r, n, 0, r() < 0.5 ? 3 : 10).join(' ')}\n`;
    },
    [`100000\n${Array(100000).fill(1).join(' ')}\n`, '2\n0 5\n'],
    'greedy BFS by layers: the furthest reach of the current jump becomes the next boundary', WEEKLY),
];
