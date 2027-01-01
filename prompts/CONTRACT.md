# CodeBattle — Shared Contract (backend ⇄ frontend)

This file is shared by the backend and the frontend. If you change a shape here, tell the rest of the team **before** you push.

---

## 1. REST API (backend) — base URL `http://localhost:4000/api`

All responses are JSON. Errors are always `{ "error": { "message": string, "details"?: any } }` with a proper HTTP status.
Protected routes need the header `Authorization: Bearer <token>`.

### Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/register` | `{ username, email, password }` | `201 { token, user }`. `403` when sign-up is Google-only: with `GOOGLE_CLIENT_ID` set, new accounts sign up with Google (a verified email) unless `EMAIL_SIGNUP=on`; `EMAIL_SIGNUP=off` closes the form either way |
| POST | `/auth/login` | `{ email, password }` | `200 { token, user }` |
| GET  | `/auth/me` 🔒 | — | `200 { user: User & { google: boolean, hasPassword: boolean } }` (how you sign in; only ever sent to you, like your email) |
| PATCH | `/auth/me` 🔒 | `{ username?, newPassword?, currentPassword? }` (at least one of username / newPassword; username 3-20 letters, numbers or _; password 6+ characters) | `200 { token, user }`: a fresh token, since the token carries the username. A first password (a Google account with none) needs nothing else; changing an existing one needs `currentPassword` (`400` if wrong). `409` if taken (any capitals); changing only the capitals of your own name is allowed. Public profiles (`/users/:username`) never include the email |
| GET | `/auth/providers` | — | `200 { google: { clientId } \| null, emailSignup }`: which sign-in options are set up (`GOOGLE_CLIENT_ID`), and whether the email sign-up form is open |
| POST | `/auth/google` | `{ credential, username?, password? }` (Google ID token from the sign-in button; `password` optional, only used when creating the account, so they can also log in with email + password) | `200 { token, user, created: false }` or `201 { ..., created: true }`. Someone new (no account with that Google ID or email) first gets `200 { needsUsername: true, suggestedUsername, email, name }` and no account is made; the client sends the same credential again with the chosen `username` (`409` if taken). The server checks the token with Google's public keys (audience = `GOOGLE_CLIENT_ID`, verified email required). Logs in the account with that Google ID, else links Google to the account with the same email, else creates an account with no password once a username is chosen. `401` bad token, `409` email linked to a different Google account, `503` not set up or Google unreachable |
| POST | `/auth/forgot-password` | `{ email }` | `200 { message }`, the same whether or not the email has an account. Emails a 6-digit code valid for 10 minutes (only an HMAC of it is stored). `429` if a code was sent under a minute ago. `503` if the email couldn't be sent. Limit: `RESET_EMAIL_LIMIT` (30) per email per 15 minutes, shared with `/auth/reset-password` `503` with `details: [{ code: 'mail_limit', google }]` once the day's emails (`MAIL_DAILY_LIMIT`, 450, UTC day) are used up or the mail provider refuses with its daily limit, checked before the lookup so it reveals nothing; the message points to Continue with Google when it's set up. Email problems (limit reached, provider refused, sending failed) are emailed to `ALERT_EMAIL`, at most once per kind per day |
| POST | `/auth/reset-password` | `{ email, code: 6 digits, password: 6–128 }` | `200 { token, user }` (logged in). `400` for a wrong or expired code; a code works once and stops after 5 wrong tries |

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
| POST | `/submissions` 🔒 | `{ problemSlug, language, code, roomId? }` | `201 { submission: Submission }` (judged against ALL tests). **Contest** submissions: `202 { submission: { ...Submission, state: "queued", position } }`, judged in the background; `429` if you already have `SUBMIT_MAX_PENDING` (2) waiting in that contest |
| GET  | `/submissions/mine` 🔒 | — | `200 { submissions: Submission[] }` (last 50) |
| GET  | `/submissions/:id` 🔒 | — | `200 { submission: { ...Submission, position } }` (your own only, else 404). Poll while `state` is `queued` or `running`; `position` is your place in line (1 = next), `null` once running |

