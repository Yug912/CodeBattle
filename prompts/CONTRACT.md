# CodeBattle — Shared Contract (backend ⇄ frontend)

This file is shared by the backend and the frontend. If you change a shape here, tell the rest of the team **before** you push.

---

## 1. REST API (backend) — base URL `http://localhost:4000/api`

All responses are JSON. Errors are always `{ "error": { "message": string, "details"?: any } }` with a proper HTTP status.
Protected routes need the header `Authorization: Bearer <token>`.

### Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/register` | `{ username, email, password }` | `201 { token, user }` |
| POST | `/auth/login` | `{ email, password }` | `200 { token, user }` |
| GET  | `/auth/me` 🔒 | — | `200 { user }` |

`user` = `{ id, username, email, rating, wins, losses, draws, createdAt }`
Rules: username 3–20 chars `[a-zA-Z0-9_]`; password ≥ 6 chars. Token lifetime is 7 days.
JWT payload = `{ sub: userId, username }`. **The realtime service relies on this shape.**

### Problems
| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/problems` | `difficulty=easy\|medium\|hard` (optional) | `200 { problems: ProblemSummary[] }` |
| GET | `/problems/:slug` | — | `200 { problem: Problem }` |
| GET | `/problems/random` | `difficulty`, `excludeSolvedBy=id1,id2` (optional) | `200 { problem: Problem }`. Prefers problems neither player solved in the last 30 days |

```ts
ProblemSummary = { id, slug, title, difficulty, tags: string[] }
Problem = ProblemSummary & {
  description: string,          // markdown
  inputFormat: string, outputFormat: string, constraints: string,
  samples: { input: string, output: string, explanation?: string }[],
  timeLimitMs: number, memoryLimitMb: number,
  starterCode: { python: string, javascript: string, cpp: string, java: string }
}
```
Hidden test cases are **never** sent to the client.

### Judge
| Method | Path | Body | Response |
|---|---|---|---|
| GET  | `/judge/languages` | — | `200 { languages: [{ id, name, monaco }] }` |
| POST | `/judge/run` 🔒 | `{ language, code, input }` | `200 RunResult` (runs custom stdin, no verdict) |
| POST | `/submissions` 🔒 | `{ problemSlug, language, code, roomId? }` | `201 { submission: Submission }` (judged against ALL tests) |
| GET  | `/submissions/mine` 🔒 | — | `200 { submissions: Submission[] }` (last 50) |

`/judge/run` and `/submissions` are limited to 20 per user per minute (`429`). When the judge queue is full they return `503` ("Judge is busy").
With a `roomId`, `/submissions` returns `404` for an unknown room, `403` if you're not a player, and `400` if the battle isn't in progress or the problem is wrong.

### Matches (Day 2)
| Method | Path | Response |
|---|---|---|
| GET | `/matches/mine` 🔒 | `200 { matches: Match[] }` (last 20, players populated) |
| GET | `/matches/:id` | `200 { match: Match }` |

```ts
Match = { id, roomId, problemSlug, players: { id, username }[], winnerId: string | null, reason: "solved"|"timeout"|"forfeit",
          progress, ratingChanges: { [userId]: { before, after, delta } } | null, startedAt, endedAt }
