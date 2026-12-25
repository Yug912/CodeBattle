/** Batch 6: 40 problems (24 Practice + 16 weekly reserve). Original wording; verified by scripts/verify-problems.js. */
import { P, WEEKLY, M, int, arr, nums, lines, word, shuffle, listLine } from './kit.js';

const charCount = (s) => {
  const c = new Map();
  for (const ch of s) c.set(ch, (c.get(ch) ?? 0) + 1);
  return c;
};

export const BATCH6_PROBLEMS = [
  // ---------------------------------------------------------------- PRACTICE · EASY
  P('array-sum', 'Add Them Up', 'easy', ['warmup', 'arrays'], 'Print the sum of **n** integers.',
    ['First line: n. Second line: n integers.', 'The sum.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9 (use 64-bit integers)'],
    ['5\n1 2 3 4 5\n'],
    (inp) => { const t = nums(inp); let s = 0; for (let i = 1; i <= t[0]; i++) s += t[i]; return `${s}\n`; },
    (r) => listLine(r, int(r, 1, 3000), -1e9, 1e9),
    [`100000\n${Array(100000).fill(1000000000).join(' ')}\n`], 'add everything into a 64-bit accumulator'),
  P('count-occurrences', 'Count the Occurrences', 'easy', ['arrays'], 'How many times does the value **x** appear in the list?',
    ['First line: n x. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5, |values| ≤ 10^9'],
    ['6 3\n3 1 3 3 2 4\n'],
    (inp) => { const t = nums(inp); return `${t.slice(2, 2 + t[0]).filter((v) => v === t[1]).length}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 5)}\n${arr(r, n, 0, 5).join(' ')}\n`; },
    ['1 7\n8\n'], 'one pass with a counter'),
  P('reverse-array', 'Reverse the List', 'easy', ['arrays'], 'Print the list in reverse order.',
    ['First line: n. Second line: n integers.', 'The reversed list.', '1 ≤ n ≤ 10^5'],
    ['4\n1 2 3 4\n'],
    (inp) => { const t = nums(inp); return `${t.slice(1, t[0] + 1).reverse().join(' ')}\n`; },
    (r) => listLine(r, int(r, 1, 3000), -1e9, 1e9), ['1\n5\n'], 'swap from both ends, or print backwards'),
  P('is-sorted', 'Is It Sorted?', 'easy', ['arrays'], 'Is the list in **non-decreasing** order? Print `YES` or `NO`.',
    ['First line: n. Second line: n integers.', 'YES or NO', '1 ≤ n ≤ 10^5'],
    ['4\n1 2 2 5\n', '3\n3 1 2\n'],
    (inp) => { const t = nums(inp); for (let i = 2; i <= t[0]; i++) if (t[i] < t[i - 1]) return 'NO\n'; return 'YES\n'; },
    (r) => { const n = int(r, 1, 3000); const a = arr(r, n, 0, 9); if (r() < 0.5) a.sort((x, y) => x - y); return `${n}\n${a.join(' ')}\n`; },
    ['1\n0\n'], 'compare each value with the previous one'),
  P('swap-case', 'Swap the Case', 'easy', ['strings'], 'Turn every uppercase letter into lowercase and every lowercase letter into uppercase. Other characters stay the same.',
    ['One line of text.', 'The converted line.', '1 ≤ length ≤ 10^5'],
    ['Hello World 123!\n'],
    (inp) => `${lines(inp)[0].replace(/[a-zA-Z]/g, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))}\n`,
    (r) => `${word(r, int(r, 1, 2000), 'abcXYZ 12!?')}\n`.replace(/^ /, 'q'), ['a\n'], 'check each letter\'s case'),
  P('title-case', 'Title Case', 'easy', ['strings'], 'In every run of letters, make the first letter uppercase and the rest lowercase (`heLLo-wORLD` → `Hello-World`). Other characters stay the same.',
    ['One line of text.', 'The converted line.', '1 ≤ length ≤ 10^5'],
    ['the QUICK brown-fox\n'],
    (inp) => `${lines(inp)[0].replace(/[A-Za-z]+/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())}\n`,
    (r) => `${word(r, int(r, 1, 2000), 'abcXYZ -1')}\n`.replace(/^ /, 'q'), ['a\n', 'A1b\n'], 'track whether the previous character was a letter'),
  P('triangle-type', 'What Kind of Triangle?', 'easy', ['math', 'warmup'],
    'Given three side lengths, print `Invalid` if they cannot form a triangle (some side is at least the sum of the other two); otherwise `Equilateral`, `Isosceles` or `Scalene`.',
    ['One line: a b c.', 'The triangle type.', '1 ≤ a, b, c ≤ 10^9'],
    ['3 3 3\n', '3 4 4\n', '3 4 5\n', '1 2 3\n'],
    (inp) => {
      const [a, b, c] = nums(inp).sort((x, y) => x - y);
      if (a + b <= c) return 'Invalid\n';
      return `${a === c ? 'Equilateral' : a === b || b === c ? 'Isosceles' : 'Scalene'}\n`;
    },
    (r) => (r() < 0.3 ? `${int(r, 1, 5)} ${int(r, 1, 5)} ${int(r, 1, 5)}\n` : `${int(r, 1, 1e9)} ${int(r, 1, 1e9)} ${int(r, 1, 1e9)}\n`),
    ['1000000000 1000000000 1\n', '5 5 10\n'], 'sort the sides; valid when the two smaller ones add up to more than the largest'),
  P('digital-root', 'Digital Root', 'easy', ['math'], 'Repeatedly replace the number by the sum of its digits until one digit remains. The number can be huge.',
    ['One line: a non-negative integer with up to 10^5 digits.', 'A single digit.', '—'],
    ['38\n', '0\n'],
    (inp) => { const s = [...inp.trim()].reduce((n, d) => n + Number(d), 0); return `${s === 0 ? 0 : 1 + ((s - 1) % 9)}\n`; },
    (r) => `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 2000) }, () => int(r, 0, 9)).join('')}\n`,
    [`${'9'.repeat(100000)}\n`], 'the answer is 1 + (n − 1) mod 9 for n > 0'),

  // ---------------------------------------------------------------- PRACTICE · MEDIUM
  P('pairs-with-difference', 'Pairs With a Given Difference', 'medium', ['hashing'], 'Count pairs of positions i < j with **|a_i − a_j| = k**.',
    ['First line: n k. Second line: n integers.', 'The number of pairs.', '1 ≤ n ≤ 10^5, 0 ≤ k ≤ 10^9, |a_i| ≤ 10^9'],
    ['5 2\n1 5 3 4 2\n', '4 0\n1 1 1 2\n'],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const c = charCount(t.slice(2, 2 + n));
      let ans = 0;
      for (const [v, x] of c) ans += k === 0 ? (x * (x - 1)) / 2 : x * (c.get(v + k) ?? 0);
      return `${ans}\n`;
    },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 5)}\n${arr(r, n, 0, 20).join(' ')}\n`; },
    [`100000 0\n${Array(100000).fill(7).join(' ')}\n`], 'count each value; pair v with v + k'),
  P('longest-k-distinct', 'Longest Substring With K Distinct Letters', 'medium', ['sliding-window', 'hashing'], 'Find the length of the longest substring that contains **at most k distinct** letters.',
    ['First line: k. Second line: a lowercase string.', 'A single integer.', '1 ≤ k ≤ 26, 1 ≤ length ≤ 10^5'],
    ['2\neceba\n'],
    (inp) => {
      const L = lines(inp);
      const k = Number(L[0]);
      const s = L[1].trim();
      const c = new Map();
      let best = 0;
      for (let l = 0, rr = 0; rr < s.length; rr++) {
        c.set(s[rr], (c.get(s[rr]) ?? 0) + 1);
        while (c.size > k) { const x = c.get(s[l]) - 1; if (x) c.set(s[l], x); else c.delete(s[l]); l++; }
        best = Math.max(best, rr - l + 1);
      }
      return `${best}\n`;
    },
    (r) => `${int(r, 1, 4)}\n${word(r, int(r, 1, 3000), 'abcdef')}\n`, ['26\nabc\n', `1\n${'ab'.repeat(50000)}\n`],
    'sliding window with letter counts'),
  P('first-missing-positive', 'First Missing Positive', 'medium', ['arrays', 'hashing'], 'Find the **smallest positive integer** that does not appear in the list. (An O(n)-time, O(1)-extra-memory solution exists.)',
    ['First line: n. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['3\n1 2 0\n', '4\n3 4 -1 1\n'],
    (inp) => { const t = nums(inp); const s = new Set(t.slice(1, t[0] + 1)); let k = 1; while (s.has(k)) k++; return `${k}\n`; },
    (r) => listLine(r, int(r, 1, 3000), -5, 40), [`100000\n${Array.from({ length: 100000 }, (_, i) => i + 1).join(' ')}\n`],
    'put each value v in slot v − 1 by swapping, then find the first wrong slot'),
  P('find-duplicate', 'Find the Repeated Number', 'medium', ['two-pointers', 'cycle-detection'],
    'The list has n + 1 numbers, each between 1 and n. **Exactly one value** appears more than once (possibly many times). Find it.',
    ['First line: n. Second line: n + 1 integers.', 'The repeated value.', '1 ≤ n ≤ 10^5'],
    ['4\n1 3 4 2 2\n', '4\n3 1 3 4 2\n'],
    (inp) => { const t = nums(inp); const seen = new Set(); for (let i = 1; i <= t[0] + 1; i++) { if (seen.has(t[i])) return `${t[i]}\n`; seen.add(t[i]); } return '\n'; },
    (r) => {
      const n = int(r, 1, 2000);
      const dup = int(r, 1, n);
      const others = shuffle(r, Array.from({ length: n }, (_, i) => i + 1).filter((v) => v !== dup));
      const copies = int(r, 2, Math.min(5, n + 1));
      const vals = shuffle(r, [...Array(copies).fill(dup), ...others.slice(0, n + 1 - copies)]);
      return `${n}\n${vals.join(' ')}\n`;
    },
    ['1\n1 1\n'], "Floyd's cycle detection on i → a[i]"),
  P('rotate-matrix', 'Rotate the Image', 'medium', ['matrix'], 'Rotate an **n × n** matrix by 90 degrees **clockwise**.',
    ['First line: n. Then n lines with n integers.', 'The rotated matrix.', '1 ≤ n ≤ 300'],
    ['3\n1 2 3\n4 5 6\n7 8 9\n'],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const out = [];
      for (let i = 0; i < n; i++) out.push(Array.from({ length: n }, (_, j) => t[1 + (n - 1 - j) * n + i]).join(' '));
      return `${out.join('\n')}\n`;
    },
    (r) => { const n = int(r, 1, 25); return `${n}\n${Array.from({ length: n }, () => arr(r, n, -99, 99).join(' ')).join('\n')}\n`; },
    ['1\n5\n'], 'transpose, then reverse every row'),
  P('sort-by-frequency', 'Sort Characters by Frequency', 'medium', ['hashing', 'sorting'], 'Rearrange the string so characters appear in order of **decreasing frequency**; equal frequencies go in alphabetical order. Equal characters stay together.',
    ['One line: a lowercase string.', 'The rearranged string.', '1 ≤ length ≤ 10^5'],
    ['tree\n', 'cccaaa\n'],
    (inp) => { const c = charCount(inp.trim()); return `${[...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([ch, x]) => ch.repeat(x)).join('')}\n`; },
    (r) => `${word(r, int(r, 1, 3000), 'abcdefg')}\n`, ['z\n'], 'count, then sort the letters by (−count, letter)'),
  P('triangle-path', 'Triangle Path', 'medium', ['dp'], 'Walk from the top of a number triangle to the bottom, each step moving to one of the two numbers directly below. Print the **minimum total**.',
    ['First line: n. Then n lines; line i has i integers.', 'The minimum path sum.', '1 ≤ n ≤ 1000, |values| ≤ 10^4'],
    ['4\n2\n3 4\n6 5 7\n4 1 8 3\n'],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const rows = [];
      let p = 1;
      for (let i = 1; i <= n; i++) { rows.push(t.slice(p, p + i)); p += i; }
      let dp = rows[n - 1].slice();
      for (let i = n - 2; i >= 0; i--) dp = rows[i].map((v, j) => v + Math.min(dp[j], dp[j + 1]));
      return `${dp[0]}\n`;
    },
    (r) => { const n = int(r, 1, 60); return `${n}\n${Array.from({ length: n }, (_, i) => arr(r, i + 1, -100, 100).join(' ')).join('\n')}\n`; },
    ['1\n-5\n', `1000\n${Array.from({ length: 1000 }, (_, i) => Array.from({ length: i + 1 }, (_, j) => ((i * 31 + j * 17) % 201) - 100).join(' ')).join('\n')}\n`],
    'bottom-up: each cell adds the smaller of its two children'),
  P('count-palindromic-substrings', 'Count Palindromic Substrings', 'medium', ['strings', 'dp'], 'Count the substrings that are palindromes. Substrings at different positions count separately even if they are equal.',
    ['One line: a lowercase string.', 'The count.', '1 ≤ length ≤ 1000'],
    ['abc\n', 'aaa\n'],
    (inp) => {
      const s = inp.trim();
      let c = 0;
      for (let ctr = 0; ctr < 2 * s.length - 1; ctr++) {
        let l = Math.floor(ctr / 2);
        let rr = l + (ctr % 2);
        while (l >= 0 && rr < s.length && s[l] === s[rr]) { c++; l--; rr++; }
      }
      return `${c}\n`;
    },
    (r) => `${word(r, int(r, 1, 400), 'ab'.concat(r() < 0.5 ? 'c' : ''))}\n`, [`${'a'.repeat(1000)}\n`], 'expand around every centre'),
  P('stock-cooldown', 'Trading With a Cooldown', 'medium', ['dp'], 'You may buy and sell a stock many times (holding at most one share), but after **selling** you must wait one day before buying again. Print the maximum profit.',
    ['First line: n. Second line: n prices.', 'The maximum profit.', '1 ≤ n ≤ 10^5, 0 ≤ price ≤ 10^4'],
    ['5\n1 2 3 0 2\n'],
    (inp) => {
      const t = nums(inp);
      let hold = -Infinity;
      let sold = 0;
      let rest = 0;
      for (let i = 1; i <= t[0]; i++) [hold, sold, rest] = [Math.max(hold, rest - t[i]), hold + t[i], Math.max(rest, sold)];
      return `${Math.max(sold, rest)}\n`;
    },
    (r) => listLine(r, int(r, 1, 3000), 0, 1e4), ['1\n5\n'], 'three states: holding, just sold, resting'),
  P('search-2d-matrix', 'Search a Sorted Grid', 'medium', ['binary-search', 'matrix'], 'Each row of the grid is sorted, and each row starts after the previous row ends. For each query, print `YES` if the value is in the grid and `NO` otherwise.',
    ['First line: r c. Then r lines with c integers. Then q, then q values.', 'q lines.', '1 ≤ r, c ≤ 300, 1 ≤ q ≤ 10^5'],
    ['3 4\n1 3 5 7\n10 11 16 20\n23 30 34 60\n2\n3\n13\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const s = new Set(t.slice(2, 2 + R * C));
      const q = t[2 + R * C];
      return `${t.slice(3 + R * C, 3 + R * C + q).map((x) => (s.has(x) ? 'YES' : 'NO')).join('\n')}\n`;
    },
    (r) => {
      const R = int(r, 1, 20);
      const C = int(r, 1, 20);
      const vals = [...new Set(arr(r, R * C * 2, -1e4, 1e4))].sort((a, b) => a - b).slice(0, R * C);
      while (vals.length < R * C) vals.push(vals.length ? vals.at(-1) + 1 : 0);
      const q = int(r, 1, 300);
      return `${R} ${C}\n${Array.from({ length: R }, (_, i) => vals.slice(i * C, i * C + C).join(' ')).join('\n')}\n${q}\n${Array.from({ length: q }, () => (r() < 0.5 ? vals[int(r, 0, vals.length - 1)] : int(r, -1e4, 1e4))).join('\n')}\n`;
    },
    ['1 1\n5\n1\n5\n'], 'treat the grid as one sorted list of r·c values and binary search'),

  // ---------------------------------------------------------------- PRACTICE · HARD
  P('stock-k-transactions', 'Trading With K Transactions', 'hard', ['dp'], 'Buy and sell a stock with **at most k** complete transactions (holding at most one share at a time). Print the maximum profit.',
    ['First line: n k. Second line: n prices.', 'The maximum profit.', '1 ≤ n ≤ 1000, 0 ≤ k ≤ 100, 0 ≤ price ≤ 10^4'],
    ['3 2\n2 4 1\n', '6 2\n3 2 6 5 0 3\n'],
    (inp) => {
      const t = nums(inp);
      const [n, k] = t;
      const buy = new Array(k + 1).fill(-Infinity);
      const sell = new Array(k + 1).fill(0);
      for (let i = 0; i < n; i++) {
        const p = t[2 + i];
        for (let j = 1; j <= k; j++) { buy[j] = Math.max(buy[j], sell[j - 1] - p); sell[j] = Math.max(sell[j], buy[j] + p); }
      }
      return `${sell[k]}\n`;
    },
    (r) => { const n = int(r, 1, 300); return `${n} ${int(r, 0, 10)}\n${arr(r, n, 0, 1e4).join(' ')}\n`; },
    ['1 5\n7\n', `1000 100\n${Array.from({ length: 1000 }, (_, i) => (i % 2 ? 10000 : 0)).join(' ')}\n`], 'buy[j], sell[j] = best balance with j transactions'),
  P('burst-balloons', 'Burst the Balloons', 'hard', ['dp', 'interval-dp'],
    'Balloons in a row have numbers. Bursting balloon i earns **left × i × right**, where left and right are its current neighbours (missing neighbours count as 1); then the neighbours become adjacent. Burst them all for the maximum total.',
    ['First line: n. Second line: n integers.', 'The maximum total.', '1 ≤ n ≤ 100, 0 ≤ value ≤ 100'],
    ['4\n3 1 5 8\n'],
    (inp) => {
      const t = nums(inp);
      const a = [1, ...t.slice(1, t[0] + 1), 1];
      const n = a.length;
      const dp = Array.from({ length: n }, () => new Array(n).fill(0));
      for (let len = 2; len < n; len++) for (let l = 0; l + len < n; l++) {
        const rr = l + len;
        for (let k = l + 1; k < rr; k++) dp[l][rr] = Math.max(dp[l][rr], dp[l][k] + dp[k][rr] + a[l] * a[k] * a[rr]);
      }
      return `${dp[0][n - 1]}\n`;
    },
    (r) => listLine(r, int(r, 1, 40), 0, 100), [`100\n${Array(100).fill(100).join(' ')}\n`], 'interval DP: choose the LAST balloon to burst in each range'),
  P('palindrome-min-cuts', 'Palindrome Partitioning', 'hard', ['dp', 'strings'], 'Cut the string into pieces that are all palindromes, using as **few cuts** as possible. Print the number of cuts.',
    ['One line: a lowercase string.', 'The minimum number of cuts.', '1 ≤ length ≤ 1000'],
    ['aab\n', 'a\n'],
    (inp) => {
      const s = inp.trim();
      const n = s.length;
      const cut = Array.from({ length: n + 1 }, (_, i) => i - 1);
      for (let c = 0; c < n; c++) {
        for (let l = c, rr = c; l >= 0 && rr < n && s[l] === s[rr]; l--, rr++) cut[rr + 1] = Math.min(cut[rr + 1], cut[l] + 1);
        for (let l = c, rr = c + 1; l >= 0 && rr < n && s[l] === s[rr]; l--, rr++) cut[rr + 1] = Math.min(cut[rr + 1], cut[l] + 1);
      }
      return `${cut[n]}\n`;
    },
    (r) => `${word(r, int(r, 1, 300), 'ab'.concat(r() < 0.5 ? 'c' : ''))}\n`, [`${'ab'.repeat(500)}\n`, `${'a'.repeat(1000)}\n`],
    'cut[i] = fewest cuts for the first i letters; extend palindromes from each centre'),
  P('longest-path-dag', 'Longest Path in a DAG', 'hard', ['dp', 'graphs', 'topological-sort'], 'Edges go from smaller to larger node numbers and have positive weights. Find the **largest total weight** of any path (0 if there are no edges).',
    ['First line: n m. Then m lines: u v w (u < v).', 'The longest path weight.', '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5, 1 ≤ w ≤ 10^6'],
    ['4 4\n1 2 3\n2 4 5\n1 3 2\n3 4 1\n'],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const out = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) out[t[2 + 3 * i]].push([t[3 + 3 * i], t[4 + 3 * i]]);
      const best = new Array(n + 1).fill(0);
      let ans = 0;
      for (let u = 1; u <= n; u++) for (const [v, w] of out[u]) if (best[u] + w > best[v]) { best[v] = best[u] + w; ans = Math.max(ans, best[v]); }
      return `${ans}\n`;
    },
    (r) => { const n = int(r, 2, 400); const m = int(r, 0, 1500); return `${n} ${m}\n${Array.from({ length: m }, () => { const a = int(r, 1, n - 1); return `${a} ${int(r, a + 1, n)} ${int(r, 1, 1e6)}`; }).join('\n')}${m ? '\n' : ''}`; },
    ['1 0\n', `100000 99999\n${Array.from({ length: 99999 }, (_, i) => `${i + 1} ${i + 2} 1000000`).join('\n')}\n`], 'process nodes in increasing order, relaxing outgoing edges'),
  P('bipartite-check', 'Two Teams', 'hard', ['graphs', 'bfs', 'coloring'], 'Can the nodes be split into **two teams** so that every edge connects people from different teams? Print `YES` or `NO`.',
    ['First line: n m. Then m lines: u v.', 'YES or NO', '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5'],
    ['4 4\n1 2\n2 3\n3 4\n4 1\n', '3 3\n1 2\n2 3\n3 1\n'],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const adj = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) { adj[t[2 + 2 * i]].push(t[3 + 2 * i]); adj[t[3 + 2 * i]].push(t[2 + 2 * i]); }
      const col = new Int8Array(n + 1).fill(-1);
      for (let s = 1; s <= n; s++) {
        if (col[s] >= 0) continue;
        col[s] = 0;
        const st = [s];
        while (st.length) { const u = st.pop(); for (const v of adj[u]) { if (col[v] < 0) { col[v] = 1 - col[u]; st.push(v); } else if (col[v] === col[u]) return 'NO\n'; } }
      }
      return 'YES\n';
    },
    (r) => { const n = int(r, 1, 300); const m = int(r, 0, 400); return `${n} ${m}\n${Array.from({ length: m }, () => { const a = int(r, 1, n); const b = r() < 0.85 ? ((a + 2 * int(r, 0, n)) % n) + 1 : int(r, 1, n); return `${a} ${b}`; }).join('\n')}${m ? '\n' : ''}`; },
    ['1 1\n1 1\n', '2 0\n'], 'colour by BFS/DFS; a conflict means NO'),
  P('scc-count', 'Strongly Connected Groups', 'hard', ['graphs', 'scc'], 'In a directed graph, a **strongly connected component** is a maximal set of nodes that can all reach each other. How many are there?',
    ['First line: n m. Then m lines: u v (edge u → v).', 'The number of SCCs.', '1 ≤ n ≤ 10^5, 0 ≤ m ≤ 2·10^5'],
    ['5 5\n1 2\n2 3\n3 1\n3 4\n4 5\n'],
    (inp) => {
      const t = nums(inp);
      const [n, m] = t;
      const g = Array.from({ length: n + 1 }, () => []);
      const rg = Array.from({ length: n + 1 }, () => []);
      for (let i = 0; i < m; i++) { g[t[2 + 2 * i]].push(t[3 + 2 * i]); rg[t[3 + 2 * i]].push(t[2 + 2 * i]); }
      const order = [];
      const seen = new Uint8Array(n + 1);
      for (let s = 1; s <= n; s++) {
        if (seen[s]) continue;
        const st = [[s, 0]];
        seen[s] = 1;
        while (st.length) {
          const top = st.at(-1);
          if (top[1] < g[top[0]].length) { const v = g[top[0]][top[1]++]; if (!seen[v]) { seen[v] = 1; st.push([v, 0]); } } else { order.push(top[0]); st.pop(); }
        }
      }
      const comp = new Uint8Array(n + 1);
      let count = 0;
      for (let i = order.length - 1; i >= 0; i--) {
        const s = order[i];
        if (comp[s]) continue;
        count++;
        comp[s] = 1;
        const st = [s];
        while (st.length) { const u = st.pop(); for (const v of rg[u]) if (!comp[v]) { comp[v] = 1; st.push(v); } }
      }
      return `${count}\n`;
    },
    (r) => { const n = int(r, 1, 400); const m = int(r, 0, 800); return `${n} ${m}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)}`).join('\n')}${m ? '\n' : ''}`; },
    ['1 0\n', `100000 100000\n${Array.from({ length: 100000 }, (_, i) => `${i + 1} ${((i + 1) % 100000) + 1}`).join('\n')}\n`], "Kosaraju (two DFS passes) or Tarjan, iteratively"),

  // ---------------------------------------------------------------- WEEKLY · EASY
  P('vowels-and-consonants', 'Vowels and Consonants', 'easy', ['strings'], 'Count the vowels (a, e, i, o, u) and the consonants (other letters) in a line, ignoring case and non-letters.',
    ['One line of text.', 'Two integers: vowels consonants.', '1 ≤ length ≤ 10^5'],
    ['Hello, World!\n'],
    (inp) => { const s = lines(inp)[0].toLowerCase(); const letters = s.match(/[a-z]/g) ?? []; const v = letters.filter((c) => 'aeiou'.includes(c)).length; return `${v} ${letters.length - v}\n`; },
    (r) => `${word(r, int(r, 1, 2000), 'aeIOxyZ ,.1')}\n`.replace(/^ /, 'q'), ['...\n'], 'classify each letter', WEEKLY),
  P('reverse-each-word', 'Reverse Each Word', 'easy', ['strings'], 'Reverse the letters of every word but keep the words in their order. Words are separated by single spaces.',
    ['One line of words separated by single spaces.', 'The transformed line.', '1 ≤ length ≤ 10^5'],
    ["Let's take CodeBattle contest\n"],
    (inp) => `${lines(inp)[0].split(' ').map((w) => [...w].reverse().join('')).join(' ')}\n`,
    (r) => `${Array.from({ length: int(r, 1, 300) }, () => word(r, int(r, 1, 8), 'abcXYZ\'')).join(' ')}\n`, ['a\n'], 'split on spaces, reverse each piece', WEEKLY),
  P('gcd-of-list', 'GCD of a List', 'easy', ['math'], 'Print the **greatest common divisor** of all the numbers.',
    ['First line: n. Second line: n positive integers.', 'The GCD.', '1 ≤ n ≤ 10^5, 1 ≤ a_i ≤ 10^9'],
    ['3\n12 18 30\n'],
    (inp) => { const t = nums(inp); const g = (a, b) => (b ? g(b, a % b) : a); let x = 0; for (let i = 1; i <= t[0]; i++) x = g(x, t[i]); return `${x}\n`; },
    (r) => { const n = int(r, 1, 2000); const k = int(r, 1, 50); return `${n}\n${arr(r, n, 1, 2e7).map((v) => v * k).join(' ')}\n`; }, ['1\n7\n'], 'gcd(a, b, c) = gcd(gcd(a, b), c)', WEEKLY),
  P('most-frequent-letter', 'Most Frequent Letter', 'easy', ['hashing', 'strings'], 'Print the letter that appears most often. If several tie, print the alphabetically smallest.',
    ['One line: a lowercase string.', 'A single letter.', '1 ≤ length ≤ 10^5'],
    ['banana\n', 'abcabc\n'],
    (inp) => { const c = charCount(inp.trim()); return `${[...c].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0]}\n`; },
    (r) => `${word(r, int(r, 1, 3000), 'abcdef')}\n`, ['z\n'], 'count, then pick the max (ties: smallest letter)', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · MEDIUM
  P('subset-sum-count', 'Counting Subsets', 'medium', ['dp', 'knapsack'], 'How many **subsets** of the list (choosing positions) add up to exactly **t**? Print the count **modulo 1 000 000 007**. The empty subset counts when t = 0.',
    ['First line: n t. Second line: n positive integers.', 'The count mod 10^9 + 7.', '1 ≤ n ≤ 100, 0 ≤ t ≤ 10^4, 1 ≤ a_i ≤ 10^4'],
    ['4 5\n1 2 3 2\n'],
    (inp) => { const t = nums(inp); const [n, T] = t; const dp = new Array(T + 1).fill(0); dp[0] = 1; for (let i = 0; i < n; i++) { const x = t[2 + i]; for (let s = T; s >= x; s--) dp[s] = (dp[s] + dp[s - x]) % M; } return `${dp[T]}\n`; },
    (r) => { const n = int(r, 1, 40); return `${n} ${int(r, 0, 300)}\n${arr(r, n, 1, 30).join(' ')}\n`; },
    ['1 0\n5\n', `100 5000\n${Array(100).fill(100).join(' ')}\n`], 'dp[s] += dp[s − x], looping s downwards', WEEKLY),
  P('longest-mountain', 'Longest Mountain', 'medium', ['two-pointers'], 'A **mountain** is a contiguous part that strictly increases and then strictly decreases, with at least 3 elements. Print the length of the longest one, or 0.',
    ['First line: n. Second line: n integers.', 'A single integer.', '1 ≤ n ≤ 10^5, 0 ≤ a_i ≤ 10^4'],
    ['7\n2 1 4 7 3 2 5\n', '3\n2 2 2\n'],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const n = a.length;
      const up = new Array(n).fill(0);
      const down = new Array(n).fill(0);
      for (let i = 1; i < n; i++) if (a[i] > a[i - 1]) up[i] = up[i - 1] + 1;
      for (let i = n - 2; i >= 0; i--) if (a[i] > a[i + 1]) down[i] = down[i + 1] + 1;
      let best = 0;
      for (let i = 0; i < n; i++) if (up[i] && down[i]) best = Math.max(best, up[i] + down[i] + 1);
      return `${best}\n`;
    },
    (r) => listLine(r, int(r, 1, 3000), 0, 6), ['1\n5\n'], 'for each peak, the climb before it plus the descent after it', WEEKLY),
  P('max-window-sum', 'Best Window', 'medium', ['sliding-window', 'prefix-sums'], 'Find the **largest sum** of k consecutive values.',
    ['First line: n k. Second line: n integers.', 'The maximum window sum.', '1 ≤ k ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['6 3\n1 -2 3 10 -4 7\n'],
    (inp) => { const t = nums(inp); const [n, k] = t; let s = 0; for (let i = 0; i < k; i++) s += t[2 + i]; let best = s; for (let i = k; i < n; i++) { s += t[2 + i] - t[2 + i - k]; best = Math.max(best, s); } return `${best}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 1, n)}\n${arr(r, n, -1e9, 1e9).join(' ')}\n`; }, ['1 1\n-3\n'], 'slide the window: add the new value, drop the old one', WEEKLY),
  P('kth-divisor', 'K-th Divisor', 'medium', ['math'], 'Print the **k-th smallest divisor** of n, or -1 if n has fewer than k divisors.',
    ['One line: n k.', 'The divisor, or -1.', '1 ≤ n ≤ 10^12, 1 ≤ k ≤ 10^4'],
    ['12 3\n', '7 3\n'],
    (inp) => {
      const [n, k] = nums(inp);
      const small = [];
      const big = [];
      for (let d = 1; d * d <= n; d++) if (n % d === 0) { small.push(d); if (d * d !== n) big.push(n / d); }
      const all = [...small, ...big.reverse()];
      return `${all[k - 1] ?? -1}\n`;
    },
    (r) => `${r() < 0.5 ? int(r, 1, 1e6) : int(r, 1, 1e6) * int(r, 1, 1e6)} ${int(r, 1, 30)}\n`, ['1 1\n', '1000000000000 100\n', '999999999989 2\n'],
    'divisors come in pairs (d, n/d) with d ≤ √n', WEEKLY),
  P('valid-sudoku', 'Valid Sudoku', 'medium', ['hashing', 'matrix'], 'A partly filled 9 × 9 Sudoku is valid if no digit repeats in any row, column or 3 × 3 box (empty cells are `.`). It need not be solvable. Print `YES` or `NO`.',
    ['9 lines of 9 characters (1–9 or .).', 'YES or NO', '—'],
    ['53..7....\n6..195...\n.98....6.\n8...6...3\n4..8.3..1\n7...2...6\n.6....28.\n...419..5\n....8..79\n'],
    (inp) => {
      const g = lines(inp).slice(0, 9);
      const seen = new Set();
      for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
        const c = g[i][j];
        if (c === '.') continue;
        for (const key of [`r${i}${c}`, `c${j}${c}`, `b${Math.floor(i / 3)}${Math.floor(j / 3)}${c}`]) { if (seen.has(key)) return 'NO\n'; seen.add(key); }
      }
      return 'YES\n';
    },
    (r) => {
      // start from a valid solved grid, blank most cells, sometimes inject a clash
      const base = Array.from({ length: 9 }, (_, i) => Array.from({ length: 9 }, (_, j) => ((i * 3 + Math.floor(i / 3) + j) % 9) + 1));
      const g = base.map((row) => row.map((v) => (r() < 0.45 ? String(v) : '.')));
      if (r() < 0.5) g[int(r, 0, 8)][int(r, 0, 8)] = String(int(r, 1, 9));
      return `${g.map((row) => row.join('')).join('\n')}\n`;
    },
    ['.........\n.........\n.........\n.........\n.........\n.........\n.........\n.........\n.........\n'], 'remember (row, digit), (column, digit) and (box, digit)', WEEKLY),
  P('evaluate-rpn', 'Reverse Polish Calculator', 'medium', ['stack'], 'Evaluate an expression in **reverse Polish notation** (operands before operators). Operators: + − * /, where / truncates toward zero.',
    ['One line of space-separated tokens.', 'The result.', 'At most 10^4 tokens; every intermediate result has absolute value ≤ 10^15; no division by zero.'],
    ['2 1 + 3 *\n', '4 13 5 / +\n', '10 6 9 3 + -11 * / * 17 + 5 +\n'],
    (inp) => {
      const st = [];
      for (const tok of inp.trim().split(/\s+/)) {
        if (['+', '-', '*', '/'].includes(tok)) {
          const b = st.pop();
          const a = st.pop();
          st.push(tok === '+' ? a + b : tok === '-' ? a - b : tok === '*' ? a * b : Math.trunc(a / b));
        } else st.push(Number(tok));
      }
      return `${st[0]}\n`;
    },
    (r) => {
      const toks = [String(int(r, -50, 50))];
      let depth = 1;
      for (let k = int(r, 0, 30); k > 0; k--) {
        toks.push(String(int(r, -50, 50) || 7));
        depth++;
        if (depth >= 2 && r() < 0.8) { toks.push('+-*/'[int(r, 0, 3)]); depth--; }
      }
      while (depth > 1) { toks.push('+-'[int(r, 0, 1)]); depth--; }
      return `${toks.join(' ')}\n`;
    },
    ['7\n', '-7 2 /\n'], 'a stack: push numbers, apply operators to the top two', WEEKLY),
  P('asteroid-collision', 'Asteroid Collision', 'medium', ['stack', 'simulation'],
    'Asteroids move along a line: positive ones to the right, negative ones to the left, at the same speed. When two meet, the smaller (by absolute size) explodes; equal ones both explode. Print the survivors in order, or `-` if none survive.',
    ['First line: n. Second line: n non-zero integers.', 'The surviving asteroids, or -', '1 ≤ n ≤ 10^5, 1 ≤ |a_i| ≤ 1000'],
    ['3\n5 10 -5\n', '2\n8 -8\n', '4\n-2 -1 1 2\n'],
    (inp) => {
      const t = nums(inp);
      const st = [];
      for (let i = 1; i <= t[0]; i++) {
        let x = t[i];
        while (x < 0 && st.length && st.at(-1) > 0) {
          if (st.at(-1) < -x) { st.pop(); continue; }
          if (st.at(-1) === -x) st.pop();
          x = 0;
        }
        if (x) st.push(x);
      }
      return `${st.length ? st.join(' ') : '-'}\n`;
    },
    (r) => { const n = int(r, 1, 3000); return `${n}\n${Array.from({ length: n }, () => (r() < 0.5 ? 1 : -1) * int(r, 1, 20)).join(' ')}\n`; }, ['1\n-5\n'], 'a stack of survivors; a left-mover fights the right-movers on top', WEEKLY),
  P('remove-k-digits', 'Remove K Digits', 'medium', ['greedy', 'monotonic-stack'], 'Remove exactly **k** digits from the number to make it as **small** as possible. Print the result without leading zeros (or `0`).',
    ['First line: the number (up to 10^5 digits). Second line: k.', 'The smallest result.', '0 ≤ k ≤ number of digits'],
    ['1432219\n3\n', '10200\n1\n', '10\n2\n'],
    (inp) => {
      const L = lines(inp);
      const s = L[0].trim();
      let k = Number(L[1]);
      const st = [];
      for (const d of s) { while (k && st.length && st.at(-1) > d) { st.pop(); k--; } st.push(d); }
      while (k--) st.pop();
      return `${st.join('').replace(/^0+/, '') || '0'}\n`;
    },
    (r) => { const s = `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 2000) }, () => int(r, 0, 9)).join('')}`; return `${s}\n${int(r, 0, s.length)}\n`; },
    ['9\n0\n', `${'9'.repeat(100000)}\n50000\n`], 'keep an increasing stack of digits; pop larger digits while you still may remove', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · HARD
  P('basic-calculator', 'Basic Calculator', 'hard', ['stack', 'parsing'],
    'Evaluate an expression with non-negative integers, `+`, `-`, parentheses and spaces. A `-` may also be unary (at the start or right after `(`).',
    ['One line: the expression.', 'Its value.', 'Length ≤ 10^5; all intermediate values fit in 64 bits.'],
    ['1 + 1\n', ' 2-1 + 2 \n', '(1+(4+5+2)-3)+(6+8)\n', '-(2 - (3 + 4))\n'],
    (inp) => {
      const s = lines(inp)[0];
      let total = 0;
      let num = 0;
      let sign = 1;
      const st = [];
      for (const c of s) {
        if (c >= '0' && c <= '9') num = num * 10 + (c.charCodeAt(0) - 48);
        else if (c === '+' || c === '-') { total += sign * num; num = 0; sign = c === '+' ? 1 : -1; }
        else if (c === '(') { st.push(total, sign); total = 0; sign = 1; }
        else if (c === ')') { total += sign * num; num = 0; const sg = st.pop(); total = st.pop() + sg * total; }
      }
      return `${total + sign * num}\n`;
    },
    (r) => {
      const expr = (d) => {
        const parts = [];
        for (let k = int(r, 1, 4); k > 0; k--) {
          const term = d < 3 && r() < 0.3 ? `(${expr(d + 1)})` : String(int(r, 0, 1000));
          parts.push(parts.length ? `${r() < 0.5 ? ' + ' : '-'}${term}` : `${r() < 0.2 ? '-' : ''}${term}`);
        }
        return parts.join('');
      };
      return `${expr(0)}\n`;
    },
    ['0\n', `${Array(20000).fill('1').join('+')}\n`], 'keep a running total and sign; push (total, sign) at "(", pop at ")"', WEEKLY),
  P('count-smaller-after', 'Count Smaller Numbers After Self', 'hard', ['fenwick-tree', 'merge-sort'], 'For each element, count how many elements **to its right** are strictly smaller.',
    ['First line: n. Second line: n integers.', 'n counts on one line.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^9'],
    ['4\n5 2 6 1\n'],
    (inp) => {
      const t = nums(inp);
      const a = t.slice(1, t[0] + 1);
      const vals = [...new Set(a)].sort((x, y) => x - y);
      const rank = new Map(vals.map((v, i) => [v, i + 1]));
      const bit = new Int32Array(vals.length + 1);
      const res = new Array(a.length);
      for (let i = a.length - 1; i >= 0; i--) {
        const rk = rank.get(a[i]);
        let s = 0;
        for (let j = rk - 1; j > 0; j -= j & -j) s += bit[j];
        res[i] = s;
        for (let j = rk; j <= vals.length; j += j & -j) bit[j]++;
      }
      return `${res.join(' ')}\n`;
    },
    (r) => listLine(r, int(r, 1, 3000), -1e9, 1e9), [`100000\n${Array.from({ length: 100000 }, (_, i) => 100000 - i).join(' ')}\n`], 'go right to left with a Fenwick tree over value ranks', WEEKLY),
  P('shortest-palindrome', 'Shortest Palindrome', 'hard', ['strings', 'kmp'], 'Add as few characters as possible **in front** of the string to make it a palindrome. Print the resulting palindrome.',
    ['One line: a lowercase string.', 'The shortest palindrome.', '1 ≤ length ≤ 10^5'],
    ['aacecaaa\n', 'abcd\n'],
    (inp) => {
      const s = inp.trim();
      const t = `${s}#${[...s].reverse().join('')}`;
      const f = new Int32Array(t.length);
      for (let i = 1, k = 0; i < t.length; i++) { while (k && t[i] !== t[k]) k = f[k - 1]; if (t[i] === t[k]) k++; f[i] = k; }
      return `${[...s.slice(f[t.length - 1])].reverse().join('')}${s}\n`;
    },
    (r) => `${word(r, int(r, 1, 3000), 'ab')}\n`, ['a\n', `${'a'.repeat(50000)}b${'a'.repeat(49999)}\n`], 'the longest palindromic prefix = KMP failure value of s + "#" + reverse(s)', WEEKLY),
  P('max-points-on-line', 'Most Points on a Line', 'hard', ['geometry', 'hashing', 'math'], 'Given points on a plane (duplicates allowed), find the **largest number of points** lying on one straight line.',
    ['First line: n. Then n lines: x y.', 'A single integer.', '1 ≤ n ≤ 300, |x|, |y| ≤ 10^4'],
    ['3\n1 1\n2 2\n3 3\n', '6\n1 1\n3 2\n5 3\n4 1\n2 3\n1 4\n'],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const pts = Array.from({ length: n }, (_, i) => [t[1 + 2 * i], t[2 + 2 * i]]);
      const g = (a, b) => (b ? g(b, a % b) : Math.abs(a));
      let best = 1;
      for (let i = 0; i < n; i++) {
        const c = new Map();
        let same = 0;
        let local = 0;
        for (let j = i + 1; j < n; j++) {
          let dx = pts[j][0] - pts[i][0];
          let dy = pts[j][1] - pts[i][1];
          if (!dx && !dy) { same++; continue; }
          const d = g(dx, dy);
          dx /= d;
          dy /= d;
          if (dx < 0 || (dx === 0 && dy < 0)) { dx = -dx; dy = -dy; }
          const key = `${dx},${dy}`;
          c.set(key, (c.get(key) ?? 0) + 1);
          local = Math.max(local, c.get(key));
        }
        best = Math.max(best, local + same + 1);
      }
      return `${best}\n`;
    },
    (r) => { const n = int(r, 1, 120); return `${n}\n${Array.from({ length: n }, () => (r() < 0.5 ? (() => { const k = int(r, -20, 20); return `${k} ${2 * k + 1}`; })() : `${int(r, -10, 10)} ${int(r, -10, 10)}`)).join('\n')}\n`; },
    ['1\n0 0\n', '2\n5 5\n5 5\n', `300\n${Array.from({ length: 300 }, (_, i) => `${i - 150} ${(i - 150) * 3}`).join('\n')}\n`], 'for each point, group the others by reduced direction (dx, dy)', WEEKLY),
];