**Submission queue (contests).** A contest submission is saved straight away with `state: "queued"` and its `createdAt` (the time Submit was pressed). Background workers judge queued submissions oldest first (`queued → running → done`; `error` after repeated server failures, never scored). The submit time is what counts, so a submission made before the end is scored even if it's judged after. Queued and running submissions have no `verdict` or `score` and don't count on the leaderboard yet. A restart puts `running` submissions back in line. `Submission.state` is `"done"` for everything judged straight away (practice, battles, assessments) and for older submissions.

**Login limits.** `/auth/login` and `/auth/register` allow `AUTH_IP_LIMIT` (2000) requests per network address per 15 min, since a whole college can share one address; addresses in `RATE_LIMIT_ALLOW_IPS` are never limited. Wrong passwords are limited per account: after `LOGIN_FAIL_LIMIT` (10) in 15 min, that account's logins get `429` (successful logins don't count).

`/judge/run`, `/judge/run-samples` and `/submissions` return `409` ("Dry Run in progress…") while the user has a contest Dry Run timer running.
`/judge/run` and `/submissions` are limited to 20 per user per minute (`429`). When the judge queue is full they return `503` ("Judge is busy").
With a `roomId`, `/submissions` returns `404` for an unknown room, `403` if you're not a player, and `400` if the battle isn't in progress or the problem is wrong.

### Matches (Day 2)
| Method | Path | Response |
|---|---|---|
| GET | `/matches/mine` 🔒 | `200 { matches: Match[] }` (last 20, players populated) |
| GET | `/matches/:id` | `200 { match: Match }` |

```ts
Match = { id, roomId, problemSlug, players: { id, username }[], winnerId: string | null, reason: "solved"|"timeout"|"forfeit",
          progress, ratingChanges: { [userId]: { before, after, delta } } | null, startedAt, endedAt,
          bot: { username, rating } | null, botWon: boolean, unranked: boolean }
// CPU opponent matches: players = [the human], bot set, unranked. Result for the human: winnerId === me → win, botWon → loss, else draw
```

### Players (Day 4)
| Method | Path | Response |
|---|---|---|
| GET | `/leaderboard?limit=50` | `200 { players: (Profile & { rank })[] }` sorted by rating, then wins |
| GET | `/users/:username` | `200 { user: Profile, stats: { rank, matches, winRate, solved }, recentMatches: ProfileMatch[], ratingHistory: { at, rating }[] }` |