```

### Players (Day 4)
| Method | Path | Response |
|---|---|---|
| GET | `/leaderboard?limit=50` | `200 { players: (Profile & { rank })[] }` sorted by rating, then wins |
| GET | `/users/:username` | `200 { user: Profile, stats: { rank, matches, winRate, solved }, recentMatches: ProfileMatch[], ratingHistory: { at, rating }[] }` |

```ts
Profile = { id, username, rating, wins, losses, draws, createdAt }      // never includes email
ProfileMatch = { id, problemSlug, opponent: { id, username } | null, result: "win"|"loss"|"draw", reason, ratingDelta, ratingAfter, endedAt }
```
Ratings are **Elo, K = 32**: everyone starts at 1200, a draw scores 0.5, and the floor is 100. They're applied once per match (idempotent by roomId).

### Challenges: user-authored problems (Day 6)
| Method | Path | Body / Query | Response |
|---|---|---|---|
| POST | `/challenges` 🔒 | `ChallengeInput` | `201 { challenge: ChallengeEdit }` |
| GET | `/challenges/mine` 🔒 | — | `200 { challenges: (ProblemSummary & { tests, contests, updatedAt })[] }` |
| GET | `/challenges/:slug` 🔒 author | — | `200 { challenge: ChallengeEdit }` (includes hidden tests + reference solution) |
| PUT | `/challenges/:slug` 🔒 author | `ChallengeInput` | `200 { challenge }`. `409` if tests/limits change while a contest using it has started |
| DELETE | `/challenges/:slug` 🔒 author | — | `204`. `409` if any contest uses it |
| POST | `/challenges/validate` 🔒 | `{ language, code, inputs[], expected?: (string\|null)[], timeLimitMs?, memoryLimitMb? }` | `200 { results: { index, status, timeMs, output, matches: bool\|null, tooLong? }[], allOk, compileError? }` |
| POST | `/contests/remix/plan` 🔒 | `{ contests: string[2–4], count: 2–8 }`. Contests may be LeetCode (`weekly-contest-400` or link), Codeforces (`codeforces.com/contest/2000`, `cf2000`) or CodeChef (`START150D`, `START150` = all divisions, or link). Pools and de-duplicates their questions and orders them: picks (easy→hard) first, backups after. 10 per minute | `200 { picks: { site, ref, title, difficulty, url, contest, needsStatement? }[], poolSize }`. `needsStatement` marks Codeforces questions: Codeforces blocks servers from its statement pages, so the host pastes them |
| POST | `/contests/remix` 🔒 | `{ contests: string[2–4] (LeetCode, Codeforces or CodeChef, as for /plan), count: 2–8, picks?, poolSize? }`. `picks` is the /plan result, with `statement` added to Codeforces picks; Codeforces picks without one are skipped. Without picks the server plans itself. The AI (Adaption Labs or Claude) rewrites each one with a new name, story and stdin/stdout format, plus a C++ solution and generator; the judge builds the tests. Saved as the caller's unlisted challenges. 5 requests per 10 minutes | `201 { problems: { slug, title, difficulty, tests, slowestMs, from: { title, contest } }[], failed: { from, reason }[], poolSize }`. `from` is host-only. 400 for a bad contest or missing Claude access |
| POST | `/challenges/generate` 🔒 | `{ solution: {language, code}, generator: {language, code}, count (1–50), samples?: {input, output}[], timeLimitMs?, memoryLimitMb? }`. The generator gets the test number `i` on stdin and prints one input; the accepted solution's output becomes the expected output. It must pass `samples` first (else 400). Nothing is saved | `200 { tests: { n, input, output, timeMs }[], skipped: { n, reason }[], duplicates, maxTimeMs }` or `{ compileError, stage: 'generator'\|'solution', tests: [] }` |

```ts
ChallengeInput = { title, difficulty, tags: string[] (≤5), description, inputFormat, outputFormat, constraints,
  samples: { input, output, explanation }[] (1–5), hiddenTests: { input, output }[] (1–50),   // each ≤ 256 KB, all ≤ ~1.8 MB
  timeLimitMs (500–10000), memoryLimitMb (64–512), visibility: "public" | "unlisted",
  starterCode?: { [lang]: string }, referenceSolution?: { language, code } | null, generator?: { language, code } | null }
