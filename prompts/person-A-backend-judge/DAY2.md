# Person A — Day 2: Battle Integration ✅

**Goal for the day:** a submission made during a battle is checked against the live room, judged, pushed to the realtime service, and the finished match is stored with W/L updated.

**Status:** done and verified by `person-B-frontend/realtime/scripts/e2e.js` (31 checks across API, judge, and realtime) and a two-browser UI run.

---

## 1. Service-to-service auth (≈30 min)

- New env var `INTERNAL_KEY`, which must be the same in `person-A-backend/.env` and `person-B-frontend/realtime/.env`
- `src/middleware/internal.js`: checks the `x-internal-key` header with **`timingSafeEqual`** (no timing leaks), and rejects when the key is empty
- Verified: `POST /api/internal/matches` without the key → 401

## 2. Realtime client (≈30 min)

`src/services/realtime.js`
- `getRoom(roomId)` → `GET {REALTIME_URL}/internal/rooms/:id`, 3 s timeout
- `notifySubmission({ roomId, userId, verdict, passed, total })` → `POST /internal/submission`. Failures are logged, never thrown (the user's submission is already saved).

## 3. Battle-aware submissions (≈1.5 h)

In `controllers/judge.controller.js → submit`, when `roomId` is present, **before judging**:

| Check | Error |
|---|---|
| realtime unreachable | 503 "Battle service unavailable" |
| room doesn't exist | 404 |
| user isn't one of the players | **403** |
| room isn't `in_progress` (e.g. already won) | 400 |
| `problemSlug` ≠ the room's problem | 400 |

Then judge → save → `notifySubmission`. The realtime service decides whether that AC ends the battle.

> **Why check before judging?** Judging costs CPU seconds. Rejecting cheaters first is free.

## 4. Match model + recording (≈1.5 h)

`src/models/Match.js`: `roomId` (**unique**), `problemSlug`, `players[]`, `winner` (null = draw), `reason`, `progress`, `startedAt`, `endedAt`. Index `{ players: 1, endedAt: -1 }` for history queries.

`POST /api/internal/matches` (internal key):
- `updateOne({ roomId }, { $setOnInsert }, { upsert: true })` makes it **idempotent**. Realtime retries once on failure, so the same match must never count twice.
- W/L is updated **only when `upsertedCount === 1`** (first insert). Elo comes on Day 4.
- Validates that the winner is one of the players.

Public: `GET /matches/mine` (last 20, usernames populated) and `GET /matches/:id`.

## 5. Smarter random problem (≈45 min)

`GET /problems/random?difficulty=easy&excludeSolvedBy=<id1>,<id2>`
- Finds slugs either player solved (AC) in the last 30 days, and samples from the rest
- **Falls back** to any problem at that difficulty if they've solved everything (a battle must always get a problem)
- Ignores invalid ObjectIds and caps the list at 2 ids

## ✅ Verified (from e2e.js)
- non-player submit → 403 · wrong problem → 400 · submit after the battle ended → 400
- WA then AC: the opponent gets `battle:progress`, then `battle:end` with `reason: solved`
- match is in `/matches/mine` with the right `winnerId`; winner `wins = 1`, loser `losses = 1`
- `/internal/*` without a key → 401 on both services

## Handoff to Person B
- Contract section 3 (service ⇄ service) is final
- `GET /matches/mine` feeds the lobby's "Recent battles" list