```ts
Profile = { id, username, rating, wins, losses, draws, createdAt }      // never includes email
ProfileMatch = { id, problemSlug, opponent: { id, username } | { username, rating, bot: true } | null, unranked: boolean, result: "win"|"loss"|"draw", reason, ratingDelta, ratingAfter, endedAt }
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
| POST | `/contests/remix` 🔒 | `{ contests: string[2–4] (LeetCode, Codeforces or CodeChef, as for /plan), count: 2–8, picks?, poolSize? }`. `picks` is the /plan result, with `statement` and `examples?: { input, output }[≤5]` (the original's examples, pasted) added to Codeforces picks; Codeforces picks without a statement are skipped. Without picks the server plans itself. The AI (Adaption Labs or Claude) rewrites each one with a new name, story and stdin/stdout format, plus a C++ solution and generators. **Before a problem is kept, the server checks it** (see *AI-made problem checks* below); a failed check is retried once, then the question is skipped with the reason. Saved as the caller's unlisted challenges. 5 requests per 10 minutes | `201 { problems: { slug, title, difficulty, tests, slowestMs, checks: AiChecks, from: { title, contest } }[], failed: { from, reason }[], poolSize }`. `from` and `checks` are host-only. 400 for a bad contest or missing AI access |
| POST | `/challenges/generate` 🔒 | `{ solution: {language, code}, generator: {language, code}, count (1–50), samples?: {input, output}[], timeLimitMs?, memoryLimitMb? }`. The generator gets the test number `i` on stdin and prints one input; the accepted solution's output becomes the expected output. It must pass `samples` first (else 400). The solution runs **twice** on every input and a test is kept only if both runs finish OK with the same output; dropped inputs are replaced by generating more (`i` = count+1, …, at most 3 × count tried). All tests together stay under 8 MB (inputs + outputs); a test that would pass that is left out. If the solution crashes or gives different answers on **any** input, no tests are returned (`untrusted: true`): usually the generator breaks the problem's limits. Nothing is saved | `200 { tests: { n, input, output, timeMs }[], skipped: { n, reason }[], duplicates, requested, crashed, unstable, untrusted, maxTimeMs }` or `{ compileError, stage: 'generator'\|'solution', tests: [] }` |
| POST | `/challenges/auto-tests` 🔒 (AI limit: 20 per 10 min) | `{ solution: {language, code}, statement: { title, description, inputFormat, outputFormat, constraints }, count (1–50), samples?, timeLimitMs?, memoryLimitMb? }`. "Generate tests with AI": the AI reads the statement and the accepted solution and writes a C++ input generator and a validator (exit 0 only for inputs that follow the format and every constraint). The validator must accept every sample; generated inputs it rejects are dropped; the rest go through the same strict checks as `/challenges/generate`. One retry with feedback. 400 without a statement or when the solution fails a sample; 502 if the AI fails. Nothing is saved | Same as `/challenges/generate`, plus `rejected`, `attempts`, `generator`, `validator`, `failed?` |

### AI-made problem checks

The AI only writes text and code. Every check below is run by our server and judge, and `AiChecks` records only what they measured:

1. **Original examples.** The AI converts the original problem's examples to the new input format. Its solution must print the original expected answers (from the source site, or pasted by the host for Codeforces), compared by value: brackets, commas and quotes are ignored, so LeetCode's `[1,2]` equals `1 2`. A question without examples with answers is skipped.
2. **Brute force.** A separate AI call gets only the new statement and formats (never the solution) and writes a brute-force program. The solution and the brute force must print the same output on at least 20 different small generated inputs.
3. **One answer.** Problems that accept several outputs are rejected: if the original's wording says so ("in any order", "print any of them", …, checked by our code before any AI call) or the AI flags it.
4. **As before:** compiles, samples run, at least 3 hidden tests within the time limit.

`AiChecks` (host-only, on `GET /challenges/:slug` as `aiChecks` and in the remix result as `checks`): `{ provider, compiles, originalExamples: { passed, total }, bruteAgreement: { inputs }, singleAnswer, samples, tests, slowestMs, timeLimitMs, dryRunInputs, attempts (1 or 2), checkedAt }`.

Each AI-made problem also keeps up to 6 small inputs (input ≤ 80 characters, output ≤ 40, never a sample) with outputs from the verified solution, as Dry Run inputs. They are never sent to solvers, Dry Run uses them before small hidden tests, and they are dropped if the author replaces the reference solution.

### Saved remixes and the Contest Assistant (all 🔒, owner-only: another user gets 404)

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/remix-sessions` | `{ contests: string[2–4], count: 2–8, contestSlug? }` (contests as for `/contests/remix/plan`). Pools every question and saves the session; nothing is built yet. 10 per minute | `201 { session: RemixSessionView }` |
| GET | `/remix-sessions?contest=slug` or `?unlinked=1` | — | `200 { session: RemixSessionView \| null }`: the caller's latest session for that contest, or (`unlinked=1`, used by a new contest page in any browser) their latest session not yet linked to a contest, updated in the last 7 days and not dismissed |
| POST | `/remix-sessions/:id/dismiss` | — "Start a new remix": the session stays saved but isn't reopened on a new contest page | `204` |
| GET | `/remix-sessions/:id` | — | `200 { session }`. Poll this while `build.status` is `running` |
| POST | `/remix-sessions/:id/statements` | `{ index, statement (40–20000 chars), examples?: {input, output}[≤5] }`: a Codeforces question's pasted statement | `200 { session }` |
| POST | `/remix-sessions/:id/contests` | `{ contest }`: add another contest's new questions to the pool | `200 { session }` |
| POST | `/remix-sessions/:id/link` | `{ contestSlug }` (a contest the caller owns): once it starts, the session is locked | `200 { session }` |
| POST | `/remix-sessions/:id/build` | — Builds the first `count` usable picks **in the background** (failures take backups) | `202 { session }`. `409` if this session is already working, or was built already |
| POST | `/remix-sessions/:id/retry` | — Requeues work a server restart interrupted | `202 { session }` |
| POST | `/remix-sessions/:id/chat` | `{ message (≤1000), problems: slug[≤10] }`: the editor's current problem list, in order (P1, P2, …) | `200 { reply: { text, kind: 'info'\|'no'\|'question'\|'preview'\|'error' }, session }` |
| POST | `/remix-sessions/:id/use` | `{ index }`: [Use this] on a preview. Atomic: a second click gets `409` | `200 { add?: {slug,title,difficulty}, remove?: slug, updated?: {slug,title,difficulty}, session }` |
| POST | `/remix-sessions/:id/keep-old` | `{ index }`: [Keep the old one] | `200 { session }` |
| POST | `/remix-sessions/:id/try-another` | `{ index }`: [Try another] (rejects the preview, runs the same request again) | `200 { reply, session }` |
| GET | `/challenges/ai-status?slugs=a,b` | — The caller's own AI-made problems among `slugs` (≤20) | `200 { problems: { [slug]: { title, checks: AiChecks, hostCheck: { at } \| null, source: { site, url, title, contest } \| null } } }` |
| POST | `/challenges/:slug/host-check` | — Author only: "I've checked this" | `200 { challenge }` (with `hostCheck: { by, at }`) |

