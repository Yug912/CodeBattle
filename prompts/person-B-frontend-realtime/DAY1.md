# Person B — Day 1: App Shell, Auth UI, Editor, Socket Lobby + Rooms ✅

**Goal for the day:** a logged-in user can practice any problem in a real editor, see who's online, queue for a match or make a private room, chat, and ready up. All of it runs against Person A's live API and your own realtime service.

**Status:** done and verified (production build passes, the two-browser run in Chrome passes, and the socket E2E passes).

---

## Part 1 — Realtime service (`realtime/`, ≈3.5 h)

### Setup
- Plain `node:http` + `socket.io` (no Express needed). Port **4001**.
- `.env`: `JWT_SECRET` **identical to the API's**, plus `CLIENT_ORIGIN` for CORS

### Auth (`src/auth.js`)
`io.use(socketAuth)` verifies the API's JWT from `handshake.auth.token` and sets `socket.data.user = { userId, username }`. A bad or missing token → `connect_error("unauthorized")`.

### State (in memory, `src/state/`)
| Store | Key idea |
|---|---|
| `Presence` | `userId → Set<socketId>`. **Multi-tab safe**: a user is "offline" only when their last tab closes |
| `RoomStore` | `rooms` plus a `userRoom` index, so **one room per user** is enforced. 6-char codes, case-insensitive. Max 2 players. Host passes to the other player when the host leaves |
| `MatchQueue` | FIFO. `"any"` matches every difficulty. Two "any" players default to easy |

### Socket channel design (important)
Every socket joins `user:<id>`. To put a *user* in a room we call `io.in('user:<id>').socketsJoin('room:<id>')`, so **all their tabs** join the room and both matched players get `match:found` even though only one of them triggered it.

### Events
`lobby:join`, `queue:join/leave`, `room:create/join/leave/ready/chat`. Every handler goes through `wrap()`: one ack shape `{ ok, ...data } | { ok:false, error }`, unexpected errors logged and answered with "Server error", and missing acks tolerated.

- Chat: trimmed, 500-char max, 300 ms per-socket throttle
- Leaving or disconnecting before a battle resets both players' `ready` (no surprise starts)

## Part 2 — Client (`client/`, ≈4.5 h)

### Stack
Vite 8 · React 18 · React Router 6 · **Tailwind v4** (`@tailwindcss/vite`, `@import "tailwindcss"`) · `@monaco-editor/react` · `socket.io-client`

> **Tailwind v4 gotcha:** `@apply btn` fails if `btn` is defined in `@layer components`. Shared classes (`btn`, `btn-primary`, `card`, `input`, `label`) are declared with **`@utility`** in `src/index.css`.

### Structure
```
src/
├── lib/api.js            fetch wrapper → ApiError(message, status, details); 401 → auto logout
├── lib/format.js         verdict labels/colours, safe mini-markdown, mm:ss
├── context/AuthContext   token in localStorage, restores the session via /auth/me
├── context/SocketContext one socket per session, status, online list, emit() → Promise
├── context/ToastContext
├── components/Workspace  Monaco + language picker + Run/Submit + results (shared by Practice and Battle)
├── pages/AuthPage        login + register in one component, per-field errors from details[].path
├── pages/Lobby           quick match (with a live search timer), private room, join by code, online list
├── pages/Problems, Practice
└── pages/Room            waiting room: player cards, ready toggle, chat, countdown overlay
```

### Key decisions
- **`emit()` returns a Promise** (`socket.timeout(6000).emit(..., ack)`), so pages use `try/await/catch` and every error becomes a toast
- **`useSocketEvent(event, handler)`** keeps the latest handler in a ref, so listeners never go stale and never double-subscribe
- `match:found` is handled **globally** in `SocketProvider` (it navigates to the room), so it works from any page
- Problem text: HTML is escaped first, then `**bold**` and `` `code` `` are applied. It's safe to `dangerouslySetInnerHTML` without adding a markdown library.
- Monaco shortcuts: **Ctrl/⌘+Enter** = Run, **Ctrl/⌘+Shift+Enter** = Submit

### 🐞 Bugs the browser test caught (fixed, worth remembering)
1. **`useEffect(() => ref.current?.scrollIntoView())` crashed the room page.** New Chrome returns a *Promise* from `scrollIntoView`, and React treated it as a cleanup function ("destroy is not a function"). **Rule: always use braces in effect bodies.**
2. **`useEffect(() => setUnauthorizedHandler(logout))`** returned `logout`, so React called it as the cleanup, which **logged the user out on every page load in StrictMode**. Same fix.

## ✅ Verify
```bash
cd realtime && npm run dev     # :4001
cd client && npm run dev       # :5173, then register in two browser profiles
```

## Handoff to Person A
- Need `INTERNAL_KEY` for Day 2 (it's the same value in both `.env` files)
- Need `GET /problems/random?difficulty=` (already exists)
