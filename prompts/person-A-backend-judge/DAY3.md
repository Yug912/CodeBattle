# Person A — Day 3: Judge Hardening, Queue, Java ✅

**Goal for the day:** the judge stays safe and responsive under load, misconfiguration is caught at boot instead of showing up as mysterious RE verdicts, and Java is supported.

**Status:** done and verified. The Docker smoke test passes for all 4 languages × 5 verdicts with the hardened flags, and the preflight runs on boot.

---

## 1. Bounded job queue (≈1.5 h)

`src/judge/queue.js` replaces the simple semaphore:
- FIFO, with concurrency `JUDGE_MAX_CONCURRENCY` (default 4)
- **At most `JUDGE_MAX_QUEUE` waiting jobs** (default 50). Past that, `JudgeBusyError` → **HTTP 503 "Judge is busy"**, so the API never builds an unbounded backlog and the client shows a toast.
- `stats()` → `{ active, waiting, completed, rejected }`, shown at `GET /health`

> **Why not BullMQ yet?** One API instance doesn't need Redis. The queue has the same `run(fn)` interface, so swapping in BullMQ later (when you scale horizontally) only touches `judge/index.js`.

## 2. Docker hardening (≈1 h)

Added to `runners/docker.js` on top of Day 1's flags:

| Flag | Stops |
|---|---|
| `--read-only` | writing anywhere in the image (trojaning `/usr/bin`, filling the disk) |
| `--tmpfs /tmp:size=16m` (128m for compiles) | a writable scratch dir that's capped and lives in RAM |
| `--ulimit nofile=64` | file-descriptor exhaustion |
| `--ulimit fsize=16MB` | writing huge files |
| `--log-driver none` | user stdout filling the Docker logs |

The compile step gets more room (1 GB RAM, 30 s) because `g++` and `javac` are heavy. The run step uses the problem's limits.

`.env.example` now defaults to **`JUDGE_MODE=docker`**. Local mode is still there for quick dev, with a loud warning at startup.

## 3. Boot-time preflight (≈1.5 h)

`src/judge/preflight.js` runs in the background at startup (it doesn't block `listen`):
- **docker mode:** is the daemon reachable → is each language's image present (otherwise it **auto-pulls**) → an **end-to-end self-test** (write → mount → run `print(6*7)` → expect `42`)
- **local mode:** which toolchains are installed (`--version` must succeed. macOS ships a stub `javac` that fails, so it's treated as unavailable.)
- Result shown at `GET /health → judge: { ready, languages, problems[] }`

> The self-test catches Day 1's Colima file-sharing bug with a clear message: *"Make sure JUDGE_WORK_DIR … is shared with Docker."*

## 4. Java 21 (≈1 h)

- `languages.js`: `javac Main.java` → `java -Xss64m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -cp . Main`. Image `eclipse-temurin:21-jdk-alpine`.
- `timeFactor: 2`, and `extraMemoryMb: 128` (JVM overhead on top of the problem's limit)
- Java starter templates (`BufferedReader`) in every seeded problem. **Re-run `npm run seed`.**
- Smoke tests for Java AC/WA/TLE/RE/CE

## 5. Rate limiting
Already there from Day 1: 20 judge calls per user per minute (keyed by user id, not IP, so players behind the same NAT don't block each other).

## ✅ Verify

```bash
JUDGE_MODE=docker npm run judge:smoke    # 4 langs × 5 verdicts + runCode
npm run dev && curl -s localhost:4000/api/health | jq .judge
# → { "mode": "docker", "ready": true, "languages": { "python": "ready", … }, "queue": {…} }
```

## Coming next (Day 4–5)
Elo (K=32) in `recordMatch`, `/leaderboard`, `/users/:username`, Jest + Supertest, and a Dockerfile plus deploy (the judge needs a host Docker socket or sibling containers).