ProblemSummary (updated) = { id, slug, title, difficulty, tags, official: boolean, author: { id, username } | null, visibility }
```
- `public` challenges are listed in `/problems` (`?source=official|community` filters). `unlisted` ones are reachable only through a contest, and look like **404** to everyone else.
- **Battles only use official problems.** `/problems/:slug` takes an optional token (authors and contest participants can open unlisted ones).
- `/challenges*` accepts bodies up to 2 MB. Everything else stays at 200 KB.

### Contests (Day 6)
| Method | Path | Body / Query | Response |
|---|---|---|---|
| GET | `/contests?status=running\|upcoming\|ended\|mine` | token optional | `200 { contests: ContestSummary[] }` (public only, except `mine`) |
| POST | `/contests` 🔒 | `{ title, description?, startsAt (ISO), durationMinutes (10–20160), visibility: "public"\|"private", problems: { slug, points (1–1000) }[] (1–10) }` | `201 { contest: ContestSummary & { joinCode } }` |
| GET | `/contests/:slug` | token optional | `200 { contest: ContestSummary & { description, problems: ContestProblem[] \| null, totalPoints, joinCode? (owner), serverNow } }` |
| PATCH | `/contests/:slug` 🔒 owner | any create field | upcoming: anything · running: title/description/extend only (`409` otherwise) · ended: `409` |
| DELETE | `/contests/:slug` 🔒 owner | — | `204` (only before it starts, if it has participants) |
| POST | `/contests/:slug/join` 🔒 | `{ code? }` | `200 { joined: true }`. Private needs the code (case-insensitive). The owner can't join. Not after the end |
| GET | `/contests/:slug/leaderboard` | token optional | `200 { status, problems: { slug, points }[], rows: { rank, user, score, solved, timeMs, problems?: { [slug]: { score, attempts, solved } } }[] }` |
| GET | `/contests/:slug/problems/:problemSlug` | token optional | `200 { problem: Problem, points, my: { score, attempts, solved } \| null }` |
| POST | `/contests/:slug/violations` 🔒 participant | `{ type: "fullscreen_exit"\|"tab_hidden"\|"window_blur"\|"left_page"\|"page_unload"\|"copy_paste" }` | `200 { warnings, maxWarnings, disqualified, counted, ignored? }` (proctored contests only, else 400) |

```ts
ContestSummary = { slug, title, owner: { id, username }, startsAt, endsAt, status: "upcoming"|"running"|"ended", visibility,
                   proctored: boolean, maxWarnings: number, problemCount, participantCount, joined, isOwner }
// GET /contests/:slug also returns me: { warnings, disqualified } | null for participants
// leaderboard rows add: disqualified (rank null, sorted last), and for the host only: warnings, events[]
ContestProblem = { index, slug, title, difficulty, points, my: { score, attempts, solved } | null }
```
**Proctoring (Day 6):** `proctored` (default **true** for new contests) and `maxWarnings` (1–10, default 3) are set on create and editable until the start.
While running, a participant's browser reports violations. `copy_paste` is logged but **not counted**. Counted events within 2 s of the previous one are merged.
At `maxWarnings` the participant is **disqualified**: `POST /submissions` and `/join` return 403, and they're ranked last as DQ. Counting uses atomic updates (safe when reports arrive together).

**Who sees problems:** the owner always, participants once it starts, and everyone once it ends.
**Submitting:** `POST /submissions` with `contestSlug` (not together with `roomId`). The contest must be running and you must have joined. **Every test runs** and
`submission.score = round(points × passed / total, 2)`. **Scoring:** best score per problem, summed. Ties go to the earliest time of the last score improvement
(from the contest start). Ranks are 1, 1, 3 style.

### Health
`GET /health` → `{ ok, db: "up"|"down", judge: { mode, ready, languages: { python: "ready", … }, problems: string[], queue: { active, waiting, completed, rejected } } }`

```ts
language = "python" | "javascript" | "cpp" | "java"   // java: the class must be named Main
RunResult = { status: "OK"|"CE"|"RE"|"TLE"|"MLE", stdout, stderr, timeMs, exitCode }
Verdict = "AC" | "WA" | "TLE" | "RE" | "CE" | "MLE"
Submission = {
  id, problemSlug, language, verdict: Verdict,
  passed: number, total: number, timeMs: number,  // timeMs = max over tests
  firstFailed?: { index, input?, expected?, actual?, isSample: boolean }, // input/expected only shown for samples
  compileError?: string, roomId?: string, createdAt
}
```
I/O model: programs read **stdin** and write **stdout** (Codeforces-style). Output is compared after trimming trailing whitespace on each line and trailing blank lines.

---

## 2. Socket.io (realtime) — `http://localhost:4001`

Connect with `io(URL, { auth: { token } })`. The server rejects a missing or invalid token with `connect_error` message `"unauthorized"`.

Every client→server event takes an optional ack callback `(res) => …` where `res = { ok: true, ...data } | { ok: false, error: string }`.

