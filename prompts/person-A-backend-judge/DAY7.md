# Person A — Day 7: More problems, link import, recruiter assessments (backend) ✅

**Status:** done. **102 backend tests** pass, and every official problem is verified solvable by `npm run verify:problems`.

## 1. 17 new official problems (22 total: 8 easy, 10 medium, 4 hard)
`src/seed/problems-more.js`: FizzBuzz, Palindrome Check, Count the Vowels, Second Largest, Diagonal Difference, GCD and LCM, Pair Sum Count, Anagram Groups, Find the Index (binary search), Range Sum Queries, Grid Paths (DP mod 1e9+7), Count the Islands, Coin Change Ways, Top K Frequent Words, Longest Increasing Subsequence, Shortest Path (Dijkstra), Edit Distance.
- Each has a reference solver (which computes the expected outputs), a seeded generator, and hand-picked edge cases: largest inputs, 64-bit results, unreachable nodes, checkerboard grids, and so on.
- They're **appended** after the original 5, so the seeded random sequence, and therefore the original problems' hidden tests, stay byte-for-byte identical.
- Shared seed helpers moved to `seed/helpers.js` (this avoids a circular import).
- **`scripts/verify-problems.js`** runs a known-good Python solution for every problem through the real judge, against all of its tests. All 22 pass well inside their limits.

## 2. Interactive-practice endpoints
- `GET /problems` (optional token) now includes `stats { submissions, accepted, solvers, acceptance }` and your `status: solved | attempted | null`
- `POST /judge/run-samples { problemSlug, language, code }`: **compiles once** and runs every public sample, returning `input / expected / output / passed`
- `GET /submissions/mine?problem=slug`: per-problem history **with code** (for "Load code")

## 3. Import from a LeetCode / Codeforces link. `services/importer.js`, `POST /challenges/import`
- **LeetCode:** the public GraphQL API gives title, difficulty, tags, statement (HTML converted to our mini-markdown; `<sup>` becomes `^`, entities decoded), constraints (the follow-up is dropped), and samples built from `exampleTestcases` (one parameter per stdin line) plus the "Output:" lines. Handles both of LeetCode's example layouts. Premium problems are rejected.
- **Codeforces:** the **official API only** (`problemset.problems`, cached for 6 h) gives the name, tags, and rating mapped to a difficulty (≤1200 easy, ≤1900 medium, otherwise hard). Codeforces blocks servers from downloading statements, so the author pastes them. We deliberately do **not** try to get around that.
- Returns a **draft** (nothing is saved), defaults to `unlisted`, and stores `source { site, url, title }` for attribution. Limited to 10 imports per minute per user.
- Tests: URL parsing, HTML conversion, both LeetCode layouts, premium, Codeforces mapping, and the endpoint with the network mocked (draft → save keeps the source).

## 4. Recruiter assessments. `models/Assessment.js`, `controllers/assessment.controller.js`
| Recruiter | Candidate (invite token) |
|---|---|
| `POST/GET/PATCH/DELETE /assessments[/:id]` | `GET /invites/:token` (info; problems only while in progress) |
| `POST /assessments/:id/rotate-link` | `POST /invites/:token/start`: **personal timer**, `endsAt = min(start + duration, deadline)`, atomic, never restarts |
| `GET /assessments/:id/results`: ranked by score, then time; email, per-problem best, time used, warnings | `GET /invites/:token/problems/:slug` |
| `GET /assessments/:id/candidates/:userId`: every submission **with code** and its offset from start, plus the proctoring log | `POST /invites/:token/finish`, `POST /invites/:token/violations` |

- Submissions with `assessmentToken`: only while that candidate's timer runs (5 s grace), not after finishing or removal. Every test runs, with **partial credit** like contests.
- **Fair-play locks:** once anyone has started, the problems, duration and proctoring can't change, and the assessment can't be deleted.
- The recruiter can't take their own test. Someone else's unlisted challenge can't be used. Candidates who started can open the (unlisted) problems.
- Proctoring logic was moved into **`services/proctoring.js`** (atomic, merges simultaneous events) and is shared by contests and assessments.
- 🐞 Fixed: the update schema reused fields that have defaults, so a title-only edit looked like a change to locked settings (409). Update fields now have no defaults.
- Tests (`tests/assessments.test.js`, 11): permissions · invite visibility · timer/no restart · partial scoring + ranked results + report code · locks · time-up refusal · finish · 3-warning removal · deadline + link rotation · unlisted-challenge rules.

