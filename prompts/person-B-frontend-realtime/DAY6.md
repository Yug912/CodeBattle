# Person B — Day 6: Challenges & Contests (UI + live leaderboard) ✅

**Goal for the day:** a HackerRank-like experience. Write a challenge in the browser, host a contest, join it, solve problems with partial credit, and watch the standings move live.

**Status:** done and verified. **20 realtime tests** (1 new). A three-user Chrome run passed with no page errors: the host wrote a challenge and generated its outputs from a reference solution, then created a live contest. Two players joined and scored 20 → 100 / 150 / 100, and the host's leaderboard updated **without reloading**.

---

## 1. Realtime: live contest channels
- `contest:watch { slug }` / `contest:unwatch`: join or leave `contest:<slug>` (slug validated by regex)
- `POST /internal/contest-update { slug }` (internal key) → **`contest:update`** to that channel
- **Throttled:** at most one update per contest every 500 ms, so a burst of submissions turns into one refetch for every watcher (tested: 3 posts → 1 event, and non-watchers get nothing)

## 2. New pages
| Route | What |
|---|---|
| `/challenges` | **My challenges**: visibility, test count, how many contests use it · Try / Edit / Delete |
| `/challenges/new`, `/challenges/:slug/edit` | **Challenge editor** (below) |
| `/contests` | Tabs: **Live / Upcoming / Past / Mine**. Cards flip status on their own as the clock passes start/end |
| `/contests/new`, `/contests/:slug/edit` | **Contest editor**: title, rules, start (`datetime-local` in your timezone, or **Start right now**), duration presets or custom, public/private, problem picker (search your challenges + public problems, points, reorder ↑↓). While running, locked fields are disabled, with an explanation. |
| `/contests/:slug` | **Contest home**: live countdown (skew-corrected with `serverNow`), your score and rank, Join/Register (private: code input, prefilled from `?code=` invite links), host panel (copy invite link, code, edit, delete), tabs **Problems / Leaderboard / About (scoring rules)** |
| `/contests/:slug/p/:problemSlug` | Solve view: problem + editor, top bar with points, **your best score**, countdown. Banners explain when submissions are practice (host, not joined, ended). |

## 3. Challenge editor (the HackerRank "problem setter" flow)
1. Basics: title, difficulty, tags, **visibility**
2. Statement with **Write / Preview** (same safe mini-markdown as problem pages)
3. Samples (1–5) and hidden tests (1–50), input and expected output side by side
4. Limits (with a note on the per-language time multipliers)
5. **Reference solution** in Monaco → **▶ Run on all N tests** shows a table: OK/TLE/RE per test, ✓ matches / ✗ differs (with a preview of what it printed) / *empty: can be filled* · **Fill empty outputs** (never overwrites your own) · **Overwrite all outputs** (asks first)
6. Server validation errors are listed at the top, by field (`hiddenTests.3.output`), and the page scrolls up to them

## 3b. Test cases from a ZIP (added on request)
**⬆ Import ZIP / ⬇ Download ZIP** buttons in the hidden-tests section. Everything happens in the browser (`lib/testZip.js`, JSZip), so the server is unchanged and all of its limits still apply.

| Layout in the zip | Example |
|---|---|
| HackerRank | `input/input00.txt` + `output/output00.txt` |
| Paired extensions | `1.in` + `1.out` (also `.ans`, `.a`, `.ok`) |
| Prefixed names | `input1.txt` + `output1.txt`, `input_1.txt` |
| Folders | `in/01.txt` + `out/01.txt` (also `input/`, `output/`) |

- Pairs are matched by key and sorted **naturally** (2 before 10). CRLF becomes LF. `__MACOSX`, dotfiles and non-test files are ignored (and reported).
- An input **without** an output is kept, with an empty output, which you then fill with **Fill empty outputs**. An output without an input is skipped, with a warning.
- Enforces the server's limits up front: ≤ 50 tests, ≤ 256 KB each, ≤ ~1.8 MB total, and the zip itself ≤ 20 MB.
- A **preview panel** shows what was found (sizes, warnings) with **Replace hidden tests / Append to existing / Cancel**.
- **Download** writes the HackerRank layout (`input/inputNN.txt`, `output/outputNN.txt`), so it round-trips.
- Tests: `tests/testZip.test.js` (layouts, ignored files, orphans, CRLF, limits, invalid zip, round trip). A Chrome run imported 12 HackerRank tests (Replace) + 3 `.in` tests (Append, 2 without outputs), filled them from a reference solution (16/16 ✓), downloaded the zip, and saved.