### Client → Server
| Event | Payload | Ack data |
|---|---|---|
| `lobby:join` | — | `{ online: OnlineUser[], currentRoomId: string \| null }` |
| `queue:join` | `{ difficulty?: "easy"\|"medium"\|"hard" }` | `{ position }` |
| `queue:leave` | — | `{}` |
| `room:create` | `{ difficulty? }` | `{ room: RoomState }` |
| `room:join` | `{ roomId }` | `{ room: RoomState }` (case-insensitive; an existing player can rejoin in any status) |
| `room:leave` | `{ roomId }` | `{}` (during a battle this is a **forfeit**) |
| `room:ready` | `{ roomId, ready: boolean }` | `{}` |
| `room:chat` | `{ roomId, text }` | `{}` |
| `contest:watch` | `{ slug }` | `{}` (Day 6: join the contest's live channel) |
| `contest:unwatch` | `{ slug }` | `{}` |

### Server → Client
| Event | Payload |
|---|---|
| `lobby:online` | `{ online: OnlineUser[] }` (broadcast whenever someone connects or disconnects) |
| `match:found` | `{ roomId }` (both queued players get it, then they call `room:join`) |
| `room:state` | `RoomState` (sent to the room on every change) |
| `room:chat` | `{ from: string, text, at: number }` |
| `room:countdown` | `{ seconds }` (when both players are ready: 3, 2, 1. Cancelled if someone unreadies or disconnects) |
| `room:error` | `{ error }` (e.g. couldn't load a problem from the API) |
| `battle:start` | `{ roomId, problemSlug, startedAt, durationSec }` |
| `battle:progress` | `{ userId, passed, total, verdict, attempts }` (sent to both players; the client filters to the opponent) |
| `battle:end` | `{ roomId, winnerId: string \| null, reason: "solved"\|"timeout"\|"forfeit", progress }` |
| `contest:update` | `{ slug, at }` (Day 6, to watchers of a contest at most every 500 ms, after a judged contest submission; refetch the leaderboard) |
| `battle:rated` | `{ roomId, matchId, ratingChanges: { [userId]: { before, after, delta } } }` (Day 4, a moment after `battle:end`, once the API has recorded the match) |

```ts
OnlineUser = { userId, username }
RoomState = {
  id, status: "waiting" | "countdown" | "in_progress" | "finished",
  difficulty, hostId,
  players: { userId, username, ready: boolean, connected: boolean, disconnectDeadline?: number }[],  // max 2
  problemSlug?: string, startedAt?: number, durationSec?: number,
  progress?: { [userId]: { passed, total, verdict, attempts } },
  winnerId?: string | null, endReason?: "solved" | "timeout" | "forfeit",
  ratingChanges?: { [userId]: { before, after, delta } }, matchId?: string   // after battle:rated
}
```

Battle rules: the first **AC** wins. When time runs out, the player with more tests passed (best attempt) wins, and a tie is a draw.
A player who disconnects gets a **10 s** grace period in the waiting room and **30 s** in a battle, after which they're removed or forfeit.

---

## 3. Service ⇄ service (internal). Header `x-internal-key: <INTERNAL_KEY>` (same value in both .env files)

| Caller → Callee | Endpoint | Purpose |
|---|---|---|
| realtime → API | `GET /api/problems/random?difficulty=&excludeSolvedBy=` | pick the battle problem (public endpoint) |
| API → realtime | `GET /internal/rooms/:id` → `{ ok, room: RoomState }` | check a battle submission |
| API → realtime | `POST /internal/submission` `{ roomId, userId, verdict, passed, total }` | push the judged result into the battle |
| realtime → API | `POST /api/internal/matches` `{ roomId, problemSlug, players, winnerId, reason, startedAt, endedAt, progress }` → `{ match }` | record the finished match and apply Elo + W/L/D once (idempotent per roomId). Realtime then emits `battle:rated` |

| API → realtime | `POST /internal/contest-update` `{ slug }` | Day 6: a contest submission was judged, so throttled `contest:update` to watchers |

Wrong or missing key → `401`.

---

## 4. Production routing (Day 5)
Behind nginx everything is **same-origin**: `/` serves the SPA, `/api/*` goes to the API, and `/socket.io/*` goes to realtime (WebSocket upgrade).
The client falls back to `'/api'` and `window.location.origin` when `VITE_API_URL` / `VITE_REALTIME_URL` are empty.
Every API response carries an `x-request-id` header, which also appears in the API logs.
