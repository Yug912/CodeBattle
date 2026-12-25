# Backend — Day 4: Ratings, History, Leaderboard ✅

**Goal for the day:** every finished battle changes both players' Elo exactly once, and the client gets everything it needs for a leaderboard, profile pages, and a "+16" on the result screen.

**Status:** done and verified (unit + HTTP tests in `tests/unit.test.js` and `tests/matches.test.js`, plus a live match that showed 1200 → 1216 / 1184 in the browser).

---

## 1. Elo service (≈1 h). `src/services/elo.js`

```
expected(a, b) = 1 / (1 + 10^((b − a) / 400))
delta = round(K × (score − expected))      K = 32, score: win 1 · draw 0.5 · loss 0
```
| Situation | Result |
|---|---|
| 1200 vs 1200, win | +16 / −16 |
| 1200 vs 1200, draw | 0 / 0 |
| 1000 beats 1400 (upset) | +29 / −29 |
| 1400 beats 1000 (expected) | +3 / −3 |

- Pure functions, so they're trivial to test
- **Floor of 100**, so new players can't be farmed into negative numbers
- `+ 0` turns `-0` into `0` (Math.round(−0.06) is −0, which would print as "-0")

## 2. Applying ratings (≈1.5 h). `controllers/match.controller.js`

`applyRatings()` runs **only when `upsertedCount === 1`**, so the realtime service's retry can never double-count.
- Reads both users, computes the deltas, then `$inc`s `rating` plus `wins` / `losses` / `draws` (new `draws` field on `User`)
- Stores `ratingChanges: { [userId]: { before, after, delta } }` **on the Match**, so history stays correct even after later games
- `POST /internal/matches` now returns the match with `ratingChanges`, which realtime turns into the `battle:rated` socket event

## 3. Leaderboard (≈45 min)

`GET /leaderboard?limit=50` (max 100): sorted by `rating desc, wins desc, createdAt asc` (older accounts win ties), with `rank` included.
New index `{ rating: -1, wins: -1 }` on users, so the query stays fast with many players.
Uses `toProfile()`, which **never includes email**.

## 4. Profiles (≈1.5 h)

`GET /users/:username` (case-insensitive via collation):
| Field | How |
|---|---|
| `stats.rank` | `countDocuments({ rating: { $gt: mine } }) + 1` (one cheap indexed count) |
| `stats.winRate` | wins / (wins + losses + draws) |
| `stats.solved` | `distinct('problemSlug', { user, verdict: 'AC' })` |
| `recentMatches` | last 20, from *my* point of view: opponent, result, my `ratingDelta` |
| `ratingHistory` | oldest → newest `{ at, rating }`, starting from the first match's `before`, ready for a chart |

The match index `{ players: 1, endedAt: -1 }` from Day 2 makes this query cheap.

## ✅ Verified
- `tests/unit.test.js`: Elo symmetry, upset vs expected, floor, no −0
- `tests/matches.test.js`: 401 without the key · first record +16/−16 · **retry is a no-op** · draw increments `draws` and moves ratings toward each other · leaderboard order and no email · profile stats/history/chart · unknown user 404
- Browser on the production stack: the victory modal showed `1200 → 1216 (+16)`, and the leaderboard and profile matched

## Handoff to the frontend
- `battle:rated` is the event to listen for (the contract is updated)
- `/leaderboard` and `/users/:username` are live
