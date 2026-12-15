# CodeBattle — Person B Prompts (Frontend + Real-time)

> Note: this file was rebuilt from the doc title alone because the original prompt text wasn't pasted in.
> Paste your original prompts below the line at the bottom, or replace this file with them.

**You own:** `person-B-frontend/`. That's `client/` (React UI) and `realtime/` (the Socket.io service).
**Stack:** React 18 · Vite · Tailwind v4 · React Router · Monaco Editor · socket.io / socket.io-client
**Contract:** `prompts/CONTRACT.md`. Don't change an event name or payload without telling Person A.

---

## Day 1 — App shell, auth UI, editor, socket lobby + rooms ✅ done (see DAY1.md)
> "Set up a Vite React app with Tailwind and routing. Build login/register pages backed by the API, an AuthContext
> that stores the JWT, a problem list, and a practice page with Monaco, a language picker, Run (custom input) and Submit.
> Build a Socket.io service that verifies the JWT, tracks who's online, and supports a matchmaking queue and rooms with
> ready-up and chat. Build the lobby and room pages against it."

## Day 2 — The battle ✅ done (see DAY2.md)
> "When both players are ready, count down 3-2-1, fetch a random problem from the API, and emit battle:start.
> Build the battle screen: split view with the problem on the left, the editor on the right, a timer, and an opponent progress bar
> (tests passed). Handle /internal/submission from the API: broadcast opponent progress, and on the first AC emit
> battle:end and record the match through the API."

## Day 3 — Resilience ✅ done (see DAY3.md)
> "Handle reconnects: on reconnect, rejoin the room and restore state. Mark a player disconnected and give them 30s
> before a forfeit. Leaving the tab counts as a forfeit when the battle is in progress. Save the editor draft to localStorage
> per room. Show toasts for every socket error."

## Day 4 — Profiles, leaderboard, polish ✅ done (see DAY4.md)
> "Add a profile page (rating, W/L, match history), a leaderboard page, and a match result modal showing the rating change.
> Add sounds and confetti on win. Polish for mobile, add loading skeletons, and add empty states."

## Day 5 — Tests + deploy ✅ done (see DAY5.md)
> "Write Vitest + React Testing Library tests for auth flows and the battle UI (there is no reducer; Room state is plain hooks, so the battle components were tested instead), and socket.io integration tests for the
> room lifecycle. Deploy the client to Vercel/Netlify and realtime to Render/Railway. Configure CORS and env URLs."

## Day 6 — Challenges & contests ✅ done (see DAY6.md)
> "Build a challenge editor (statement preview, samples, hidden tests, run a reference solution to check and generate outputs),
> contest pages (browse live/upcoming/past/mine, create/edit, join with code, problems, solve view with score) and a live
> leaderboard pushed over Socket.io (contest:watch, throttled contest:update)."

## Day 7 — Interactive UI, link import, recruiter assessments ✅ done (see DAY7.md)
> "Make the UI interactive: landing page, searchable/filterable practice list with progress, resizable problem page with
> run-samples and submission history, ⌘K command palette, animations. Add link import to the challenge editor. Build the
> recruiter Hiring dashboard, assessment editor, results and candidate reports, and the candidate test-taking flow."

---
<!-- Original prompts go here -->