Routes that can start AI calls (`build`, `retry`, `chat`, `try-another`) share a limit of 20 per user per 10 minutes.

`RemixSessionView`: `{ id, contestSlug, contests: {label, site, key}[], count, pool: PoolItem[], themes: { used[], rejected[] }, chat: { role: 'host'|'assistant', text, kind, item?, at }[], build: { status: 'idle'|'running'|'interrupted', want, startedAt, finishedAt }, left: { easy|medium|hard: { total, ready, needStatement, rejected, seen } }, built: { [slug]: { title, difficulty, tests, checks, hostChecked } } }`.
`PoolItem`: `{ index, key, site, title, difficulty, url, contest, tags?, needsStatement, state, step?, reason?, theme?, problemSlug?, replaces?, restyle?: { theme, title, description, sampleExplanation } }` with `state` one of `unused`, `queued`, `building` (`step` says which part), `offered` (a preview), `in_use`, `rejected`, `failed` (`reason`), `interrupted`. `title`/`url`/`contest` are the original question (host-only).

**Contest Assistant rules.** The AI turns each message into ONE action, validated with a Zod schema: `replace` (P*n*, optional difficulty or topic), `restyle` (P*n*, new story only), `restore` (R*n*), `status`, `clarify` or `decline`. The server runs it and writes every reply:
- Counts and availability come from the pool ("4 medium problems are left after this one"; a warning at 1). Codeforces questions still needing a statement are counted separately. The AI never sees or writes a count; a clarifying question containing digits is replaced by a fixed one.
- A replacement is built in the background and offered as a preview; the old problem stays until [Use this]. Questions already in use, offered or rejected are never picked; rejected ones come back only on `restore`.
- Topics use the source site's tags (only Codeforces gives them); questions without tags are reported as such, never guessed.
- When nothing is left at a difficulty: "No. These contests had *n* medium problems and you've seen all *n*." plus options (add a contest link, another difficulty, bring back a rejected one). No new problem is invented. A problem that fails its checks gets "I couldn't build a correct version of this problem, so I won't add it."
- Every problem gets a theme from a fixed server list of 36; a theme used or turned down in a session is never used again in it.
- A story-only change keeps the input/output formats, constraints, samples' inputs and outputs, tests and solution identical; only the title, statement and first sample's explanation change.
- Once the linked contest starts, every change is refused ("No. The contest has started, so its problems are locked.").
- A server restart marks queued and building work `interrupted`, with a chat note; `retry` continues it.

**Host checking.** AI-made problems (with `aiChecks`) start unchecked ("AI-made: not checked by you yet"). `host-check` records who and when. Any later change to the title, statement, formats, constraints, samples, tests, limits or reference solution (through `PUT /challenges/:slug` or a story change) clears it. Labels, checks and the source are only in author endpoints, never in problem or contest views for solvers.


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
| POST | `/contests` 🔒 | `{ title, description?, startsAt (ISO), durationMinutes (10–20160), visibility: "public"\|"private", problems: { slug, points (1–1000) }[] (1–10), proctored?, maxWarnings?, maxAwaySec? (0 = off, or 5–600), dryRun?: DryRunSettings, dryRunInputs?: { slug, input (≤ 80 chars), output? (≤ 40) }[] (≤ 60), moderators?: string[] (usernames, ≤ 10) }` | `201 { contest: ContestSummary & { joinCode } }`. `400` with a clear message if Dry Run is on and a problem has too few inputs |
| GET | `/contests/:slug` | token optional | `200 { contest: ContestSummary & { description, problems: ContestProblem[] \| null, totalPoints, joinCode? (owner), dryRun: DryRunSettings, dryRunInputs? (owner only), serverNow } }` |
| PATCH | `/contests/:slug` 🔒 owner or moderator | any create field | upcoming: anything · running: title/description/extend only (`409` otherwise, incl. any Dry Run field) · ended: `409`. `moderators` (the full new list of usernames) can only be sent by the owner (`403` for moderators) at any time before the end A change to the start or end time sends `contest:update`, so open contest pages show the new end time |

