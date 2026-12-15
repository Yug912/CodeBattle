/** Batch 8: the last 40 of the "200 more" (24 Practice + 16 weekly reserve). Original wording; verified by scripts/verify-problems.js. */
import { P, WEEKLY, M, int, arr, nums, lines, word, shuffle, listLine, heap, mulmod } from './kit.js';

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
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const gridText = (rows) => rows.map((r) => r.join('')).join('\n');

export const BATCH8_PROBLEMS = [
  // ---------------------------------------------------------------- PRACTICE · EASY
  P('fibonacci-64', 'Fibonacci Number', 'easy', ['math', 'dp'], 'Print **F(n)**, where F(0) = 0, F(1) = 1 and F(n) = F(n−1) + F(n−2). It fits in a signed 64-bit integer.',
    ['One integer n.', 'F(n)', '0 ≤ n ≤ 90'],
    ['10\n', '90\n'],
    (inp) => { const n = nums(inp)[0]; let a = 0n; let b = 1n; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; return `${a}\n`; },
    (r) => `${int(r, 0, 90)}\n`, ['0\n', '1\n'], 'iterate with two variables (64-bit!)'),
  P('big-addition', 'Adding Huge Numbers', 'easy', ['strings', 'math'], 'Add two non-negative integers with up to 100 000 digits each.',
    ['Two lines: a and b (no leading zeros unless the number is 0).', 'a + b', 'Up to 10^5 digits each.'],
    ['123\n989\n'],
    (inp) => { const [a, b] = lines(inp).map((x) => x.trim()); return `${(BigInt(a) + BigInt(b)).toString()}\n`; },
    (r) => { const num = () => `${int(r, 1, 9)}${Array.from({ length: int(r, 0, 500) }, () => int(r, 0, 9)).join('')}`; return `${num()}\n${num()}\n`; },
    [`${'9'.repeat(100000)}\n1\n`, '0\n0\n'], 'add digit by digit from the right, carrying'),
  P('longest-word', 'Longest Word', 'easy', ['strings'], 'Words are separated by single spaces. Print the **longest** word (the first one if several tie).',
    ['One line of words.', 'The longest word.', '1 ≤ length ≤ 10^5'],
    ['I love competitive programming\n'],
    (inp) => { let best = ''; for (const w of lines(inp)[0].split(' ')) if (w.length > best.length) best = w; return `${best}\n`; },
    (r) => `${Array.from({ length: int(r, 1, 300) }, () => word(r, int(r, 1, 9), 'abcXYZ')).join(' ')}\n`, ['a\n', 'ab cd\n'], 'track the longest so far; only replace on strictly longer'),
  P('hamming-distance', 'Hamming Distance', 'easy', ['bit-manipulation'], 'In how many bit positions do x and y differ?',
    ['One line: x y.', 'A single integer.', '0 ≤ x, y ≤ 10^18 (64-bit)'],
    ['1 4\n', '3 1\n'],
    (inp) => { const [x, y] = inp.trim().split(/\s+/).map(BigInt); return `${[...(x ^ y).toString(2)].filter((c) => c === '1').length}\n`; },
    (r) => `${BigInt(int(r, 0, 1e9)) * BigInt(int(r, 0, 1e9))} ${BigInt(int(r, 0, 1e9)) * BigInt(int(r, 0, 1e9))}\n`, ['0 0\n', '0 1000000000000000000\n'], 'popcount(x XOR y)'),
  P('armstrong-number', 'Narcissistic Number', 'easy', ['math'], 'A number with k digits is **narcissistic** if the sum of each digit raised to the power k equals the number itself (153 = 1³ + 5³ + 3³). Print `YES` or `NO`.',
    ['One integer n.', 'YES or NO', '1 ≤ n ≤ 10^18'],
    ['153\n', '154\n'],
    (inp) => { const s = inp.trim(); const k = BigInt(s.length); return `${[...s].reduce((a, d) => a + BigInt(d) ** k, 0n) === BigInt(s) ? 'YES' : 'NO'}\n`; },
    (r) => `${[153, 370, 371, 407, 1634, 8208, 9474, 54748, 92727, 548834][int(r, 0, 9)] + (r() < 0.5 ? 0 : int(r, 1, 9))}\n`, ['1\n', '4679307774\n', '1000000000000000000\n'], 'digit powers with 64-bit (or big) integers', ),
  P('sum-of-divisors', 'Sum of Divisors', 'easy', ['math'], 'Print the sum of **all** positive divisors of n (including 1 and n).',
    ['One integer n.', 'The sum.', '1 ≤ n ≤ 10^12'],
    ['12\n', '1\n'],
    (inp) => { const n = nums(inp)[0]; let s = 0; for (let d = 1; d * d <= n; d++) if (n % d === 0) { s += d; if (d * d !== n) s += n / d; } return `${s}\n`; },
    (r) => `${r() < 0.5 ? int(r, 1, 1e6) : int(r, 1, 1e6) * int(r, 1, 1e6)}\n`, ['999999999989\n', '963761198400\n'], 'divisors come in pairs up to √n'),
  P('nth-prime', 'The N-th Prime', 'easy', ['math', 'sieve'], 'Print the **n-th prime** number (the 1st is 2).',
    ['One integer n.', 'The n-th prime.', '1 ≤ n ≤ 10^5'],
    ['1\n', '10\n'],
    (inp) => {
      const n = nums(inp)[0];
      const N = 1300000;
      const comp = new Uint8Array(N + 1);
      let c = 0;
      for (let i = 2; i <= N; i++) {
        if (comp[i]) continue;
        if (++c === n) return `${i}\n`;
        for (let j = i * i; j <= N; j += i) comp[j] = 1;
      }
      return '\n';
    },
    (r) => `${int(r, 1, 100000)}\n`, ['100000\n', '2\n'], 'sieve up to about 1.3 million'),
  P('pivot-index', 'Balance Point', 'easy', ['prefix-sums'], 'Find the leftmost position (1-based) where the sum of everything to its left equals the sum of everything to its right (empty sides sum to 0). Print -1 if there is none.',
    ['First line: n. Second line: n integers.', 'The position, or -1.', '1 ≤ n ≤ 10^5, |a_i| ≤ 10^4'],
    ['6\n1 7 3 6 5 6\n', '3\n1 2 3\n', '3\n2 1 -1\n'],
    (inp) => { const t = nums(inp); const a = t.slice(1, t[0] + 1); const total = a.reduce((x, y) => x + y, 0); let left = 0; for (let i = 0; i < a.length; i++) { if (left === total - left - a[i]) return `${i + 1}\n`; left += a[i]; } return '-1\n'; },
    (r) => listLine(r, int(r, 1, 3000), -3, 3), ['1\n0\n'], 'left sum vs total − left − current'),

  // ---------------------------------------------------------------- PRACTICE · MEDIUM
  P('total-set-bits', 'Counting All the 1 Bits', 'medium', ['bit-manipulation', 'math'], 'Count the **total number of 1 bits** in the binary representations of all numbers from 1 to n.',
    ['One integer n.', 'The total.', '1 ≤ n ≤ 10^15'],
    ['3\n', '17\n'],
    (inp) => {
      const n = BigInt(inp.trim());
      let total = 0n;
      for (let b = 0n; 1n << b <= n; b++) {
        const cycle = 1n << (b + 1n);
        const half = 1n << b;
        total += ((n + 1n) / cycle) * half;
        const rem = (n + 1n) % cycle - half;
        if (rem > 0n) total += rem;
      }
      return `${total}\n`;
    },
    (r) => `${r() < 0.5 ? int(r, 1, 1e6) : int(r, 1, 1e6) * int(r, 1, 1e9)}\n`, ['1\n', '1000000000000000\n'], 'per bit position, ones repeat in blocks of 2^b inside cycles of 2^(b+1)'),
  P('decode-string', 'Decode the String', 'medium', ['stack', 'strings'], 'Expand `k[text]` into text repeated k times; brackets can be nested. For example `3[a2[c]]` → `accaccacc`.',
    ['One line: the encoded string (lowercase letters, digits, brackets).', 'The decoded string.', 'The decoded length is at most 10^5.'],
    ['3[a]2[bc]\n', '3[a2[c]]\n', '2[abc]3[cd]ef\n'],
    (inp) => {
      const st = [];
      let cur = '';
      let k = 0;
      for (const ch of inp.trim()) {
        if (ch >= '0' && ch <= '9') k = k * 10 + Number(ch);
        else if (ch === '[') { st.push([cur, k]); cur = ''; k = 0; }
        else if (ch === ']') { const [prev, times] = st.pop(); cur = prev + cur.repeat(times); }
        else cur += ch;
      }
      return `${cur}\n`;
    },
    (r) => {
      const gen = (d) => Array.from({ length: int(r, 1, 3) }, () => (d < 3 && r() < 0.4 ? `${int(r, 1, 4)}[${gen(d + 1)}]` : word(r, int(r, 1, 3), 'abc'))).join('');
      return `${gen(0)}\n`;
    },
    ['abc\n', '100[1000[a]]\n'], 'a stack of (text so far, repeat count)'),
  P('simplify-path', 'Simplify the Path', 'medium', ['stack', 'strings'], 'Simplify an absolute Unix-style path: `.` means the current folder, `..` the parent (staying at the root if already there), and repeated slashes count as one. The result starts with `/`, has no trailing slash (except the root itself).',
    ['One line: the path.', 'The simplified path.', '1 ≤ length ≤ 3000'],
    ['/home/\n', '/../\n', '/home//foo/\n', '/a/./b/../../c/\n'],
    (inp) => {
      const st = [];
      for (const part of inp.trim().split('/')) {
        if (!part || part === '.') continue;
        if (part === '..') st.pop();
        else st.push(part);
      }
      return `/${st.join('/')}\n`;
    },
    (r) => `/${Array.from({ length: int(r, 1, 30) }, () => ['..', '.', '', word(r, int(r, 1, 4), 'abc'), word(r, int(r, 1, 4), 'abc')][int(r, 0, 4)]).join('/')}${r() < 0.5 ? '/' : ''}\n`,
    ['/\n', '/...\n'], 'split on "/" and use a stack of folder names'),
  P('min-add-parentheses', 'Fix the Brackets', 'medium', ['greedy', 'stack'], 'Insert the **fewest** brackets (`(` or `)`) anywhere so the string becomes balanced.',
    ['One line: a string of ( and ).', 'A single integer.', '1 ≤ length ≤ 10^5'],
    ['())\n', '(((\n', '()))((\n'],
    (inp) => { let open = 0; let add = 0; for (const c of inp.trim()) { if (c === '(') open++; else if (open) open--; else add++; } return `${add + open}\n`; },
    (r) => `${word(r, int(r, 1, 3000), '()')}\n`, ['()\n', `${')'.repeat(100000)}\n`], 'count unmatched ) on the way and leftover ( at the end'),
  P('score-of-parentheses', 'Bracket Score', 'medium', ['stack', 'big-integers'], 'Score a balanced bracket string: `()` scores 1, `AB` scores A + B, and `(A)` scores 2·A. Scores can be huge.',
    ['One line: a balanced string of ( and ).', 'The score.', '2 ≤ length ≤ 10^4, nesting depth ≤ 200'],
    ['()\n', '(())\n', '()()\n', '(()(()))\n'],
    (inp) => {
      const s = inp.trim();
      let depth = 0n;
      let total = 0n;
      for (let i = 0; i < s.length; i++) {
        if (s[i] === '(') depth++;
        else { depth--; if (s[i - 1] === '(') total += 1n << depth; }
      }
      return `${total}\n`;
    },
    (r) => {
      const gen = (d) => Array.from({ length: int(r, 1, 3) }, () => (d < 40 && r() < 0.5 ? `(${gen(d + 1)})` : '()')).join('');
      return `${gen(0)}\n`;
    },
    [`${'('.repeat(200)}${')'.repeat(200)}\n`], 'each innermost "()" at depth d contributes 2^d'),
  P('game-of-life', 'Game of Life', 'medium', ['matrix', 'simulation'], 'Compute one step of Conway\'s Game of Life: a live cell (1) survives with 2 or 3 live neighbours (out of 8); a dead cell (0) becomes alive with exactly 3. Cells outside the grid are dead.',
    ['First line: r c. Then r lines of c characters (0 or 1).', 'The next generation.', '1 ≤ r, c ≤ 300'],
    ['4 3\n010\n001\n111\n000\n'],
    (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      const g = L.slice(1, R + 1);
      const out = [];
      for (let i = 0; i < R; i++) {
        let row = '';
        for (let j = 0; j < C; j++) {
          let n = 0;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if ((dx || dy) && g[i + dx]?.[j + dy] === '1') n++;
          row += (g[i][j] === '1' ? n === 2 || n === 3 : n === 3) ? '1' : '0';
        }
        out.push(row);
      }
      return `${out.join('\n')}\n`;
    },
    (r) => { const R = int(r, 1, 30); const C = int(r, 1, 30); return `${R} ${C}\n${Array.from({ length: R }, () => Array.from({ length: C }, () => (r() < 0.35 ? 1 : 0)).join('')).join('\n')}\n`; },
    ['1 1\n1\n'], 'count the 8 neighbours from the OLD grid'),
  P('longest-word-chain', 'Longest Word Chain', 'medium', ['dp', 'hashing', 'strings'], 'A word chain grows by **inserting exactly one letter** anywhere into the previous word (`a` → `ba` → `bda` → `bdca`). Using the given words, what is the longest possible chain?',
    ['First line: n. Second line: n words (lowercase).', 'The longest chain length.', '1 ≤ n ≤ 1000, word length ≤ 16'],
    ['6\na b ba bca bda bdca\n'],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      const ws = [...new Set(t.slice(1, Number(t[0]) + 1))].sort((a, b) => a.length - b.length);
      const best = new Map();
      let ans = 0;
      for (const w of ws) {
        let b = 1;
        for (let i = 0; i < w.length; i++) b = Math.max(b, (best.get(w.slice(0, i) + w.slice(i + 1)) ?? 0) + 1);
        best.set(w, b);
        ans = Math.max(ans, b);
      }
      return `${ans}\n`;
    },
    (r) => { const n = int(r, 1, 300); return `${n}\n${Array.from({ length: n }, () => word(r, int(r, 1, 5), 'ab')).join(' ')}\n`; }, ['1\nabc\n'], 'sort by length; best(w) = 1 + max over w with one letter removed'),
  P('combination-sum-ordered', 'Ordered Sums', 'medium', ['dp'], 'Using the given distinct positive numbers as many times as you like, how many **ordered** sequences add up to the target? (1+2 and 2+1 are different.) Print the count **modulo 1 000 000 007**.',
    ['First line: n target. Second line: n distinct positive integers.', 'The count mod 10^9 + 7.', '1 ≤ n ≤ 100, 1 ≤ target ≤ 10^4, 1 ≤ values ≤ 10^4'],
    ['3 4\n1 2 3\n'],
    (inp) => { const t = nums(inp); const [n, T] = t; const a = t.slice(2, 2 + n); const dp = new Array(T + 1).fill(0); dp[0] = 1; for (let v = 1; v <= T; v++) for (const x of a) if (x <= v) dp[v] = (dp[v] + dp[v - x]) % M; return `${dp[T]}\n`; },
    (r) => { const n = int(r, 1, 10); const vals = [...new Set(arr(r, n, 1, 30))]; return `${vals.length} ${int(r, 1, 1000)}\n${vals.join(' ')}\n`; },
    ['1 7\n2\n', `100 10000\n${Array.from({ length: 100 }, (_, i) => i + 1).join(' ')}\n`], 'loop the TARGET outside and the numbers inside (unlike coin change)'),
  P('integer-break', 'Integer Break', 'medium', ['math', 'greedy'], 'Split n into **at least two** positive integers so that their **product** is as large as possible. Print that product **modulo 1 000 000 007**.',
    ['One integer n.', 'The maximum product mod 10^9 + 7.', '2 ≤ n ≤ 10^5'],
    ['2\n', '10\n'],
    (inp) => {
      const n = nums(inp)[0];
      if (n === 2) return '1\n';
      if (n === 3) return '2\n';
      const q = Math.floor(n / 3);
      const rem = n % 3;
      const ans = rem === 0 ? powmod(3, q) : rem === 1 ? mulmod(powmod(3, q - 1), 4) : mulmod(powmod(3, q), 2);
      return `${ans}\n`;
    },
    (r) => `${int(r, 2, 100000)}\n`, ['3\n', '4\n', '100000\n'], 'use as many 3s as possible (never leave a 1)'),
  P('nice-subarrays', 'Subarrays With K Odd Numbers', 'medium', ['prefix-sums', 'hashing'], 'Count the contiguous subarrays containing **exactly k odd numbers**.',
    ['First line: n k. Second line: n integers.', 'The count.', '1 ≤ n ≤ 10^5, 0 ≤ k ≤ n, 0 ≤ a_i ≤ 10^9'],
    ['5 3\n1 1 2 1 1\n', '3 1\n2 4 6\n'],
    (inp) => { const t = nums(inp); const [n, k] = t; const seen = new Map([[0, 1]]); let odd = 0; let c = 0; for (let i = 0; i < n; i++) { odd += t[2 + i] % 2; c += seen.get(odd - k) ?? 0; seen.set(odd, (seen.get(odd) ?? 0) + 1); } return `${c}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n} ${int(r, 0, 5)}\n${arr(r, n, 0, 9).join(' ')}\n`; }, [`100000 0\n${Array(100000).fill(2).join(' ')}\n`], 'prefix counts of odd numbers in a map'),

  // ---------------------------------------------------------------- PRACTICE · HARD
  P('string-period', 'Smallest Period', 'hard', ['strings', 'kmp'], 'The **period** of a string is the smallest p ≥ 1 such that s[i] = s[i + p] wherever both exist (so `abcabcab` has period 3). Find it.',
    ['One line: a lowercase string.', 'The smallest period.', '1 ≤ length ≤ 10^6'],
    ['abcabcab\n', 'aaaa\n', 'abcd\n'],
    (inp) => { const s = inp.trim(); const f = new Int32Array(s.length); for (let i = 1, k = 0; i < s.length; i++) { while (k && s[i] !== s[k]) k = f[k - 1]; if (s[i] === s[k]) k++; f[i] = k; } return `${s.length - f[s.length - 1]}\n`; },
    (r) => { const base = word(r, int(r, 1, 6), 'ab'); return `${base.repeat(int(r, 1, 300)).slice(0, int(r, 1, 1800))}${r() < 0.3 ? 'c' : ''}\n`; },
    [`${'ab'.repeat(500000)}\n`, 'z\n'], 'period = n − (longest proper border), via the KMP failure function'),
  P('cheapest-flight', 'Cheapest Flight With Few Stops', 'hard', ['graphs', 'bellman-ford', 'dp'], 'Find the cheapest price from city src to city dst using **at most k stops** (k + 1 flights), or -1 if impossible. Flights are one-way.',
    ['First line: n m k src dst. Then m lines: u v price.', 'The cheapest price, or -1.', '1 ≤ n ≤ 100, 0 ≤ m ≤ 5000, 0 ≤ k < n, 1 ≤ price ≤ 10^4'],
    ['4 5 1 1 4\n1 2 100\n2 3 100\n2 4 600\n3 4 200\n3 1 100\n', '3 3 0 1 3\n1 2 100\n2 3 100\n1 3 500\n'],
    (inp) => {
      const t = nums(inp);
      const [n, m, k, src, dst] = t;
      let dist = new Array(n + 1).fill(Infinity);
      dist[src] = 0;
      for (let step = 0; step <= k; step++) {
        const next = dist.slice();
        for (let i = 0; i < m; i++) { const [u, v, w] = [t[5 + 3 * i], t[6 + 3 * i], t[7 + 3 * i]]; if (dist[u] + w < next[v]) next[v] = dist[u] + w; }
        dist = next;
      }
      return `${dist[dst] === Infinity ? -1 : dist[dst]}\n`;
    },
    (r) => { const n = int(r, 2, 40); const m = int(r, 0, 200); return `${n} ${m} ${int(r, 0, n - 1)} ${int(r, 1, n)} ${int(r, 1, n)}\n${Array.from({ length: m }, () => `${int(r, 1, n)} ${int(r, 1, n)} ${int(r, 1, 1e4)}`).join('\n')}${m ? '\n' : ''}`; },
    ['1 0 0 1 1\n'], 'Bellman-Ford limited to k + 1 rounds, relaxing from a COPY of last round'),
  P('interleaving-strings', 'Interleaving Strings', 'hard', ['dp', 'strings'], 'Can s3 be formed by **interleaving** s1 and s2 (keeping each one\'s letter order)? Print `YES` or `NO`.',
    ['Three lines: s1, s2, s3 (lowercase; s1 or s2 may be empty).', 'YES or NO', '0 ≤ |s1|, |s2| ≤ 1000'],
    ['aabcc\ndbbca\naadbbcbcac\n', 'aabcc\ndbbca\naadbbbaccc\n'],
    (inp) => {
      const [a, b, c] = lines(inp).map((x) => x.trim());
      if (a.length + b.length !== c.length) return 'NO\n';
      const dp = new Uint8Array(b.length + 1);
      for (let i = 0; i <= a.length; i++) for (let j = 0; j <= b.length; j++) {
        if (i === 0 && j === 0) dp[0] = 1;
        else dp[j] = (i > 0 && dp[j] && a[i - 1] === c[i + j - 1]) || (j > 0 && dp[j - 1] && b[j - 1] === c[i + j - 1]) ? 1 : 0;
      }
      return `${dp[b.length] ? 'YES' : 'NO'}\n`;
    },
    (r) => {
      const a = word(r, int(r, 0, 120), 'ab');
      const b = word(r, int(r, 0, 120), 'ab');
      let i = 0;
      let j = 0;
      let c = '';
      while (i < a.length || j < b.length) c += (j >= b.length || (i < a.length && r() < 0.5)) ? a[i++] : b[j++];
      if (r() < 0.4 && c.length) { const k = int(r, 0, c.length - 1); c = c.slice(0, k) + (c[k] === 'a' ? 'b' : 'a') + c.slice(k + 1); }
      return `${a}\n${b}\n${c}\n`;
    },
    ['\n\n\n', `${'a'.repeat(1000)}\n${'a'.repeat(1000)}\n${'a'.repeat(2000)}\n`], 'dp[i][j] = can the first i of s1 and j of s2 form the first i + j of s3'),
  P('distinct-subsequences', 'Distinct Subsequences', 'hard', ['dp', 'strings'], 'In how many ways can t be obtained as a **subsequence** of s (choosing different positions)? Print the count **modulo 1 000 000 007**.',
    ['Two lines: s and t (lowercase).', 'The count mod 10^9 + 7.', '1 ≤ |s|, |t| ≤ 1000'],
    ['rabbbit\nrabbit\n', 'babgbag\nbag\n'],
    (inp) => {
      const [s, t] = lines(inp).map((x) => x.trim());
      const dp = new Array(t.length + 1).fill(0);
      dp[0] = 1;
      for (const ch of s) for (let j = t.length; j >= 1; j--) if (t[j - 1] === ch) dp[j] = (dp[j] + dp[j - 1]) % M;
      return `${dp[t.length]}\n`;
    },
    (r) => `${word(r, int(r, 1, 300), 'ab')}\n${word(r, int(r, 1, 8), 'ab')}\n`, [`${'a'.repeat(1000)}\n${'a'.repeat(500)}\n`, 'a\nb\n'], 'dp[j] += dp[j−1] when s letter matches t[j], iterating j downwards'),
  P('egg-drop', 'Egg Drop', 'hard', ['dp', 'math'], 'With **k** identical eggs and a building of **n** floors, find the minimum number of drops that guarantees finding the highest safe floor in the worst case.',
    ['One line: k n.', 'The minimum number of drops.', '1 ≤ k ≤ 100, 1 ≤ n ≤ 10^9'],
    ['1 2\n', '2 6\n', '3 14\n'],
    (inp) => {
      const [k, n] = nums(inp);
      if (k === 1) return `${n}\n`;
      const f = new Array(k + 1).fill(0); // floors coverable with m moves and j eggs
      let m = 0;
      while (f[k] < n) { m++; for (let j = k; j >= 1; j--) f[j] = Math.min(n, f[j] + f[j - 1] + 1); }
      return `${m}\n`;
    },
    (r) => `${int(r, 1, 6)} ${int(r, 1, r() < 0.5 ? 1000 : 1e9)}\n`, ['1 1000000000\n', '100 1000000000\n', '2 1000000000\n'], 'flip it: with m moves and j eggs you can cover f(m, j) = f(m−1, j−1) + f(m−1, j) + 1 floors'),
  P('islands-over-time', 'Islands Appearing', 'hard', ['union-find', 'grid'], 'An r × c map starts as all water. Each operation turns one cell into land (it may already be land). After every operation, print the number of islands (4-directionally connected land).',
    ['First line: r c q. Then q lines: x y (1-based).', 'q lines.', '1 ≤ r, c ≤ 1000, 1 ≤ q ≤ 10^5'],
    ['3 3 4\n1 1\n1 2\n2 3\n3 2\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C, q] = t;
      const parent = new Int32Array(R * C).fill(-1);
      const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
      let islands = 0;
      const out = [];
      for (let i = 0; i < q; i++) {
        const x = t[3 + 2 * i] - 1;
        const y = t[4 + 2 * i] - 1;
        const id = x * C + y;
        if (parent[id] === -1) {
          parent[id] = id;
          islands++;
          for (const [dx, dy] of DIRS) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= R || ny >= C || parent[nx * C + ny] === -1) continue;
            const a = find(id);
            const b = find(nx * C + ny);
            if (a !== b) { parent[a] = b; islands--; }
          }
        }
        out.push(islands);
      }
      return `${out.join('\n')}\n`;
    },
    (r) => { const R = int(r, 1, 30); const C = int(r, 1, 30); const q = int(r, 1, 600); return `${R} ${C} ${q}\n${Array.from({ length: q }, () => `${int(r, 1, R)} ${int(r, 1, C)}`).join('\n')}\n`; },
    [`1000 1000 100000\n${Array.from({ length: 100000 }, (_, i) => `${(i % 1000) + 1} ${Math.floor(i / 1000) * 2 + 1}`).join('\n')}\n`], 'union-find over cells, adding land one cell at a time'),

  // ---------------------------------------------------------------- WEEKLY · EASY
  P('detect-capital', 'Correct Capitals', 'easy', ['strings'], 'A word uses capitals correctly if it is all uppercase, all lowercase, or only its first letter is uppercase. Print `YES` or `NO`.',
    ['One word (letters).', 'YES or NO', '1 ≤ length ≤ 100'],
    ['USA\n', 'leetcode\n', 'Google\n', 'FlaG\n'],
    (inp) => { const w = inp.trim(); return `${/^[A-Z]+$|^[a-z]+$|^[A-Z][a-z]+$/.test(w) ? 'YES' : 'NO'}\n`; },
    (r) => `${word(r, int(r, 1, 10), r() < 0.5 ? 'abc' : 'abcABC')}\n`, ['a\n', 'A\n'], 'check the three allowed shapes', WEEKLY),
  P('repeated-pattern', 'Repeated Pattern', 'easy', ['strings'], 'Can the string be built by **repeating** one of its substrings at least twice (`abab` = `ab` × 2)? Print `YES` or `NO`.',
    ['One line: a lowercase string.', 'YES or NO', '1 ≤ length ≤ 10^5'],
    ['abab\n', 'aba\n', 'abcabcabcabc\n'],
    (inp) => { const s = inp.trim(); return `${(s + s).slice(1, -1).includes(s) ? 'YES' : 'NO'}\n`; },
    (r) => { const b = word(r, int(r, 1, 5), 'ab'); return `${r() < 0.6 ? b.repeat(int(r, 1, 50)) : word(r, int(r, 1, 200), 'ab')}\n`; }, ['a\n', `${'ab'.repeat(50000)}\n`], 's is repetitive exactly when s occurs inside (s + s) without its first and last letter', WEEKLY),
  P('jewels-and-stones', 'Jewels and Stones', 'easy', ['hashing'], 'The first line lists which letter types are **jewels**. How many of the stones in the second line are jewels? (Case-sensitive.)',
    ['Two lines: jewels and stones (letters).', 'A single integer.', '1 ≤ lengths ≤ 10^5'],
    ['aA\naAAbbbb\n'],
    (inp) => { const [j, s] = lines(inp).map((x) => x.trim()); const set = new Set(j); return `${[...s].filter((c) => set.has(c)).length}\n`; },
    (r) => `${word(r, int(r, 1, 6), 'abcABC')}\n${word(r, int(r, 1, 3000), 'abcdABCD')}\n`, ['z\nZ\n'], 'put the jewel types in a set', WEEKLY),
  P('robot-return', 'Back to the Start', 'easy', ['simulation', 'strings'], 'A robot follows moves U, D, L, R (one step each). Does it end where it started? Print `YES` or `NO`.',
    ['One line: the moves.', 'YES or NO', '1 ≤ length ≤ 10^5'],
    ['UD\n', 'LL\n'],
    (inp) => { let x = 0; let y = 0; for (const c of inp.trim()) { if (c === 'U') y++; else if (c === 'D') y--; else if (c === 'L') x--; else x++; } return `${x === 0 && y === 0 ? 'YES' : 'NO'}\n`; },
    (r) => { const half = word(r, int(r, 1, 500), 'UDLR'); return `${r() < 0.5 ? half + [...half].map((c) => ({ U: 'D', D: 'U', L: 'R', R: 'L' })[c]).join('') : half}\n`; }, ['U\n'], 'track x and y', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · MEDIUM
  P('max-chunks', 'Most Chunks to Sort', 'medium', ['arrays', 'greedy'], 'The list is a permutation of 0..n−1. Split it into the **most chunks** such that sorting each chunk separately and joining them gives the sorted list.',
    ['First line: n. Second line: a permutation of 0..n−1.', 'A single integer.', '1 ≤ n ≤ 10^5'],
    ['5\n4 3 2 1 0\n', '5\n1 0 2 3 4\n'],
    (inp) => { const t = nums(inp); let mx = -1; let c = 0; for (let i = 0; i < t[0]; i++) { mx = Math.max(mx, t[1 + i]); if (mx === i) c++; } return `${c}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n}\n${shuffle(r, Array.from({ length: n }, (_, i) => i)).join(' ')}\n`; }, ['1\n0\n', `100000\n${Array.from({ length: 100000 }, (_, i) => i).join(' ')}\n`], 'a chunk can end at i when the max so far equals i', WEEKLY),
  P('battleships', 'Count the Battleships', 'medium', ['matrix'], 'Ships (`X`) are straight horizontal or vertical lines, and no two ships touch side by side. Count the ships.',
    ['First line: r c. Then r lines of c characters (X or .).', 'The number of ships.', '1 ≤ r, c ≤ 500'],
    ['3 4\nX..X\n...X\n...X\n'],
    (inp) => {
      const L = lines(inp);
      const [R, C] = L[0].trim().split(/\s+/).map(Number);
      const g = L.slice(1, R + 1);
      let c = 0;
      // count each ship once: its top-left cell has no X above it and no X to its left
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (g[i][j] === 'X' && (i === 0 || g[i - 1][j] !== 'X') && (j === 0 || g[i][j - 1] !== 'X')) c++;
      return `${c}\n`;
    },
    (r) => {
      const R = int(r, 1, 30);
      const C = int(r, 1, 30);
      const g = Array.from({ length: R }, () => Array(C).fill('.'));
      const free = (x, y) => x >= 0 && y >= 0 && x < R && y < C && g[x][y] === '.' && DIRS.every(([dx, dy]) => g[x + dx]?.[y + dy] !== 'X');
      for (let k = int(r, 0, 20); k > 0; k--) {
        const x = int(r, 0, R - 1);
        const y = int(r, 0, C - 1);
        const horiz = r() < 0.5;
        const len = int(r, 1, 4);
        const cells = Array.from({ length: len }, (_, i) => (horiz ? [x, y + i] : [x + i, y]));
        if (cells.every(([a, b]) => free(a, b))) cells.forEach(([a, b]) => (g[a][b] = 'X'));
      }
      return `${R} ${C}\n${gridText(g)}\n`;
    },
    ['1 1\n.\n'], 'count only the top-left cell of each ship (no X above it or to its left)', WEEKLY),
  P('open-the-lock', 'Open the Lock', 'medium', ['bfs'], 'A lock has 4 wheels of digits 0–9, starting at `0000`. One move turns one wheel one step up or down (9 and 0 wrap). Some combinations are **dead ends** you must never land on. Print the fewest moves to reach the target, or -1.',
    ['First line: d. Second line: d dead-end codes (may be empty). Third line: the target.', 'The fewest moves, or -1.', '0 ≤ d ≤ 500'],
    ['5\n0201 0101 0102 1212 2002\n0202\n', '1\n8888\n0009\n', '1\n0000\n8888\n'],
    (inp) => {
      const t = inp.trim().split(/\s+/);
      const d = Number(t[0]);
      const dead = new Set(t.slice(1, 1 + d));
      const target = t[1 + d];
      if (dead.has('0000')) return '-1\n';
      const dist = new Map([['0000', 0]]);
      const q = ['0000'];
      for (let h = 0; h < q.length; h++) {
        const s = q[h];
        if (s === target) return `${dist.get(s)}\n`;
        for (let i = 0; i < 4; i++) for (const dd of [1, 9]) {
          const ns = s.slice(0, i) + ((Number(s[i]) + dd) % 10) + s.slice(i + 1);
          if (!dead.has(ns) && !dist.has(ns)) { dist.set(ns, dist.get(s) + 1); q.push(ns); }
        }
      }
      return '-1\n';
    },
    (r) => { const code = () => Array.from({ length: 4 }, () => int(r, 0, 9)).join(''); const d = int(r, 0, 60); return `${d}\n${Array.from({ length: d }, code).join(' ')}\n${code()}\n`; },
    ['0\n\n0000\n'], 'BFS over the 10 000 combinations', WEEKLY),
  P('shortest-bridge', 'Shortest Bridge', 'medium', ['bfs', 'grid'], 'The grid has exactly **two islands** of 1s. Print the fewest 0s that must be turned into 1s to connect them.',
    ['First line: n. Then n lines of n characters (0 or 1).', 'A single integer.', '2 ≤ n ≤ 100'],
    ['3\n010\n000\n001\n'],
    (inp) => {
      const L = lines(inp);
      const n = Number(L[0]);
      const g = L.slice(1, n + 1).map((s) => s.split(''));
      const seen = Array.from({ length: n }, () => new Uint8Array(n));
      let q = [];
      outer: for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (g[i][j] === '1') {
        const st = [[i, j]];
        seen[i][j] = 1;
        while (st.length) { const [x, y] = st.pop(); q.push([x, y]); for (const [dx, dy] of DIRS) { const nx = x + dx; const ny = y + dy; if (nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[nx][ny] && g[nx][ny] === '1') { seen[nx][ny] = 1; st.push([nx, ny]); } } }
        break outer;
      }
      for (let steps = 0; q.length; steps++) {
        const next = [];
        for (const [x, y] of q) for (const [dx, dy] of DIRS) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= n || ny >= n || seen[nx][ny]) continue;
          if (g[nx][ny] === '1') return `${steps}\n`;
          seen[nx][ny] = 1;
          next.push([nx, ny]);
        }
        q = next;
      }
      return '-1\n';
    },
    (r) => {
      const n = int(r, 4, 40);
      const g = Array.from({ length: n }, () => Array(n).fill(0));
      const h = Math.floor(n / 2);
      const a = [int(r, 0, h - 2), int(r, 0, h - 2)];
      const b = [int(r, h, n - 1), int(r, h, n - 1)];
      for (let i = a[0]; i <= Math.min(h - 2, a[0] + int(r, 0, 3)); i++) for (let j = a[1]; j <= Math.min(h - 2, a[1] + int(r, 0, 3)); j++) g[i][j] = 1;
      for (let i = b[0]; i <= Math.min(n - 1, b[0] + int(r, 0, 3)); i++) for (let j = b[1]; j <= Math.min(n - 1, b[1] + int(r, 0, 3)); j++) g[i][j] = 1;
      return `${n}\n${gridText(g)}\n`;
    },
    [`100\n1${'0'.repeat(99)}\n${Array(98).fill('0'.repeat(100)).join('\n')}\n${'0'.repeat(99)}1\n`], 'find one island by DFS, then BFS outwards from all of it until you touch the other', WEEKLY),
  P('pacific-atlantic', 'Two Oceans', 'medium', ['bfs', 'dfs', 'grid'], 'Rain flows from a cell to a neighbour (up/down/left/right) whose height is **less than or equal**. The Pacific touches the top and left edges and the Atlantic the bottom and right edges. How many cells can drain into **both** oceans?',
    ['First line: r c. Then r lines with c heights.', 'The number of cells.', '1 ≤ r, c ≤ 200, 0 ≤ height ≤ 10^5'],
    ['5 5\n1 2 2 3 5\n3 2 3 4 4\n2 4 5 3 1\n6 7 1 4 5\n5 1 1 2 4\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const h = (x, y) => t[2 + x * C + y];
      const reach = (starts) => {
        const seen = new Uint8Array(R * C);
        const st = [];
        for (const [x, y] of starts) if (!seen[x * C + y]) { seen[x * C + y] = 1; st.push([x, y]); }
        while (st.length) { const [x, y] = st.pop(); for (const [dx, dy] of DIRS) { const nx = x + dx; const ny = y + dy; if (nx >= 0 && ny >= 0 && nx < R && ny < C && !seen[nx * C + ny] && h(nx, ny) >= h(x, y)) { seen[nx * C + ny] = 1; st.push([nx, ny]); } } }
        return seen;
      };
      const pac = [];
      const atl = [];
      for (let i = 0; i < R; i++) { pac.push([i, 0]); atl.push([i, C - 1]); }
      for (let j = 0; j < C; j++) { pac.push([0, j]); atl.push([R - 1, j]); }
      const a = reach(pac);
      const b = reach(atl);
      let c = 0;
      for (let i = 0; i < R * C; i++) if (a[i] && b[i]) c++;
      return `${c}\n`;
    },
    (r) => { const R = int(r, 1, 30); const C = int(r, 1, 30); return `${R} ${C}\n${Array.from({ length: R }, () => arr(r, C, 0, 9).join(' ')).join('\n')}\n`; }, ['1 1\n7\n'], 'search UPHILL from each ocean\'s border, then intersect', WEEKLY),
  P('flood-fill-size', 'Paint Bucket', 'medium', ['bfs', 'grid'], 'Clicking a cell with a paint bucket fills every cell connected to it (up/down/left/right) that has the **same value**. How many cells get filled?',
    ['First line: r c x y (the clicked cell, 1-based). Then r lines with c integers.', 'The number of filled cells.', '1 ≤ r, c ≤ 500, 0 ≤ values ≤ 9'],
    ['3 3 2 2\n1 1 1\n1 1 0\n1 0 1\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C, x0, y0] = t;
      const g = (x, y) => t[4 + x * C + y];
      const v = g(x0 - 1, y0 - 1);
      const seen = new Uint8Array(R * C);
      const st = [[x0 - 1, y0 - 1]];
      seen[(x0 - 1) * C + y0 - 1] = 1;
      let c = 0;
      while (st.length) { const [x, y] = st.pop(); c++; for (const [dx, dy] of DIRS) { const nx = x + dx; const ny = y + dy; if (nx >= 0 && ny >= 0 && nx < R && ny < C && !seen[nx * C + ny] && g(nx, ny) === v) { seen[nx * C + ny] = 1; st.push([nx, ny]); } } }
      return `${c}\n`;
    },
    (r) => { const R = int(r, 1, 30); const C = int(r, 1, 30); return `${R} ${C} ${int(r, 1, R)} ${int(r, 1, C)}\n${Array.from({ length: R }, () => arr(r, C, 0, 2).join(' ')).join('\n')}\n`; },
    [`500 500 1 1\n${Array(500).fill(Array(500).fill(0).join(' ')).join('\n')}\n`], 'iterative DFS/BFS from the clicked cell', WEEKLY),
  P('array-nesting', 'Longest Cycle in a Permutation', 'medium', ['graphs', 'cycles'], 'The list is a permutation of 0..n−1. Starting from index i, keep jumping to index a[i] until you return. Print the length of the **longest** such cycle.',
    ['First line: n. Second line: a permutation of 0..n−1.', 'A single integer.', '1 ≤ n ≤ 10^5'],
    ['7\n5 4 0 3 1 6 2\n'],
    (inp) => { const t = nums(inp); const a = t.slice(1, t[0] + 1); const seen = new Uint8Array(a.length); let best = 0; for (let i = 0; i < a.length; i++) { let len = 0; for (let j = i; !seen[j]; j = a[j]) { seen[j] = 1; len++; } best = Math.max(best, len); } return `${best}\n`; },
    (r) => { const n = int(r, 1, 3000); return `${n}\n${shuffle(r, Array.from({ length: n }, (_, i) => i)).join(' ')}\n`; }, ['1\n0\n', `100000\n${Array.from({ length: 100000 }, (_, i) => (i + 1) % 100000).join(' ')}\n`], 'walk each unvisited cycle once', WEEKLY),
  P('beautiful-arrangements', 'Beautiful Arrangements', 'medium', ['backtracking', 'bitmask-dp'], 'Count the permutations p of 1..n where, for every position i (1-based), **p_i is divisible by i or i is divisible by p_i**.',
    ['One integer n.', 'The count.', '1 ≤ n ≤ 15'],
    ['2\n', '3\n'],
    (inp) => {
      const n = nums(inp)[0];
      const dp = new Array(1 << n).fill(0);
      dp[0] = 1;
      for (let mask = 0; mask < 1 << n; mask++) {
        if (!dp[mask]) continue;
        let pos = 1;
        for (let m = mask; m; m &= m - 1) pos++;
        for (let v = 1; v <= n; v++) if (!(mask & (1 << (v - 1))) && (v % pos === 0 || pos % v === 0)) dp[mask | (1 << (v - 1))] += dp[mask];
      }
      return `${dp[(1 << n) - 1]}\n`;
    },
    (r) => `${int(r, 1, 12)}\n`, ['1\n', '15\n'], 'bitmask DP: which numbers are used decides the next position', WEEKLY),

  // ---------------------------------------------------------------- WEEKLY · HARD
  P('trapping-rain-water-2d', 'Rain Water on a Map', 'hard', ['heap', 'bfs', 'grid'], 'An elevation map is an r × c grid of heights. After heavy rain, how much water stays trapped (water drains off the border)?',
    ['First line: r c. Then r lines with c heights.', 'The trapped volume.', '1 ≤ r, c ≤ 200, 0 ≤ height ≤ 2·10^4'],
    ['3 6\n1 4 3 1 3 2\n3 2 1 3 2 4\n2 3 3 2 3 1\n'],
    (inp) => {
      const t = nums(inp);
      const [R, C] = t;
      const H = (x, y) => t[2 + x * C + y];
      const seen = new Uint8Array(R * C);
      const pq = heap((a, b) => a[0] < b[0]);
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) if (i === 0 || j === 0 || i === R - 1 || j === C - 1) { seen[i * C + j] = 1; pq.push([H(i, j), i, j]); }
      let water = 0;
      while (pq.size) {
        const [h, x, y] = pq.pop();
        for (const [dx, dy] of DIRS) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= R || ny >= C || seen[nx * C + ny]) continue;
          seen[nx * C + ny] = 1;
          water += Math.max(0, h - H(nx, ny));
          pq.push([Math.max(h, H(nx, ny)), nx, ny]);
        }
      }
      return `${water}\n`;
    },
    (r) => { const R = int(r, 1, 25); const C = int(r, 1, 25); return `${R} ${C}\n${Array.from({ length: R }, () => arr(r, C, 0, 9).join(' ')).join('\n')}\n`; },
    [`200 200\n${Array.from({ length: 200 }, (_, i) => Array.from({ length: 200 }, (_, j) => (i === 0 || j === 0 || i === 199 || j === 199 ? 20000 : (i * j) % 100)).join(' ')).join('\n')}\n`], 'min-heap from the border inward: the lowest wall seen so far bounds the water level', WEEKLY),
  P('sliding-puzzle', 'Sliding Puzzle', 'hard', ['bfs'], 'A 2 × 3 board holds tiles 1–5 and an empty square (0). A move slides a tile next to the empty square into it. Print the fewest moves to reach `1 2 3 / 4 5 0`, or -1 if impossible.',
    ['Two lines with three integers each.', 'The fewest moves, or -1.', 'The board is a permutation of 0..5.'],
    ['1 2 3\n4 0 5\n', '1 2 3\n5 4 0\n', '4 1 2\n5 0 3\n'],
    (inp) => {
      const start = nums(inp).join('');
      const goal = '123450';
      const nb = [[1, 3], [0, 2, 4], [1, 5], [0, 4], [1, 3, 5], [2, 4]];
      const dist = new Map([[start, 0]]);
      const q = [start];
      for (let h = 0; h < q.length; h++) {
        const s = q[h];
        if (s === goal) return `${dist.get(s)}\n`;
        const z = s.indexOf('0');
        for (const k of nb[z]) {
          const a = s.split('');
          [a[z], a[k]] = [a[k], a[z]];
          const ns = a.join('');
          if (!dist.has(ns)) { dist.set(ns, dist.get(s) + 1); q.push(ns); }
        }
      }
      return '-1\n';
    },
    (r) => { const p = shuffle(r, [0, 1, 2, 3, 4, 5]); return `${p.slice(0, 3).join(' ')}\n${p.slice(3).join(' ')}\n`; }, ['1 2 3\n4 5 0\n'], 'BFS over the 720 board states', WEEKLY),
  P('lcs-of-three', 'Common Subsequence of Three', 'hard', ['dp', 'strings'], 'Find the length of the longest sequence that is a **subsequence of all three** strings.',
    ['Three lines: strings a, b, c (lowercase).', 'A single integer.', '1 ≤ |a|, |b|, |c| ≤ 100'],
    ['geeks\ngeeksfor\ngeeksforgeeks\n', 'abcd1\nxyz\nabc\n'.replace('1', '')],
    (inp) => {
      const [a, b, c] = lines(inp).map((x) => x.trim());
      const B = b.length + 1;
      const Cc = c.length + 1;
      let prev = new Int32Array(B * Cc);
      for (let i = 1; i <= a.length; i++) {
        const cur = new Int32Array(B * Cc);
        for (let j = 1; j <= b.length; j++) for (let k = 1; k <= c.length; k++) {
          cur[j * Cc + k] = a[i - 1] === b[j - 1] && b[j - 1] === c[k - 1] ? prev[(j - 1) * Cc + k - 1] + 1 : Math.max(prev[j * Cc + k], cur[(j - 1) * Cc + k], cur[j * Cc + k - 1]);
        }
        prev = cur;
      }
      return `${prev[b.length * Cc + c.length]}\n`;
    },
    (r) => `${word(r, int(r, 1, 40), 'ab')}\n${word(r, int(r, 1, 40), 'ab')}\n${word(r, int(r, 1, 40), 'ab')}\n`, [`${'a'.repeat(100)}\n${'a'.repeat(100)}\n${'a'.repeat(100)}\n`], 'the 2-string LCS DP with a third dimension', WEEKLY),
  P('travelling-salesman', 'Travelling Salesman', 'hard', ['bitmask-dp', 'graphs'], 'A salesman starts at city 1, visits every city exactly once and returns to city 1. Given the travel cost between every ordered pair of cities, print the **cheapest round trip**.',
    ['First line: n. Then n lines with n integers: cost[i][j] (cost[i][i] = 0).', 'The minimum total cost.', '1 ≤ n ≤ 13, 1 ≤ cost ≤ 10^6'],
    ['4\n0 10 15 20\n10 0 35 25\n15 35 0 30\n20 25 30 0\n'],
    (inp) => {
      const t = nums(inp);
      const n = t[0];
      const w = (i, j) => t[1 + i * n + j];
      if (n === 1) return '0\n';
      const FULL = 1 << n;
      const dp = Array.from({ length: FULL }, () => new Float64Array(n).fill(Infinity));
      dp[1][0] = 0;
      for (let mask = 1; mask < FULL; mask += 2) for (let last = 0; last < n; last++) {
        const cur = dp[mask][last];
        if (cur === Infinity) continue;
        for (let nx = 1; nx < n; nx++) if (!(mask & (1 << nx))) { const v = cur + w(last, nx); if (v < dp[mask | (1 << nx)][nx]) dp[mask | (1 << nx)][nx] = v; }
      }
      let best = Infinity;
      for (let last = 1; last < n; last++) best = Math.min(best, dp[FULL - 1][last] + w(last, 0));
      return `${best}\n`;
    },
    (r) => { const n = int(r, 1, 9); return `${n}\n${Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : int(r, 1, 1e6))).join(' ')).join('\n')}\n`; },
    ['1\n0\n', `13\n${Array.from({ length: 13 }, (_, i) => Array.from({ length: 13 }, (_, j) => (i === j ? 0 : ((i * 7 + j * 13) % 97) + 1)).join(' ')).join('\n')}\n`], 'dp[visited set][last city] (Held-Karp)', WEEKLY),
];
