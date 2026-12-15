# Person B — Day 5: Tests + Deploy ✅

**Goal for the day:** realtime and client logic are covered by fast automated tests, and the whole product ships as one `docker compose up`.

**Status:** done and verified. **19 realtime tests** and **14 client tests** pass, the production stack was built and started on :8080, and a two-player battle (desktop vs phone) was played through nginx with no page errors.

---

## 1. Realtime tests (≈3 h). `realtime/tests/`

**Refactor that made it testable:** `src/server.js` exports `createRealtimeServer(overrides)` (build, don't listen). `src/index.js` only checks config, listens, and handles signals. All timers are now config (`COUNTDOWN_SEC`, `BATTLE_DURATION_SEC`, `WAITING_GRACE_MS`, `BATTLE_GRACE_MS`, `FINISHED_ROOM_TTL_MS`), so tests run a whole battle in about 2 s.

| File | Covers |
|---|---|
| `state.test.js` | RoomStore (codes, case-insensitive join, full room, one room per user, rejoin, host hand-off, ready reset, finish), MatchQueue (difficulty matching, `any`, never self), Presence (multi-tab) |
| `socket.test.js` | **real server + real socket.io clients + fake API** (stubbed `fetch`): bad token · presence · queue match · countdown → start (checks `excludeSolvedBy`) · progress · first AC wins · `battle:rated` · late submission 409 · timeout winner · leave = forfeit · reconnect within grace keeps the battle, staying away forfeits · unready cancels countdown · chat trim/guards · internal key |

`npm test` (≈8 s). The older full-stack script is still there: `npm run test:e2e` (needs the API running).

## 2. Client tests (≈2 h). Vitest + React Testing Library + jsdom

| File | Covers |
|---|---|
| `format.test.js` | `miniMarkdown` **escapes HTML** (XSS), paragraphs, `formatClock`, drafts per scope/problem/language |
| `AuthPage.test.jsx` | register → token stored → redirected home · per-field API errors · login error · "Cannot reach the server" |
| `battle-ui.test.jsx` | ResultModal victory (+16, confetti, sound), defeat (names winner, −16), draw + "calculating" placeholder, BattleHeader progress/timer/opponent-disconnected |

The prompt mentioned a "battle reducer". Room state is plain hooks, so the **battle components** were tested instead.

## 3. Production build + routing (≈2 h)

- **Same-origin by default:** the client falls back to `/api` and `window.location.origin` when the `VITE_*` URLs are empty, so the production build needs no hard-coded hosts
- `client/nginx.conf`: SPA fallback, `/api/` → API (120 s read timeout for judging), `/socket.io/` → realtime **with WebSocket upgrade**, immutable caching for hashed assets, gzip, security headers
- `client/Dockerfile`: multi-stage (Vite build → `nginx:1.27-alpine`). The URLs can still be overridden with `--build-arg`.
- `realtime/Dockerfile`: `node:22-alpine`, runs as the `node` user, tini, healthcheck
- Realtime logs are now **pino** JSON (same format as the API)

## 4. Whole stack in one command (root)

```bash
cp .env.prod.example .env.prod          # openssl rand -hex 32 for both secrets
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
open http://localhost:8080
```
Services: `mongo` (volume, healthcheck) → `api` (seeds on boot, judge through the host Docker socket) → `realtime` → `web` (nginx, the only published port).

Verified: web 200, SPA deep link 200, `/api/health` judge ready, socket.io handshake through nginx, and a full battle with Elo.

## 5. CI. `.github/workflows/ci.yml`
backend tests (with a Mongo service) + Docker-sandbox judge tests · realtime tests · client tests + build · then a `docker compose build` of every image.

## Hosting elsewhere
- Static client on **Vercel/Netlify**: build with `VITE_API_URL=https://api.example.com/api VITE_REALTIME_URL=https://rt.example.com` and add that origin to `CLIENT_ORIGIN` in the API and realtime
- Realtime on **Render/Railway/Fly**: needs WebSocket support. A single instance only, since state is in memory (multiple instances would need the socket.io Redis adapter plus shared room state).