## 5. Batch 3: 35 more problems (57 official total) + C++ first
`src/seed/problems-batch3.js`. **Easy:** Evens and Odds, Reverse the Digits, Min and Max, Leap Years, Digit Sum, String Compression, Factorial Modulo, Multiples of 3 or 5, Caesar Cipher, Transpose a Matrix, The Lonely Number. **Medium:** Majority Element, Longest Common Prefix, Merge Intervals, Next Greater Element, Sliding Window Maximum, K-th Largest, Escape the Maze (BFS), Connected Components (DSU), Longest Common Subsequence, 0/1 Knapsack, Climbing Stairs, Spiral Order, Subarrays Summing to K, Autocomplete Counter (trie). **Hard:** Count Inversions, Course Schedule (lexicographic topological sort), Pattern Occurrences (KMP), Cheapest Network (MST), Range Sums with Updates (Fenwick), Huge Fibonacci (n ≤ 10^18), N Queens, Tree Diameter, Largest Rectangle in a Histogram, Longest Palindromic Substring.
- Every answer is unique (no "print any valid answer"). `verify-problems.js` has an **independent** Python solution for each one, and all 57 pass every test.
- Verification caught two things: a wrong hand-written sample (Subarrays Summing to K: 5, not 4), and two problems whose biggest tests printed over the judge's 1 MB output cap (Next Greater Element and Sliding Window Maximum, now capped at n ≤ 10^5).
- **C++ first:** the language registry lists C++ first, so `/judge/languages` and every editor default to it (your last choice is still remembered). The challenge editor's reference solution defaults to C++ too.
- Test robustness: in the judge tests, only the TLE cases use the tight 800 ms limit (on macOS a freshly compiled binary is security-scanned on first launch, which made a C++ WA case flaky under load).

## 6. Automatic weekly contests + batch 4 (97 official problems)
**`services/weekly.js`** (started from `index.js`, checks hourly, idempotent):
- Keeps the next **"Weekly Contest #N"** scheduled: Sundays 14:30 UTC, 90 min, public, hosted by the system account `CodeBattle`. It has 4 problems (easy 100, medium 200, medium 300, hard 400) taken from the **weekly reserve** (`pool: 'weekly'`, unlisted, not yet used).
- When a weekly contest ends, its problems are **released to Practice** (`visibility: public`, `releasedAt`).
- A unique index on `Contest.weeklyNumber` prevents duplicates (even with several API instances). It logs a warning when the reserve is running low.
- Config: `WEEKLY_DAY` (0 = Sunday), `WEEKLY_HOUR_UTC`, `WEEKLY_MINUTE_UTC`, `WEEKLY_DURATION_MIN`, `WEEKLY_CONTESTS=off`.
- Reserve problems stay secret: not in `/problems`, **not in battles** (random now also excludes unlisted), and 404 for strangers.
- The seed sets `visibility` only on insert (`$setOnInsert`), so re-seeding never hides a released problem again.
- Tests (`tests/weekly.test.js`, 6): schedule maths, picking the right difficulties exactly once, secrecy, release + next contest, re-seed safety, empty reserve.

**Batch 4** (`seed/problems-batch4.js`, 40 problems, all verified):
- **24 go to Practice:** Two Sum, Valid Anagram, Remove Duplicates, Move the Zeroes, Best Time to Trade, The Missing Number, Count the 1 Bits, Roman to Integer, Integer to Roman, Three Numbers Summing to Zero, Product of Everything Else, Rotate the List, Longest Consecutive Run, Jump Game, Cheapest Path Through a Grid, Quiet Thief, Decode the Message, Fewest Coins, Trapping Rain Water, Running Median, Longest Valid Parentheses, Money Loop (negative cycle), LRU Cache, Split Into Two Equal Halves.
- **16 go to the weekly reserve (4 weeks):** Rotated String, Word Count, Alternating Sum, Longest Streak of Ones · Round Trip, Meeting Rooms, Warmer Days, Spreading Rot, K-th Missing Positive, Pascal's Row, Zigzag Writing, Partition Labels · Minimum Window, Distinct Substrings, Word Ladder, Route Planner.

