# Frontend — Day 3: Resilience ✅

**Goal for the day:** refreshes, Wi-Fi drops, closed tabs, and rage-quits never corrupt a battle or lose anyone's code.

**Status:** done and verified (the socket E2E covers disconnect → reconnect → state restored → forfeit by leaving, and a separate test confirmed **the forfeit fires at exactly 30.0 s** after a disconnect mid-battle).

---

## Part 1 — Server (`realtime/`, ≈3 h)

### Grace periods (`battle.markDisconnected / markConnected`)
| Room status | Grace | When it expires |
|---|---|---|
| waiting / countdown | **10 s** | the player is removed from the room (the countdown is cancelled immediately) |
| in_progress | **30 s** | **forfeit**, so the opponent wins with `reason: "forfeit"` |

- `players[].connected = false` plus **`disconnectDeadline`** (epoch ms) is broadcast, so the opponent's UI shows a live "disconnected (0:23)" countdown
- Reconnecting **within** the grace clears the timer and broadcasts `connected: true`
- The grace starts only when the user's **last** tab disconnects (presence is multi-tab aware)

### Rejoin
- On `connection`, if the user is already in a room, the new socket joins that room's channel and is marked connected
- `room:join` by an existing player is allowed **in any status** (it used to reject "Battle already started")
- `lobby:join` returns `currentRoomId`, so the client can always find its way back
- `connectionStateRecovery` (2 min) replays missed events after short network blips

### Explicit forfeit
`room:leave` during `in_progress` → `battle.forfeit()` → the opponent wins.

### Graceful shutdown
SIGINT/SIGTERM → `io.close()` (with a 2 s hard exit).

## Part 2 — Client (`client/`, ≈3 h)

| Feature | Where | How |
|---|---|---|
| **Reconnect banner** | `ConnectionBanner.jsx` | yellow "Connection lost. Reconnecting… Your code is saved locally." |
| **"Reconnected" toast** | `SocketContext` | shown on every connect after the first |
| **Auto-resync** | `Room.jsx` | `connectCount` bumps on each (re)connect, and the room effect re-runs `room:join` → fresh `RoomState` (problem, timer, progress, result) |
| **Expired session** | `SocketContext` | `connect_error: unauthorized` → toast and logout |
| **Drafts** | `lib/drafts.js`, `Workspace.jsx` | `localStorage` key `cb_draft:<roomId or practice>:<slug>:<lang>`. Debounced save (400 ms), **flushed immediately** before Run/Submit and on `beforeunload`. The last-used language is remembered too. "Reset" restores the starter code. |
| **Leave protection** | `Room.jsx` | `beforeunload` prompt during a battle, and the Forfeit button asks for confirmation |
| **Opponent disconnected** | `BattleHeader.jsx` | amber "disconnected (mm:ss)" from `disconnectDeadline` |
| **Toasts for every socket error** | `emit()` rejects → each caller `toast.error(err.message)`; `room:error` is global | |
| **"My room" nav link** | `Navbar.jsx` | appears whenever `currentRoomId` is set |

> The draft flush was added after the browser test showed a fast Run→Submit could beat the 400 ms debounce, which meant the draft was never written.

## ✅ Verified
- e2e: bob sees alice disconnected with a deadline → alice reconnects and rejoins the in-progress battle → bob sees her reconnected → `lobby:join` reports `currentRoomId` → bob leaves → alice wins by forfeit
- separate test: a disconnected player forfeits at 30.0 s
- Chrome: the draft is in localStorage after Run/Submit

## Coming next (Day 4–5)
Profile and leaderboard pages, a rating-change modal, confetti, mobile layout, then Vitest + RTL, socket integration tests in CI, and deploy (Vercel + Render).
