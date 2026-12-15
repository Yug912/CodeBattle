# Person B — Day 2: The Battle ✅

**Goal for the day:** both players ready → 3-2-1 → the same problem appears for both, a timer runs, each side sees the other's progress live, and the first AC wins. The result is shown and recorded.

**Status:** done and verified (socket E2E covers solved, forfeit, and timeout, and a two-browser Chrome run went through WA → progress → AC → Victory/Defeat modals → match history).

---

## Part 1 — Battle lifecycle (`realtime/src/battle.js`, ≈3 h)

```
waiting ──both ready──▶ countdown (3,2,1) ──problem fetched──▶ in_progress ──▶ finished
   ▲                        │ unready / disconnect                 │ AC · timer · forfeit
   └────────────────────────┘
```

| Step | Detail |
|---|---|
| Countdown | `room:countdown {seconds}` every second. **Cancelled** if anyone unreadies or disconnects |
| Pick problem | `GET /api/problems/random?difficulty=&excludeSolvedBy=<both ids>`. If the API is down: back to `waiting`, readies reset, `room:error` toast |
| Race guard | re-checks `status === 'countdown'` **after** the await, since someone may have unreadied during the fetch |
| Start | `battle:start { roomId, problemSlug, startedAt, durationSec }`, and an `endTimer` set for `durationSec` |
| Progress | `room.progress[userId] = { passed (best so far), total, verdict, attempts }` |
| End | `battle:end { winnerId, reason, progress }`. Clears all timers, **frees both players** (they can queue again right away), and the room object stays for 10 min so a refresh can still show the result |
| Record | `POST /api/internal/matches`, retried once after 2 s. The API side is idempotent |

**Timeout rule:** the player with more tests passed wins, and equal is a draw (`winnerId: null`).

### Internal HTTP endpoints (`realtime/src/index.js`)
`x-internal-key` is checked with `timingSafeEqual`.
- `GET /internal/rooms/:id`: the API checks membership, status, and problem before judging
- `POST /internal/submission`: the API pushes a verdict, which emits `battle:progress`, and an AC ends the battle

## Part 2 — Battle UI (`client/`, ≈4 h)

`pages/Room.jsx` switches between the **waiting room** and the **battle view** based on `room.status`.

**Battle view layout:**
```
┌ BattleHeader: [you ▓▓▓░░ 3/13] [ 12:41 ] [opponent ▓░░░ 1/13 · 2 tries] [Forfeit] ┐
├──────────── ProblemView ─────────────┬────────── Workspace (Monaco) ─────────────┤
│                                      │                                          │
├──────────── Chat ────────────────────┤  Result / Custom input                   │
└──────────────────────────────────────┴──────────────────────────────────────────┘
```

- **Timer** is computed from the server's `startedAt + durationSec` (never a client-side countdown that drifts). It turns red under 60 s.
- **Progress bars** come from `room.progress` (in every `room:state`) plus toasts on `battle:progress` for the opponent
- Submissions send `roomId`. The verdict shows in your result panel at once, and the opponent sees it over the socket.
- **ResultModal**: 🏆 / 💀 / 🤝 with the reason. "View code" keeps the editor visible (read-only after the end). "Back to lobby" goes home.
- After `battle:end`: `refreshUser()` so the navbar W/L is up to date, and the lobby's **Recent battles** list reads `GET /matches/mine`

## ✅ Verified
- e2e: countdown emitted · battle starts on an easy problem · WA → opponent progress (attempts=1) · AC → `battle:end solved` · match stored · W/L updated
- Chrome: both players saw the countdown overlay, the problem, Monaco, live progress, and Victory/Defeat
