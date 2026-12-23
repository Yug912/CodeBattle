# CodeBattle

Real-time 1v1 competitive coding. Two players get the same problem, write code in the browser, and the first to pass every hidden test case wins.

**Features:** register/login · practice mode · Monaco editor (Python, JavaScript, C++, Java) · sandboxed Docker judge ·
quick match + private rooms + chat · live battle with timer and opponent progress · reconnect + forfeit rules ·
Elo ratings · leaderboard · profiles with rating chart · confetti + sounds · mobile layout ·
**HackerRank-style challenges & contests**: anyone can write problems (with a reference-solution checker, **ZIP test-case import/export** and **automatic test generation** from a generator program + your accepted solution) and host timed contests with
partial credit, a live leaderboard and **proctored mode** (full screen enforced, 3 warnings and you're out, no copy/paste) ·
**recruiter assessments** (invite link, per-candidate timer, ranked results, code review) · **import problems from LeetCode/Codeforces links** · **remix 2–4 LeetCode / Codeforces / CodeChef contests** into one new contest (random questions, renamed and reworded by AI, tests built by the judge and downloadable as ZIP; needs `ADAPTION_API_KEY` (Adaption Labs) or `ANTHROPIC_API_KEY` (Claude)) ·
**257 official problems** (each verified solvable; 177 in Practice, 80 reserved for the next 20 weekly contests) · **automatic Weekly Contest every Sunday** (problems join Practice afterwards) · **C++ is the default language** · interactive practice (filters, progress, run samples, resizable editor, ⌘K search).

All 7 days are done for both people (see `prompts/`). Screenshots are in `screenshots/`.

## Team

| Who | Owns |
|---|---|
| [Anushka](https://github.com/ajain023-tech) | **Backend + judge** (`person-A-backend/`): REST API, sandboxed code judge, problem bank, contests and proctoring, recruiter assessments, problem import, weekly contests |
| [Yug Thakral](https://github.com/Yug912) | **Frontend + real-time** (`person-B-frontend/`): React client, Socket.io battle service, challenge and contest editors, hiring dashboard, deployment and CI |

Both sides agree on `prompts/CONTRACT.md` before changing any API or socket event.

## Writing tests for a challenge

In the challenge editor, hidden tests can be typed by hand, imported from a **ZIP**, or **generated**:
1. Paste your accepted solution under **Reference solution**.
2. Open **⚙ Generate tests** and write a generator. It reads the test number `i` from stdin and prints one input.
   Templates are included: array, two integers, string, grid, tree.
3. Choose how many tests (up to 50) and click **Generate**. Your solution must pass the samples first. Its output on each
   generated input becomes the expected output. Review the tests, then **Replace** or **Append**.

## Repo layout (who owns what)

```
codebattle/
├── prompts/
│   ├── CONTRACT.md                      # API + socket + internal contract. Change it only when BOTH people agree
│   ├── person-A-backend-judge/
│   │   ├── PROMPTS.md                   # Day 1–7 prompts (all ✅)
│   │   └── DAY1.md … DAY7.md            # in-depth: what was built, why, gotchas, how to verify
│   └── person-B-frontend-realtime/
│       ├── PROMPTS.md                   # Day 1–7 prompts (all ✅)
│       └── DAY1.md … DAY7.md
├── person-A-backend/            # PERSON A: REST API (Express + MongoDB) + code judge
├── person-B-frontend/           # PERSON B
│   ├── client/                  #   React + Vite + Tailwind + Monaco UI (+ nginx.conf, Dockerfile)
│   └── realtime/                #   Socket.io service (lobby, matchmaking, rooms, battles)
├── docker-compose.prod.yml      # whole stack in one command (web on :8080)
├── .env.prod.example
├── .github/workflows/ci.yml     # tests + image builds
└── screenshots/
```

Each person works only in their own folder, so there are no merge conflicts. The only shared file is `prompts/CONTRACT.md`.

## Services and ports

| Service  | Owner | Port | Start command (inside its folder) |
|----------|-------|------|-----------------------------------|
| MongoDB  | A     | 27017 | `docker compose up -d` (in person-A-backend) |
| API      | A     | 4000 | `npm run dev` |
| Realtime | B     | 4001 | `npm run dev` |
| Client   | B     | 5173 | `npm run dev` |

The API and the realtime service **must use the same `JWT_SECRET` and `INTERNAL_KEY`**. Realtime verifies the API's tokens, and the two services call each other's `/internal/*` endpoints.

## Quick start (everything)

```bash
# 1. Backend
cd person-A-backend && cp .env.example .env && npm install   # then set JWT_SECRET + INTERNAL_KEY
docker compose up -d          # MongoDB (or run a local mongod)
npm run seed                  # loads sample problems
npm run dev                   # http://localhost:4000/api/health

# 2. Realtime
cd ../person-B-frontend/realtime && cp .env.example .env && npm install && npm run dev   # same JWT_SECRET + INTERNAL_KEY

# 3. Client
cd ../client && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```

## Tests

| Suite | Command | Count |
|---|---|---|
| API + judge + challenges + contests + proctoring + assessments + import + weekly (Person A) | `cd person-A-backend && npm test` | 126 |
| Every official problem is solvable | `cd person-A-backend && npm run verify:problems` | 257 problems |
| Judge in the Docker sandbox | `cd person-A-backend && npm run test:docker` | 18 |
| Judge smoke, all 4 languages | `cd person-A-backend && JUDGE_MODE=docker npm run judge:smoke` | 21 checks |
| Realtime (Person B) | `cd person-B-frontend/realtime && npm test` | 20 |
| Client (Person B) | `cd person-B-frontend/client && npm test` | 47 |
| Full-stack two-player script | `cd person-B-frontend/realtime && npm run test:e2e` (API + realtime running) | 31 checks |

The API tests need a MongoDB at `127.0.0.1:27017` (or set `TEST_MONGO_URI`). They use their own `codebattle_test` database and drop it afterwards.

## Production (one command)

```bash
cp .env.prod.example .env.prod      # fill JWT_SECRET and INTERNAL_KEY (openssl rand -hex 32)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
open http://localhost:8080
docker compose -f docker-compose.prod.yml --env-file .env.prod down   # stop (add -v to wipe data)
```
nginx serves the app and proxies `/api` and `/socket.io`, so everything is same-origin. The API runs the judge through the host's Docker
socket (sibling containers). See `prompts/person-A-backend-judge/DAY5.md` for the security note.

Judge modes in dev: `docker` (sandboxed, default) or `local` (fast, **unsafe**, dev only). On macOS with Colima or Docker Desktop, the
judge writes code under `~/.codebattle-judge` because only `$HOME` is shared with containers.
