# Backend — Day 6: Challenges & Contests (backend) ✅

**Goal for the day:** HackerRank-style problem setting and contests. Any user can write a challenge (statement, samples, hidden tests, limits, reference solution) and host a timed contest with partial-credit scoring and a leaderboard.

**Status:** done and verified. **62 backend tests** (16 new in `tests/contests.test.js`, 2 new large-output regressions). A three-user browser run (host writes a challenge, creates a contest, two players compete) and a live demo contest are in the dev DB.

---

## 1. Data model

| Model | New fields |
|---|---|
| `Problem` | `author` (null = official, seeded) · `visibility`: `public` (listed in Practice) or `unlisted` (contests only) · `referenceSolution` (`select:false`) |
| `Submission` | `contestSlug`, `score` |
| **`Contest`** (new) | `slug`, `title`, `description`, `owner`, `startsAt`, `endsAt`, `visibility` public/private, `joinCode` (`select:false`), `problems[{slug, points}]`, `participants[{user, joinedAt}]`. Methods: `status()`, `isOwner()`, `hasJoined()`, `canSeeProblems()` |

Slugs are `title-words-ab12`, with a random suffix so titles can repeat and private contests aren't guessable (`utils/slug.js`).

## 2. Who can see what. `services/access.js`
`canViewProblem(problem, userId)`: public → everyone · author → always · unlisted → only through a contest that **has started** and that you joined or own, or that **has ended** (then it's open to all).
- `/problems` lists only `public` (with `?source=official|community`)
- `/problems/:slug` uses `optionalAuth` and returns **404** (not 403) for unlisted problems you can't see, so their existence doesn't leak
- Practice submissions run the same check
- **Battles only use official problems** (`author: null`), so community problems don't affect rated games

## 3. Challenge authoring. `controllers/challenge.controller.js`
- Zod schema: 1–5 samples, 1–50 hidden tests, **≤ 256 KB per test**, ≤ ~1.8 MB total, time 500–10000 ms, memory 64–512 MB, ≤ 5 tags
- `/api/challenges*` gets a **2 MB** JSON body limit (everything else stays at 200 KB). nginx is raised to 4 MB.
- Empty starter code gets a per-language template
- **`POST /challenges/validate`**: the judge's new `runBatch()` **compiles once** and runs every input. It returns each output plus `matches` (true/false, or null when no expected output). The editor uses it to check tests **and to generate missing expected outputs**.
- **Fairness locks:** once a contest using the challenge has started, its tests and limits can't change (`409`), though wording fixes are allowed. A challenge used by any contest can't be deleted.

## 4. Contests. `controllers/contest.controller.js`
| Phase | Owner may | Participants |
|---|---|---|
| upcoming | edit everything, delete | register (private: join code) · problems hidden |
| running | title, description, **extend** end (never shorten or swap problems) | see problems, submit |
| ended | nothing | read-only. Everything is public, and unlisted problems become practisable |

- The owner can't join (they know the answers) and isn't ranked
- `GET /contests/:slug` returns `serverNow`, so clients correct clock skew in countdowns
- Owners can only use public problems and **their own** unlisted challenges (`403` for someone else's unlisted one)

## 5. Scoring (HackerRank-style). `services/contestScore.js`
- The judge got **`stopOnFail: false`**: contest submissions run *every* test, so `passed` is a true count
- `score = round(points × passed / total, 2)`, e.g. 1 of 5 tests on a 100-pt problem gives **20**
- Per problem your **best** score counts (resubmitting never lowers it). Total = sum.
- **Tie-break:** time of your last score improvement, measured from the contest start (earlier wins)
- Ranks use standard competition ranking (1, 1, 3). Participants with no submissions are listed at 0.
- Only submissions made between `startsAt` and `endsAt` count

## 6. Live updates
After each contest submission the API calls realtime `POST /internal/contest-update { slug }` (fire and forget). The realtime service tells the watchers.

## 7. Proctoring (added on request)
- `Contest.proctored` (new contests default **on**) and `maxWarnings` (default **3**). Participants get `warnings`, `disqualified`, `disqualifiedAt`, `lastViolationAt`, and an `events[]` audit log (last 50).
- `POST /contests/:slug/violations { type }`: the browser reports `fullscreen_exit`, `tab_hidden`, `window_blur`, `left_page`, `page_unload` (counted) or `copy_paste` (blocked in the browser, logged only).
  - Ignored before the start, after the end, or once disqualified. 400 if the contest isn't proctored, 403 for non-participants.
  - **Merging:** a counted event within `PROCTOR_DEDUPE_MS` (2 s) of the previous one isn't counted again (pressing Esc fires 3 browser events).
  - **Atomic:** the increment, event push and disqualification are each a single `updateOne` with `$elemMatch` conditions. The first version used `doc.save()`, and a test with two simultaneous reports **lost a warning**. The atomic version can't.
- **Disqualified:** submissions and rejoining return 403. The leaderboard sorts them last with `rank: null, disqualified: true`. The **host** also sees each row's `warnings` and recent `events`. Disqualifying someone pings realtime, so leaderboards refresh live.
- Proctoring settings are locked once the contest is running.
- Tests (`tests/proctoring.test.js`, 7): before-start ignored · non-participant 403 · copy_paste not counted · counting + `me` state · burst merge · DQ at 3 (submit/join 403, sorted last, host-only warnings and event log) · concurrent reports both counted · settings lock and non-proctored 400.

## 🐞 Bug found and fixed today
**Outputs over 64 KB were cut off and judged Wrong Answer.** The demo challenge's correct reference solution failed 1 of 7 tests (its output was ~110 KB), so a perfect submission scored 85.71. `exec.js` now allows **1 MB of stdout** (stderr stays at 64 KB), and the Run button and validate responses limit what they send back to the browser. Regression tests: a ~110 KB output is AC, and printing 3 MB gets killed.

## ✅ Verified (`tests/contests.test.js`)
create/validate/edit permissions · unlisted is hidden from Practice and strangers (404) · public community challenge practisable but never in battles · validate checks and generates · contest validation (past start, too short, no problems, duplicates, someone else's unlisted) · upcoming hides problems and blocks submissions · owner can't join · running: partial 25 → full, best score kept, ranking, **tie broken by time** · running locks (problems, shortening, challenge tests, delete) · participants-only access while running · ended: read-only, open to all, late submissions rejected · private join code (wrong → 403, lowercase OK).
