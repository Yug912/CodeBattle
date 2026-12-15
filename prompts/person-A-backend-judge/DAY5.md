# Person A — Day 5: Tests, Security, Deploy ✅

**Goal for the day:** an automated test suite for everything the API promises, production-grade logging and shutdown, and a Docker image that runs the judge safely in production.

**Status:** done and verified. **44 tests** pass in local judge mode, the judge tests also pass against the real Docker sandbox (18/18), and the full production stack was built, started, and played through in Chrome.

---

## 1. Test suite (≈3 h). Vitest + Supertest

> The prompt said Jest. **Vitest** was used instead: it has the same `describe/it/expect` API, but it runs native ES modules (this codebase is ESM), so there's no Babel/experimental-VM setup. Supertest is unchanged.

```
tests/
├── setup.js          env for tests (overrides .env): test DB, secrets, JUDGE_MODE=local
├── helpers.js        app instance, makeUser(), setupDB() (drop + indexes + seed), teardownDB()
├── unit.test.js      Elo, output compare, job queue (concurrency + 503), seed determinism
├── auth.test.js      register/login/me, dupes (case-insensitive), field errors, no user enumeration, 404 JSON
├── problems.test.js  filters, hidden tests never leak, excludeSolvedBy + fallback
├── judge.test.js     AC/WA/TLE/RE(/CE) × python/js/cpp, sample vs hidden reveal, /judge/run,
│                     /submissions, battle checks (404/403/400/400/503) with the realtime service mocked
└── matches.test.js   internal key, Elo once + idempotent retry, draws, leaderboard, profile
```

```bash
npm test               # everything (≈11 s), local judge
npm run test:docker    # judge tests in the real sandbox
TEST_MONGO_URI=mongodb://host/db npm test   # point at another Mongo
```
- `fileParallelism: false`, because the files share one test database that's dropped before and after
- Languages whose toolchain isn't installed are **skipped, not failed** (`it.skipIf`)

## 2. Security hardening (≈1 h)

| Item | Where |
|---|---|
| `helmet()` security headers, `x-powered-by` off | `app.js` |
| **CORS allow-list**: only origins in `CLIENT_ORIGIN` (comma-separated) get CORS headers; server-to-server calls (no Origin) pass | `app.js` |
| Body limit 200 KB (code limit 64 KB) → 413 | `app.js`, `error.js` |
| `TRUST_PROXY` so rate limits see the real IP behind nginx | `env.js` |
| Logs **redact** `authorization`, `x-internal-key`, passwords | `utils/logger.js` |
| Constant-time internal-key comparison (Day 2), hidden tests `select:false` (Day 1), Docker sandbox flags (Day 3) | |

Verified with curl: `Origin: http://evil.example` gets **no** `Access-Control-Allow-Origin`, and `http://localhost:5173` does.

## 3. Structured logging (≈45 min). pino + pino-http

- One JSON line per event in production. In dev it's pretty-printed via `pino-pretty` (dev dependency only), and `silent` in tests.
- Every request gets an **`x-request-id`** (reused from the incoming header if present) that's both logged and returned
- Level follows the status: 5xx → error, 4xx → warn. `/api/health` is not logged (it's noisy).
- Every `console.*` was replaced (db, judge preflight, realtime client, error handler, seed)

## 4. Graceful shutdown

SIGTERM/SIGINT → stop accepting → in-flight requests finish → `mongoose.disconnect()` → exit, with a 10 s hard timeout. `tini` in the image forwards the signals.

## 5. Docker image + production judge (≈1.5 h)

`person-A-backend/Dockerfile`: `node:22-alpine` + **docker-cli** + tini, `npm ci --omit=dev`, a healthcheck on `/api/health`, and it seeds on boot (an idempotent upsert).

**How the judge works in production (the tricky part):** the API container mounts the host's `/var/run/docker.sock` and starts **sibling** containers. A sibling's bind mount resolves on the **host**, so the work dir must have the **same path on host and container**. `docker-compose.prod.yml` mounts `${HOME}/.codebattle-judge` 1:1 (under `$HOME`, so Colima/Docker Desktop on macOS can share it).

> ⚠️ Mounting the Docker socket gives the API root-equivalent power on the host. That's acceptable for a self-hosted box. For multi-tenant hosting, move the judge onto its own VM or use a gVisor/Firecracker runtime.

Verified: inside the prod stack, `/api/health` showed `judge.ready: true` (the self-test ran through sibling containers), and a real battle submission was judged there.

## Deploy options
- **One VM (recommended):** `docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build`. See the root README.
- **Render/Railway:** the API needs a Docker-capable host for the judge. Run the API + judge on a VM and the rest anywhere.
- **CI:** `.github/workflows/ci.yml` runs `npm test`, the Docker-sandbox judge tests (with a Mongo service), and builds every image.
