# Backend — Day 1: Foundation, Auth, Problems, Judge v1 ✅

**Goal for the day:** by evening, the frontend can register, log in, list and open problems, run code, and submit it against hidden tests, all through real endpoints and with no mocks.

**Status:** done and verified (every endpoint was exercised with curl, and the judge smoke test passes in both local and Docker modes).

---

## 1. Project setup (≈30 min)

| Task | File(s) | Notes |
|---|---|---|
| Node ESM project with `dev` (`node --watch`), `seed`, `judge:smoke` scripts | `package.json` | Node ≥ 20 (uses built-in `fetch` and `--watch`) |
| Env loading + validation | `src/config/env.js` | Fails fast if `JWT_SECRET` is missing |
| Mongo connection | `src/config/db.js` | 5 s server-selection timeout, so a missing DB fails loudly |
| Local Mongo | `docker-compose.yml` | `docker compose up -d` |
| `.env.example` | | `JWT_SECRET` **must equal** realtime's |

**Why Express 5:** async route errors reach the error handler automatically, so no `asyncHandler` wrappers are needed.

## 2. Error handling + validation (≈30 min)

- `src/utils/HttpError.js`: `badRequest / unauthorized / forbidden / notFound / conflict`
- `src/middleware/error.js`: one response shape everywhere, `{ error: { message, details? } }`. It maps Mongo duplicate-key errors (11000) to 409 and oversized bodies to 413, and never leaks stack traces.
- `src/middleware/validate.js`: Zod schemas, with errors returned as `details: [{ path, message }]`. **The frontend uses `path` to show errors under each form field.**

## 3. Auth (≈1.5 h)

| Endpoint | Behaviour |
|---|---|
| `POST /auth/register` | Zod: username `^[a-zA-Z0-9_]{3,20}$`, email lower-cased, password ≥ 6. bcrypt cost 10. 409 on a duplicate email/username (case-insensitive) |
| `POST /auth/login` | Same message for an unknown email or a wrong password (no user enumeration) |
| `GET /auth/me` | Needs a Bearer token |

- `User` model: `passwordHash` is `select: false`, so it can never leak by accident. `toPublic()` is the only serializer.
- JWT payload `{ sub, username }`, 7 days. **The realtime service decodes this exact shape.**
- Rate limit: 50 auth requests per IP per 15 min.

## 4. Problems (≈1.5 h)

- `Problem` model: `samples` are public, and `hiddenTests` is `select: false`. **Hidden tests never leave the server.** (Verified: `GET /problems/:slug` contains no `hiddenTests`.)
- `GET /problems`, `GET /problems/:slug`, and `GET /problems/random` (declared **before** `/:slug`, or Express would treat "random" as a slug).
- **Seed** (`src/seed/problems.js`): 5 problems (2 easy, 2 medium, 1 hard). Each has a **reference solution** plus a **seeded random generator**, so:
  - hidden-test outputs are computed, never hand-typed (no wrong expected outputs)
  - the seed asserts the reference solution matches every sample before writing
  - it includes edge cases that trip naive code: 64-bit overflow (`max-subarray` with 200 000 × 10⁹), max-size inputs for TLE, single-element inputs
- `npm run seed` is an idempotent upsert by slug.

## 5. Judge v1 (≈3 h). The core of the day

```
src/judge/
├── languages.js     registry: file name, compile/run argv, Docker image, time factor
├── exec.js          spawn + stdin + wall-clock timeout + 64 KB output cap. Never throws
├── runners/local.js run on the host (dev only, NOT a sandbox)
├── runners/docker.js run in a throwaway container (see below)
├── compare.js       output normalisation (CRLF, trailing spaces, trailing blank lines)
├── queue.js         concurrency limit (upgraded on Day 3)
└── index.js         runCode() for the Run button, judge() for submissions
```

**I/O model:** stdin → stdout (Codeforces-style). It's the simplest thing to judge fairly across languages.

**Verdict logic** (`classify`): timeout → TLE · Docker exit 137 without a timeout → MLE · output too big → RE · non-zero exit → RE · otherwise compare output → AC/WA. Compile failure → CE (with up to 4 KB of compiler output).

**Judging stops at the first failing test.** Samples run first, so early failures show useful input/expected/actual. For a **hidden** test, only the index is revealed.

**Time limits per language:** `timeFactor` is Python ×2, JavaScript ×1.5, C++ ×1.

**Docker sandbox flags:** `--network none`, `--memory` = `--memory-swap` (no swap escape), `--cpus 1`, `--pids-limit 64` (fork bombs), `--cap-drop ALL`, `no-new-privileges`, `--user 65534` (nobody), and the code dir mounted **read-only** at run time. On timeout the container is `docker kill`ed by name, because killing the CLI alone leaves the container running.

### ⚠️ Gotcha found and fixed today
Docker mode failed on this Mac: every run gave RE in about 80 ms. The cause was **Colima, which only shares `$HOME`** with the VM, while macOS `os.tmpdir()` is `/var/folders/...`. The container saw an empty `/box`.
**Fix:** `JUDGE_WORK_DIR` defaults to `~/.codebattle-judge`. (Day 3 adds a boot-time self-test that catches this automatically.)

## 6. Submissions (≈1 h)

- `POST /judge/run` → `RunResult` (custom stdin, no verdict)
- `POST /submissions` → judges samples + hidden tests and stores a `Submission` (code included, so a future "view my code" works)
- `GET /submissions/mine` → last 50
- Per-user rate limit: 20 runs+submits per minute

## ✅ Verify it yourself

```bash
cd backend
npm run judge:smoke                      # all verdicts × all languages, local mode
JUDGE_MODE=docker npm run judge:smoke    # same, in the sandbox
npm run seed && npm run dev
curl localhost:4000/api/health
```

## Handoff to the frontend (send at end of day)
- API is live on `:4000`, and the shapes are in `prompts/CONTRACT.md`
- `details[].path` on 400s lets them show per-field form errors
- `/judge/languages` returns the Monaco language ids
- Share your `JWT_SECRET` so their realtime service can verify tokens