**Moderators.** The owner adds up to 10 moderators by username (`400` for an unknown user, the owner, or someone who joined as a participant). The owner and moderators are the *host team* (`canManage`): they can edit the contest (keeping the owner's unlisted challenges in it), see its problems before the start, get the host view of the leaderboard (warnings, removals, events), let removed participants back in, see the join code and the host's Dry Run inputs, and download the results. Moderators can't join or take part, delete the contest, or change moderators. The contest shows up in their `?status=mine` list.
| DELETE | `/contests/:slug` 🔒 owner | — | `204` (only before it starts, if it has participants) |
| POST | `/contests/:slug/join` 🔒 | `{ code? }` | `200 { joined: true }`. Private needs the code (case-insensitive). The owner can't join. Not after the end |
| GET | `/contests/:slug/leaderboard` | token optional | `200 { status, judging, problems: { slug, points }[], rows: { rank, user, score, solved, timeMs, problems?: { [slug]: { score, attempts, solved, dryRun?: { state: "partial"\|"full", pct } } } }[] }` | `judging` = contest submissions still waiting to be judged; after the end, results are final when it's 0. Worked out at most every `LEADERBOARD_CACHE_MS` (3 s) per contest.
| GET | `/contests/:slug/problems/:problemSlug` | token optional | `200 { problem: Problem, points, my: { score, attempts, solved, dryRun? } \| null, dryRun: DryRunSettings }` |
| GET | `/contests/dry-run/counts?slugs=a,b` 🔒 | — | `200 { counts: { [slug]: { smallHidden, needsOutput } }, limits: { input: 80, output: 40 } }` (contest editor) |
| GET | `/contests/:slug/problems/:problemSlug/dry-run` 🔒 | — | `200 { settings: DryRunSettings, unlocked, attempt: DryRunAttempt \| null, serverNow }` (`400` if the contest has no Dry Run) |
| POST | `/contests/:slug/problems/:problemSlug/dry-run/start` 🔒 participant | — | `201 { attempt, serverNow }` (or `200` with the same attempt if already started). Needs an AC submission; not the host; running contest only |
| POST | `/contests/:slug/problems/:problemSlug/dry-run/answer` 🔒 participant | `{ slot: 0\|1, answer }` | `200 { correct, retry, attempt, serverNow }`. `409` after the deadline, or if that input is already answered (double clicks never score twice) |
| POST | `/contests/:slug/problems/:problemSlug/dry-run/skip` 🔒 participant | — | `200 { attempt, serverNow }` (keeps what was earned) |
| POST | `/contests/:slug/violations` 🔒 participant | `{ type: "fullscreen_exit"\|"tab_hidden"\|"window_blur"\|"left_page"\|"page_unload"\|"copy_paste"\|"back" }` | `200 { warnings, maxWarnings, disqualified, removedFor, counted, ignored?, awayMs? }` (proctored contests only, else 400). `back` = looking at the tab again |
| POST | `/contests/:slug/participants/:userId/reinstate` 🔒 host | `{ warnings }` (0 to maxWarnings − 1) | `200 { reinstated, warnings, maxWarnings }`: lets a removed participant back in (clears the removal, sets warnings, `me.reinstatedAt`). `409` if not removed, `400` after the end |
| POST | `/contests/:slug/finish` 🔒 participant | — | `200 { finishedAt, score }`: "Submit and leave". The score is final; later submissions and Dry Runs return 403. Repeating it is harmless |

```ts
ContestSummary = { slug, title, owner: { id, username }, startsAt, endsAt, status: "upcoming"|"running"|"ended", visibility,
                   proctored: boolean, maxWarnings: number, maxAwaySec: number, problemCount, participantCount, joined, isOwner, isModerator, canManage, moderators?: { id, username }[] (host team only) }
// GET /contests/:slug also returns me: { warnings, disqualified } | null for participants
// leaderboard rows add: disqualified (rank null, sorted last), and for the host only: warnings, events[]
ContestProblem = { index, slug, title, difficulty, points, my: { score, attempts, solved, dryRun?: { state, pct } } | null }
DryRunSettings = { enabled: boolean (default false), codeShare: 50–90 (default 80), timerSec: 0 (no timer) or 30–600 (default 90),
                   wrongRule: "one_attempt" | "retry" | "unlimited" }   // locked once the contest starts
DryRunAttempt = { status: "running"|"finished", finishReason: "answered"|"skipped"|"expired"|null, startedAt, deadline, earnedPct, totalPct,
                  wrongRule, noTimer, slots: { input, state: "pending"|"correct"|"wrong"|"retry"|"retry_correct"|"retry_wrong", answer, wrongTries, retryInput, retryAnswer }[2] }
// expected outputs are never sent during the contest (after it ends: slots[].expected)
```
**Dry Run (contests only):** with `dryRun.enabled`, a submission scores `points × codeShare/100 × passed/total`. After an AC, the participant may start the
Dry Run once per problem (unique index): the server picks 2 inputs (the host's first, then small hidden tests: input ≤ 80 chars, output ≤ 40, never a public
sample) and sets `deadline = min(now + timerSec, endsAt)`, or `endsAt` with no timer (`timerSec: 0`; Run and Submit stay locked until it is answered or skipped). Each correct answer (compared like the judge: line endings and trailing spaces ignored) adds
`(100 − codeShare) / 2` % of the points; with `retry`, a wrong answer reveals a new input worth half of that; with `unlimited`, a wrong answer keeps the same input open (`wrongTries` +1, answer reply has `tryAgain: true`) and a later correct answer still earns the full share. Expected outputs are worked out on the server
(official problems: the seed `solve()` in a worker with a 5 s limit; challenges: the reference solution in the judge; otherwise the host types them).
Each problem needs 2 inputs (4 with `retry`). Leaderboard and `my` include the Dry Run points; a correct answer counts as a score improvement for tie-breaks.
**Proctoring (Day 6):** `proctored` (default **true** for new contests) and `maxWarnings` (1–10, default 3) are set on create and editable until the start.
While running, a participant's browser reports violations. `copy_paste` is logged but **not counted**. Counted events within 1 s of the previous one are merged (the browser already merges events from one time away).
**Away limit:** with `maxAwaySec > 0`, leaving the tab (`tab_hidden`, `window_blur`, `left_page`, `page_unload`) starts an away clock on the server; `back` stops it, and away longer than the limit removes the participant (`removedFor: "away"`). A server sweep every 5 s also removes anyone who never comes back (3 s grace). The browser sends one warning per time away. `me` and host leaderboard rows carry `removedFor` (`"warnings"`|`"away"`); every row has `finished` (submitted and left).
At `maxWarnings` the participant is **disqualified**: `POST /submissions` and `/join` return 403, and they're ranked last as DQ. Counting uses atomic updates (safe when reports arrive together).

**Who sees problems:** the owner always, participants once it starts, and everyone once it ends.
**Submitting:** `POST /submissions` with `contestSlug` (not together with `roomId`). The contest must be running and you must have joined. **Every test runs** and
`submission.score = round(points × passed / total, 2)`. **Scoring:** best score per problem, summed. Ties go to the earliest time of the last score improvement
(from the contest start). Ranks are 1, 1, 3 style.

### Health
`GET /health` → `{ ok, db: "up"|"down", judge: { mode, ready, languages: { python: "ready", … }, problems: string[], queue: { active, waiting, completed, rejected } } }`

The judge runs `JUDGE_MAX_CONCURRENCY` programs at once (default: the server's cores − 2, 2–32). Interactive work (Run, Run samples, battles) goes ahead of queued contest submissions; `queue` in `/health` shows `active`, `waiting` (interactive), `background` (contest submissions) and `concurrency`. Only interactive work gets `503` judge busy, after `JUDGE_MAX_QUEUE` (default 12 × concurrency, at least 50) are waiting.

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
| `queue:join` | `{ difficulty?: "easy"\|"medium"\|"hard" }` | `{ position, rating, min, max }` when queued, `{ matched: true, roomId }` when matched at once, `{ queued: false }` if the player left, disconnected or entered a room while their rating was looked up. The rating comes from the API, never the client. A second join while the lookup runs shares it (latest difficulty wins) |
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
| `match:found` | `{ roomId, bot?: true }` (both queued players get it, then they call `room:join`). **CPU opponent:** after `BOT_WAIT_SEC` (default 30) with no human match, the player gets a room with a bot (`bot: true`) rated within ±50. Human matches always come first. The bot is ready at once and simulates submissions through `battle:progress` (solve time at 1200: easy ~6, medium ~10, hard ~14 min; ~15% faster per +200 rating, ±35%; `BOT_SPEED` divides it). If the human leaves a waiting room, the room is deleted |
| `queue:status` | `{ rating, min, max, botWaitSec: number \| null }`: the player's current search range, sent on join and whenever it widens (±100, then +50 every 5 s). Two players match only if their gap fits **both** ranges; the closest rating wins, then the longest wait. The queue is re-checked every second |
| `room:state` | `RoomState` (sent to the room on every change) |
| `room:chat` | `{ from: string, text, at: number }` |
| `room:countdown` | `{ seconds }` (when both players are ready: 3, 2, 1. Cancelled if someone unreadies or disconnects) |
| `room:error` | `{ error }` (e.g. couldn't load a problem from the API) |
| `battle:start` | `{ roomId, problemSlug, startedAt, durationSec }` |
| `battle:progress` | `{ userId, passed, total, verdict, attempts }` (sent to both players; the client filters to the opponent) |
| `battle:end` | `{ roomId, winnerId: string \| null, reason: "solved"\|"timeout"\|"forfeit", progress }` |
| `contest:update` | `{ slug, at }` (Day 6, to watchers of a contest at most every 500 ms, after a judged contest submission; refetch the leaderboard) |
| `battle:rated` | `{ roomId, matchId, ratingChanges: { [userId]: { before, after, delta } }, unranked?: true }` (Day 4, a moment after `battle:end`, once the API has recorded the match). CPU matches: `ratingChanges: {}`, `unranked: true` |

```ts
OnlineUser = { userId, username }
RoomState = {
  id, status: "waiting" | "countdown" | "in_progress" | "finished",
  difficulty, hostId,
  players: { userId, username, ready: boolean, connected: boolean, disconnectDeadline?: number, isBot?: true, rating?: number }[],  // max 2; isBot + rating only for the CPU opponent
  unranked: boolean,   // true with a CPU opponent: no Elo or W/L/D change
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
| realtime → API | `GET /api/internal/users/:id/rating` → `{ rating }` (400 bad id, 404 unknown user) | fair matchmaking: the player's current rating when they join the queue. Realtime uses 1200 if the API is down or slow (2 s) |
| realtime → API | `GET /api/internal/problems/:slug/test-count` → `{ total }` (samples + hidden; never the tests) | the CPU opponent's progress (e.g. 8/13) |
| realtime → API | `POST /api/internal/matches` `{ roomId, problemSlug, players, winnerId, reason, startedAt, endedAt, progress, bot?: { username, rating }, botWon?: boolean }` → `{ match }` | record the finished match and apply Elo + W/L/D once (idempotent per roomId). Realtime then emits `battle:rated`. With `bot`: `players` is just the human, `winnerId` is the human or null, `botWon` says the bot won; never rated |

| API → realtime | `POST /internal/contest-update` `{ slug }` | Day 6: a contest submission was judged, so throttled `contest:update` to watchers |

Wrong or missing key → `401`.

---

## 4. Production routing (Day 5)
Behind nginx everything is **same-origin**: `/` serves the SPA, `/api/*` goes to the API, and `/socket.io/*` goes to realtime (WebSocket upgrade).
The client falls back to `'/api'` and `window.location.origin` when `VITE_API_URL` / `VITE_REALTIME_URL` are empty.
Every API response carries an `x-request-id` header, which also appears in the API logs.