## 3c. Proctored contests (added on request)
**Layout route:** `/contests/:slug` is now `ContestShell` with nested routes (home, `p/:problemSlug`, `edit`). The shell stays mounted while you move between the contest's pages, so proctoring is continuous, and leaving the contest (back button, typed URL) is detected when it unmounts.

**`hooks/useProctor.js`** (active only for joined, non-host participants of a *running proctored* contest):
| Detects | How | Counts? |
|---|---|---|
| Leaving full screen | `fullscreenchange` | ✓ |
| Switching tabs | `visibilitychange` → hidden | ✓ |
| Switching to another app/window | `blur`, only if focus hasn't returned after 500 ms (so `confirm()` dialogs don't count) | ✓ |
| Reload / close | `beforeunload`, reported with `fetch(…, { keepalive: true })` | ✓ |
| Leaving the contest pages | shell unmount | ✓ |
| Copy / cut / paste / right-click / drag & drop | **blocked** with window-level *capture* listeners (`preventDefault` + `stopImmediatePropagation`, so Monaco never sees them), plus Monaco `onKeyDown` for Ctrl/⌘+C/V/X and Shift+Insert, and `contextmenu`/`dragAndDrop` turned off | logged only |

- Warnings start only after you've **entered** full screen ("armed"), and events within 2 s are merged (the server merges too)
- **Gate:** "Enter full screen & start" with the rules (browsers only allow full screen after a click). After a warning: **"Warning N of 3"** + "Return to full screen". If the browser has no Fullscreen API (iPhone/iPad), it says to use a desktop browser.
- **Focus mode** (`FocusContext`): the navbar is hidden while proctored. A thin bar shows the rules and **Warnings x/3**.
- **Removed:** a full-screen dialog, then the contest page shows a removal banner, the editor is disabled, and full screen exits
- When the contest ends while you're proctored, you leave full screen automatically with a "Time's up" toast
- Contest editor: **🛡 Proctored mode** checkbox (on by default) and "Remove after N warnings". Proctored badges on the list and contest page, plus rules in the join panel and About tab.
- Leaderboard: **DQ** chip for removed players. The host gets a ⚠ column with the event log in a tooltip.
- Tests: `tests/proctor.test.jsx` (5): inactive does nothing · clipboard blocked before the editor sees it (and logged once) · counting only after arming, leaving full screen reports and warns · burst merged into one report · disqualification exits full screen.
- **Real Chrome run:** join → gate (navbar hidden) → full screen → problem page (still full screen) → synthetic **and real ⌘/Ctrl+V paste blocked** (code unchanged, typing still works) → right-click blocked → 3× leaving full screen → Warning 1, 2, then removed → server: submit 403, rejoin 403, host sees DQ with 3 warnings. No page errors.

> **Honest limits:** a browser can't stop someone using a second device or a phone, and determined users can disable JavaScript checks. That's why the server records and enforces everything, and why the host gets the event log. For high-stakes contests, pair this with webcam proctoring or a lockdown browser.

## 4. Live leaderboard. `hooks/useContestLive.js` + `ContestLeaderboard.jsx`
- Watches the socket channel (re-watches after reconnects). On `contest:update`, it refetches the contest and standings, debounced by 250 ms.
- Polls every 30 s as a fallback, and refetches the moment the countdown crosses start or end (problems unlock right on time)
- Table: rank (🥇🥈🥉 once someone has points), player → profile, score, **per-problem cells** (green = full, amber = partial, red = 0, with attempts), time of the last improvement. Your row is highlighted.

## 5. Shared pieces updated
- `Workspace` takes `contestSlug` and `points`. `ResultPanel` shows **"20 / 100 pts"** next to the verdict.
- Practice: **Official / Community** filter, "by author" badges, and a **+ Create challenge** button
- Navbar: **Contests** and **Create** links (the full menu shows at `lg+`; smaller screens use ☰)
- `lib/format.js`: `formatDuration` (2d 3h 5m), `formatElapsed`, `toLocalInput`, `formatDateTime`

## 🐞 Bug found by the browser run
"Fill empty outputs" reported **"Filled 0"** even though it filled 4. The count was taken inside a React state updater, which runs later. The next state is now built first, then set.

## Demo data (in your dev DB)
**CodeBattle Weekly #1**, hosted by `player1`, live for a week: P1 *Running Maximum* (unlisted challenge, 100), P2 *Balanced Brackets* (public community challenge, 150), P3 *Maximum Subarray Sum* (official, 200). `player2` already has 100. Log in as yourself, join, and climb.
