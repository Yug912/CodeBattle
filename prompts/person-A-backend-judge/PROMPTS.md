# CodeBattle — Person A Prompts (Backend + Judge)

> Note: this file was rebuilt from the doc title alone because the original prompt text wasn't pasted in.
> Paste your original prompts below the line at the bottom, or replace this file with them.

**You own:** `person-A-backend/`. That's the REST API, MongoDB models, auth, problems, the code judge, and submissions.
**Stack:** Node.js (ESM) · Express · MongoDB/Mongoose · JWT · Zod · Docker (judge sandbox)
**Contract:** `prompts/CONTRACT.md`. Don't change a response shape without telling Person B.

---

## Day 1 — Foundation, Auth, Problems, Judge v1 ✅ done (see DAY1.md)
> "Set up an Express + MongoDB backend with JWT auth (register/login/me), Problem and Submission models,
> seed 5 stdin/stdout problems with sample and hidden tests, and build a judge that runs Python/JS/C++ code with time
> and output limits. It should run locally for dev and in Docker for isolation. Expose /judge/run and /submissions."

## Day 2 — Battle integration ✅ done (see DAY2.md)
> "When a submission includes a roomId, check that the user is a player in that room. After judging, POST the
> result to the realtime service's /internal/submission with the x-internal-key header. Add GET /problems/random
> that excludes problems either player solved recently. Add a Match model (players, problem, winner,
> startedAt, endedAt) and POST /internal/matches, which realtime calls to record a finished battle."

## Day 3 — Judge hardening + queue ✅ done (see DAY3.md)
> "Move judging onto a job queue (BullMQ + Redis, or an in-process queue with a concurrency limit) so
> heavy submissions don't block the API. Make Docker the default with --network none, memory/pids/cpu limits,
> a read-only root filesystem, and a non-root user. Pre-pull the images on boot. Add Java. Add per-user rate limiting on /submissions."

## Day 4 — Ratings, history, leaderboard ✅ done (see DAY4.md)
> "Apply an Elo update (K=32) to both players when a match ends. Add GET /leaderboard (top 50), GET /users/:username
> (profile + recent matches), and GET /matches/:id. Index the hot queries."

## Day 5 — Tests, security, deploy ✅ done (see DAY5.md)
> "Write Jest + Supertest tests (built with **Vitest** + Supertest instead: same API, but native ESM, so no Babel setup) for auth, problems, and judge verdicts (AC/WA/TLE/RE/CE for each language). Add helmet,
> CORS allow-list, request size limits, and structured logging. Write a Dockerfile and deploy (Render/Railway/VPS),
> with a Docker-in-Docker or sibling-container setup for the judge."

## Day 6 — Challenges & contests ✅ done (see DAY6.md)
> "Let any user create HackerRank-style challenges (statement, samples, hidden tests, limits, optional reference solution,
> public or unlisted) and host contests (start time, duration, public or private with a join code, points per problem).
> Score contest submissions with partial credit (points × passed/total, best attempt counts, ties by time) and serve a leaderboard.
> Keep battles on official problems only. Notify realtime on every contest submission."

## Day 7 — More problems, link import, recruiter assessments ✅ done (see DAY7.md)
> "Add many more official problems (verified solvable), stats/status/run-samples/history endpoints for an interactive practice UI,
> import a problem draft from a LeetCode or Codeforces link (official APIs only, with attribution), and recruiter assessments:
> 2-ish problems, invite link, per-candidate timer, proctoring, results and per-candidate reports with code."

---
<!-- Original prompts go here -->
