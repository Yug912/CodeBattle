# CodeBattle

Real-time 1v1 competitive coding. Two players get the same problem, write code in the browser, and the first to pass every hidden test case wins.

**Features:** register/login, **Continue with Google** (new users choose a username and can add a password; with Google set up, sign-up is Google-only so every email is real), forgot password with an emailed 6-digit code, change your username or set a password from your profile · practice mode · Monaco editor (Python, JavaScript, C++17/20/23, Java) · sandboxed Docker judge ·
**fair quick match** (paired by rating: ±100, widening by 50 every 5 s) + **CPU opponent** after 30 s with nobody around (clearly labelled BOT, unranked) + private rooms + chat · live battle with timer and opponent progress · reconnect + forfeit rules ·
Elo ratings · leaderboard · profiles with rating chart · confetti + sounds · mobile layout ·
**HackerRank-style challenges & contests**: anyone can write problems (with a reference-solution checker, **ZIP test-case import/export** and **automatic test generation** from a generator program + your accepted solution) and host timed contests with
partial credit, a live leaderboard, **proctored mode** (full screen enforced, 3 warnings and you're out, optional removal after X seconds away from the tab, no copy/paste), **Submit and leave** to finish early, hosts can **download the final leaderboard as Excel** and add **moderators**, contests are created in **HackerRank-style steps** (Details → Challenges → Moderators → Settings), hosts can let a removed participant back in with fewer warnings, a **submission queue** so a 1,000-person final rush never drops a submission (the submit time counts; results show "In queue #N" then the verdict), and optional **Dry Run** (passing every test gives e.g. 80%; the rest comes from working out the output of 2 small inputs by hand, with a server timer or none, and one attempt, a retry or unlimited tries) ·
**recruiter assessments** (invite link, per-candidate timer, ranked results, code review) · **import problems from LeetCode/Codeforces links** · **remix 2–4 LeetCode / Codeforces / CodeChef contests** into one new contest (random questions, renamed and reworded by AI; each one checked against the original examples and a separately written brute force before it's offered; saved and built in the background, with a **Contest Assistant** chat to replace problems, retell a story or see what's left, and an "AI-made: not checked by you yet" label until the host checks each one; tests built by the judge and downloadable as ZIP; needs `ADAPTION_API_KEY` (Adaption Labs) or `ANTHROPIC_API_KEY` (Claude)) ·
**257 official problems** (each verified solvable; 177 in Practice, 80 reserved for the next 20 weekly contests) · **automatic Weekly Contest every Sunday** (problems join Practice afterwards) · **C++ is the default language** · interactive practice (filters, progress, run samples, resizable editor, ⌘K search).

All 7 days of the plan are done (see `prompts/`). Screenshots are in `screenshots/`.

## Team

| Who | Owns |
|---|---|
| [Anushka](https://github.com/ajain023-tech) | **Backend + judge** (`backend/`): REST API, sandboxed code judge, problem bank, contests and proctoring, recruiter assessments, problem import, weekly contests |
| [Yug Thakral](https://github.com/Yug912) | **Frontend + real-time** (`frontend/`): React client, Socket.io battle service, challenge and contest editors, hiring dashboard, deployment and CI |
| [Hardik Singh Bhadoria](https://github.com/Hardik0612) | **UI design** (`frontend/client/`): the redesign (logo, icons, theme, avatars, lobby and battle screens) and copy/paste blocking in running contests |

Everyone agrees on `prompts/CONTRACT.md` before changing any API or socket event.

## Writing tests for a challenge

In the challenge editor, hidden tests can be typed by hand, imported from a **ZIP**, or **generated**:
1. Paste your accepted solution under **Reference solution**.
2. Open **⚙ Generate tests** and write a generator. It reads the test number `i` from stdin and prints one input.
   Templates are included: array, two integers, string, grid, tree.
3. Choose how many tests (up to 50) and click **Generate**. Your solution must pass the samples first. Its output on each
   generated input becomes the expected output. Review the tests, then **Replace** or **Append**.

## Repo layout

```
codebattle/
├── prompts/
│   ├── CONTRACT.md                      # API + socket + internal contract. Change it only when the whole team agrees
│   ├── backend-judge/
│   │   ├── PROMPTS.md                   # Day 1–7 prompts (all ✅)
│   │   └── DAY1.md … DAY7.md            # in-depth: what was built, why, gotchas, how to verify
│   └── frontend-realtime/
│       ├── PROMPTS.md                   # Day 1–7 prompts (all ✅)
│       └── DAY1.md … DAY7.md
├── backend/                     # REST API (Express + MongoDB) + code judge
├── frontend/
│   ├── client/                  #   React + Vite + Tailwind + Monaco UI (+ nginx.conf, Dockerfile)
│   └── realtime/                #   Socket.io service (lobby, matchmaking, rooms, battles)
├── docker-compose.prod.yml      # whole stack in one command (web on :8080)
├── .env.prod.example
├── .github/workflows/ci.yml     # tests + image builds
└── screenshots/
```

The backend and frontend talk only through the API and socket events described in `prompts/CONTRACT.md`.

## Services and ports

| Service  | Folder | Port | Start command (inside its folder) |
|----------|--------|------|-----------------------------------|
| MongoDB  | `backend` | 27017 | `docker compose up -d` |
| API      | `backend` | 4000 | `npm run dev` |
| Realtime | `frontend/realtime` | 4001 | `npm run dev` |
| Client   | `frontend/client` | 5173 | `npm run dev` |

The API and the realtime service **must use the same `JWT_SECRET` and `INTERNAL_KEY`**. Realtime verifies the API's tokens, and the two services call each other's `/internal/*` endpoints.

## Quick start (everything)

```bash
# 1. Backend
cd backend && cp .env.example .env && npm install   # then set JWT_SECRET + INTERNAL_KEY
docker compose up -d          # MongoDB (or run a local mongod)
npm run seed                  # loads sample problems
npm run dev                   # http://localhost:4000/api/health

# 2. Realtime
cd ../frontend/realtime && cp .env.example .env && npm install && npm run dev   # same JWT_SECRET + INTERNAL_KEY

# 3. Client
cd ../client && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```

## Tests

| Suite | Command | Count |
|---|---|---|
| API + judge + challenges + contests + proctoring + assessments + import + weekly + Dry Run + remix checks + remix sessions + Contest Assistant | `cd backend && npm test` | 234 |
| Every official problem is solvable | `cd backend && npm run verify:problems` | 257 problems |
| Judge in the Docker sandbox | `cd backend && npm run test:docker` | 18 |
| Judge smoke, all 4 languages | `cd backend && JUDGE_MODE=docker npm run judge:smoke` | 21 checks |
| Realtime | `cd frontend/realtime && npm test` | 48 |
| Client | `cd frontend/client && npm test` | 125 |
| Full-stack two-player script | `cd frontend/realtime && npm run test:e2e` (API + realtime running) | 31 checks |

The API tests need a MongoDB at `127.0.0.1:27017` (or set `TEST_MONGO_URI`). They use their own `codebattle_test` database and drop it afterwards.

## Production (one command)

```bash
cp .env.prod.example .env.prod      # fill JWT_SECRET and INTERNAL_KEY (openssl rand -hex 32)
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
open http://localhost:8080
docker compose -f docker-compose.prod.yml --env-file .env.prod down   # stop (add -v to wipe data)
```
nginx serves the app and proxies `/api` and `/socket.io`, so everything is same-origin. The API runs the judge through the host's Docker
socket (sibling containers). See `prompts/backend-judge/DAY5.md` for the security note.

### Running a big contest (500+ students)

1. **Server:** 16+ CPU cores, 32 GB RAM, Docker. The judge sizes itself to the cores (cores − 2, up to 32 at once);
   override with `JUDGE_MAX_CONCURRENCY` in `.env.prod`. Copy your settings (Google, SMTP, alerts) into `.env.prod`.
2. **https** (Google sign-in needs it): point a domain at the server, set `DOMAIN=` and `TRUST_PROXY=2` and
   `PUBLIC_URL=https://your-domain` in `.env.prod`, open ports 80/443, and add `--profile https` to the `up` command.
   Caddy gets the certificate. Add the address to the Google client's *Authorized JavaScript origins* and press **Publish app**.
   On a plain `http://` address the server turns Google off by itself and reopens email sign-up.
3. **Load test** the server before the day (creates test users and a contest, so not on a live contest):
   `node backend/scripts/load-test.js --url https://your-domain/api --users 500 --rush 60` (needs `EMAIL_SIGNUP=on` while testing).
   On a laptop judge running 2 at once: 300 students, every submission accepted at once and judged, results in ~2 min.
4. **During the contest:** the host team can **Extend +5/+10/+15/+30 min** from the contest page if something goes wrong.
5. **Back up** before and after: `./scripts/backup.sh` (restore command inside the script). Download the Excel results.

How the rush is handled: contest submissions are saved instantly and judged from a queue in submit-time order (the time
pressed is what counts); **Run** goes ahead of queued submissions; the leaderboard is cached for 3 s.

Judge modes in dev: `docker` (sandboxed, default) or `local` (fast, **unsafe**, dev only). On macOS with Colima or Docker Desktop, the
judge writes code under `~/.codebattle-judge` because only `$HOME` is shared with containers.