**Totals:** 97 official problems. 81 are in Practice now, and 16 come out one contest at a time.

## 7. Batch 5 (137 official problems)
`seed/problems-batch5.js`, 40 problems, all verified:
- **24 go to Practice:** Palindrome Number, Power of Two, Isomorphic Strings, First Unique Character, Merge Two Sorted Lists, Contains Duplicate, Plus One, Binary to Decimal · Search a Rotated List, Container With the Most Water, Counting Bracket Sequences (Catalan), Longest Repeating After K Changes, Spread the Zeroes, Sort the Colours, Interval Intersections, Minimum Arrows, Sum of Squares, Longest Common Substring · Maximum Product Subarray (big integers), Regex Matching, Wildcard Matching, Family Tree Queries (LCA / binary lifting), Free and Toll Roads (0-1 BFS), Counting Routes (paths in a DAG).
- **16 go to the weekly reserve:** Length of the Last Word, Reverse the Vowels, Pangram, Spreadsheet Column Number · Spreadsheet Column Label, Shortest Subarray Reaching a Target, Next Permutation, String to Integer, Happy Number, Count and Say, Rescue Boats, Researcher Score (h-index) · Median of Two Sorted Lists, Largest Square of Ones, Rising Water, Fewest Jumps.
- Verification note: Regex Matching has a deliberate anti-backtracking test (`a*a*a*…b`). The first Python reference used `re` and timed out on it (Python's regex engine backtracks), so it was replaced by the DP. That's exactly the kind of solution the test exists to catch.

**Totals:** 137 official problems: 105 in Practice and 32 in the weekly reserve (8 weeks). Progress on the "200 more" request: 80 of 200.

## 8. Batches 6–8: the "200 more" is complete (257 official problems)
New files: `seed/kit.js` (shared helpers; **sample outputs are computed by each problem's solver**, so they can't be mistyped), `problems-batch6.js`, `problems-batch7.js`, `problems-batch8.js`, 40 problems each (24 → Practice, 16 → weekly reserve).
- **Batch 6:** warm-ups (sums, counts, case swapping, triangle type, digital root) · pairs with difference, longest substring with k distinct letters, first missing positive, repeated number (Floyd), rotate image, sort by frequency, triangle path, palindromic substrings, stock with cooldown, sorted grid search · stock with k transactions, burst balloons, palindrome partitioning, longest DAG path, bipartite check, SCC count · weekly: vowels/consonants, reverse each word, GCD of a list, most frequent letter, subset-sum count, longest mountain, best window, k-th divisor, valid Sudoku, RPN calculator, asteroid collision, remove k digits, basic calculator, count smaller after self, shortest palindrome, most points on a line.
- **Batch 7:** floor average, negatives, sign of product, target indices, running sum, candies, sorted squares, distinct count · product < k, longest subarray with sum k, task scheduler, reorganise string, top-k sum, widest ramp, four-list zero sum, remove overlaps, longest arithmetic subsequence, largest number · primes in a range (segmented sieve), cutting a stick, max-sum rectangle, k-th pair distance, longest increasing grid path, fewest insertions to a palindrome · weekly: diagonal sum, equal pairs, coin staircase, perfect number, last stone, cheapest climb, palindrome from letters, Gray code, bulls & cows, unique frequencies, wiggle subsequence, car fleets, count of range sums, nesting envelopes, weighted job scheduling, bridges.
- **Batch 8:** Fibonacci (64-bit), huge addition, longest word, Hamming distance, narcissistic numbers, sum of divisors, n-th prime, balance point · total set bits to 10^15, decode string, simplify path, fix the brackets, bracket score (big ints), Game of Life, word chains, ordered sums, integer break, k-odd subarrays · smallest period, cheapest flight with ≤ k stops, interleaving strings, distinct subsequences, egg drop, islands appearing (DSU) · weekly: correct capitals, repeated pattern, jewels & stones, robot return, most chunks, battleships, open the lock, shortest bridge, two oceans, paint bucket, permutation cycles, beautiful arrangements, 2-D rain water, sliding puzzle, LCS of three strings, travelling salesman.

**Totals: 257 official problems** (verified with `npm run verify:problems`): **177 in Practice** (59 easy, 74 medium, 44 hard) and **80 in the weekly reserve**, enough for **20 weekly contests**, released 4 at a time.

**Test-suite note:** the full catalogue is ~99 MB of test data (big stress tests), and inserting it in every test file made the suite crawl. `tests/helpers.js` now gives the test DB only each problem's small hidden tests (6.5 MB). The real seed is unchanged.

## 9. Generate hidden tests from a generator + an accepted solution

`POST /api/challenges/generate` (rate-limited like `/challenges/validate`). Nothing is saved; the editor decides what to keep.

1. **Trust check:** the accepted solution runs on the samples that have an expected output. A wrong answer, crash or timeout gives
   `400 "...wrong answer on sample k..."`, because outputs from a wrong solution would make every generated test wrong.
2. **Inputs:** the generator is compiled once (`runBatch`) and run with `i = 1..count` on stdin (3 s each, 512 MB).
   Tests are skipped, with a reason, if the generator crashed or timed out, printed nothing, or printed more than 256 KB.
   Identical inputs are dropped and counted in `duplicates`.
3. **Outputs:** the accepted solution runs on every input under the challenge's own time and memory limits. A test where it times out
   is skipped ("your solution took too long (…ms)"), so you can see the limit is too tight before a contestant does.

A compile error returns `{ compileError, stage: 'generator' | 'solution' }`. The generator is saved with the challenge
(`generator: { language, code }`, `select: false`, shown to the author only), so tests can be regenerated later.
Tests: `tests/contests.test.js` covers generation, a crashing generator, a duplicate, a wrong solution and a TLE, plus "saved but never public".

## 10. Remix LeetCode contests (`POST /api/contests/remix`, `services/remix.js`)

1. **Questions:** each contest's question list comes from LeetCode's public GraphQL API (`contestQuestionList`). The `/contest/api/info` endpoint is behind Cloudflare's bot check and is **not** used.
2. **Picking:** questions are pooled and de-duplicated, then ordered: one random question per wanted difficulty first (weekly shape: ¼ easy, ½ medium, ¼ hard; LeetCode points 3 = easy, 4–5 = medium, 6+ = hard), then everything else at random as backups.
3. **Rewrite:** `claude-opus-5-5` with adaptive thinking, effort `high`, structured output (`betaZodOutputFormat(RewriteSchema)`), and server-side refusal fallbacks (`fallbacks: "default"`). It returns a new title and story, stdin/stdout formats, constraints (largest input under 200 KB), sample inputs, a C++17 solution and a C++17 generator.
4. **Build:** the judge runs the solution on the sample inputs to get the sample outputs. `services/testgen.js` (shared with ⚙ Generate tests) then makes 12 hidden tests. A problem whose code doesn't compile, crashes on a sample, or yields fewer than 3 tests is skipped, and its slot takes the next backup. A missing or invalid API key (`RemixError`) stops the remix instead of trying every backup.
5. **Save:** unlisted challenges owned by the host. `remixedFrom` (the LeetCode URL, title and contest) is `select: false` and only appears in the host's edit view (`GET /challenges/:slug`), never in `/problems/:slug`.

Workers run in parallel but count in-flight work, so a remix never saves more problems than asked for. Rate limit: 5 per 10 minutes per user. Needs `ANTHROPIC_API_KEY` in `.env`, or an `ant auth login` profile.
Tests: `tests/remix.test.js` (LeetCode and Claude are replaced by stand-ins; the real judge and database are used).

**Adaption Labs provider.** When `ADAPTION_API_KEY` is set (or `REMIX_PROVIDER=adaption`), the rewrite goes to Adaption's OpenAI-compatible Chat Completions (`https://api.prod.adaptionlabs.ai/api/v1/chat/completions`) instead of Claude: model `ADAPTION_MODEL` (default `glm-5.2`), `reasoning_effort` `ADAPTION_REASONING_EFFORT` (default `medium`), `max_completion_tokens` 32000, and `response_format` `json_schema` built from `RewriteSchema`; the reply is validated with Zod. Adaption's per-user limit allows one inference at a time, so problems are built one after another, and a 429 waits for the suggested time (up to 3 retries). About 2–3 minutes per problem. `REMIX_PROVIDER=claude` forces Claude. Tests: `tests/remix-adaption.test.js`.
