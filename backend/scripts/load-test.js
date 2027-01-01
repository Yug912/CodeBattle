#!/usr/bin/env node
/**
 * Contest load test: simulates a crowd of students in one contest, with the final-minutes rush.
 *
 *   node scripts/load-test.js --url http://localhost:8080/api --users 200 --rush 30
 *
 * 1. registers N test students (email sign-up must be open: EMAIL_SIGNUP=on, or no Google set up)
 * 2. the first one hosts a contest that starts in a few seconds; everyone else joins
 * 3. the rush: every student submits once (some right, some wrong) spread over --rush seconds,
 *    while a share of them keep pressing Run
 * 4. waits until every submission is judged, then prints how long things took
 *
 * Run it against a test server, not a live contest: it creates users and a contest.
 */
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const BASE = (args.url ?? 'http://localhost:8080/api').replace(/\/$/, '');
const USERS = Number(args.users ?? 100);
const RUSH_SEC = Number(args.rush ?? 30);
const RUNNERS = Number(args.runners ?? Math.ceil(USERS / 4)); // students who also press Run during the rush
const PROBLEM = args.problem ?? 'sum-of-two';
const tag = Date.now().toString(36);

const RIGHT = 'a, b = map(int, input().split())\nprint(a + b)\n';
const WRONG = 'a, b = map(int, input().split())\nprint(a - b)\n';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(method, path, body, token) {
  const t0 = performance.now();
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    return { status: 0, ms: performance.now() - t0, body: { error: { message: e.message } } };
  }
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ms: performance.now() - t0, body: data };
}

/** run fn over items with at most `limit` at once */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

const pct = (xs, p) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const fmt = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const line = (label, xs) =>
  console.log(`  ${label.padEnd(28)} median ${fmt(pct(xs, 50)).padStart(8)}   95% ${fmt(pct(xs, 95)).padStart(8)}   slowest ${fmt(Math.max(0, ...xs)).padStart(8)}`);
const count = (xs) => xs.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {});

async function main() {
  console.log(`Load test: ${USERS} students, rush over ${RUSH_SEC} s, ${RUNNERS} also press Run → ${BASE}\n`);
  const health = await call('GET', '/health');
  if (health.status !== 200) throw new Error(`API not reachable at ${BASE} (${health.status})`);
  console.log(`  judge: ${health.body.judge?.mode}, ${health.body.judge?.queue?.concurrency ?? '?'} at once\n`);

  // 1. students
  let t = performance.now();
  const regs = await pool([...Array(USERS).keys()], 20, (i) =>
    call('POST', '/auth/register', { username: `ld${tag}_${i}`.slice(0, 20), email: `ld${tag}_${i}@load.test`, password: 'loadtest1' }),
  );
  const failedRegs = regs.filter((r) => r.status !== 201);
  if (failedRegs.length) throw new Error(`sign-up failed for ${failedRegs.length}: ${failedRegs[0].body?.error?.message} (is email sign-up open?)`);
  const tokens = regs.map((r) => r.body.token);
  console.log(`1. signed up ${USERS} students in ${fmt(performance.now() - t)}`);
  line('sign-up request', regs.map((r) => r.ms));

  // 2. contest: hosted by the first student, starts in 5 s
  const host = tokens[0];
  const created = await call(
    'POST',
    '/contests',
    {
      title: `Load test ${tag}`,
      description: 'Created by scripts/load-test.js',
      startsAt: new Date(Date.now() + 5000).toISOString(),
      durationMinutes: 30,
      visibility: 'public',
      problems: [{ slug: PROBLEM, points: 100 }],
    },
    host,
  );
  if (created.status !== 201) throw new Error(`creating the contest failed: ${created.body?.error?.message}`);
  const slug = created.body.contest.slug;
  const students = tokens.slice(1);
  t = performance.now();
  const joins = await pool(students, 50, (tok) => call('POST', `/contests/${slug}/join`, {}, tok));
  console.log(`\n2. contest "${slug}": ${joins.filter((j) => j.status === 200).length}/${students.length} joined in ${fmt(performance.now() - t)}`);
  line('join request', joins.map((j) => j.ms));
  while (Date.now() < new Date(created.body.contest.startsAt).getTime() + 500) await sleep(250);

  // 3. the rush
  console.log(`\n3. the rush: ${students.length} submissions over ${RUSH_SEC} s…`);
  const rushStart = performance.now();
  const runResults = [];
  let rushing = true;
  const runners = students.slice(0, RUNNERS).map(async (tok) => {
    while (rushing) {
      runResults.push(await call('POST', '/judge/run', { language: 'python', code: RIGHT, input: '2 3\n' }, tok));
      await sleep(3000 + Math.random() * 4000);
    }
  });
  const subs = await Promise.all(
    students.map(async (tok, i) => {
      await sleep(Math.random() * RUSH_SEC * 1000);
      const sentAt = performance.now();
      const r = await call('POST', '/submissions', { problemSlug: PROBLEM, contestSlug: slug, language: 'python', code: i % 5 === 0 ? WRONG : RIGHT }, tok);
      return { tok, sentAt, accept: r };
    }),
  );
  rushing = false;
  await Promise.all(runners);
  const accepted = subs.filter((s) => s.accept.status === 202 || s.accept.status === 201);
  console.log(`   submissions: ${JSON.stringify(count(subs.map((s) => s.accept.status)))} (202 = queued)`);
  line('Submit answered in', subs.map((s) => s.accept.ms));
  console.log(`   Run presses: ${runResults.length}, results ${JSON.stringify(count(runResults.map((r) => r.status)))} (503 = judge busy)`);
  line('Run answered in', runResults.filter((r) => r.status === 200).map((r) => r.ms));

  // 4. wait until every queued submission is judged
  const pending = new Map(accepted.map((s) => [s.accept.body.submission.id, s]));
  const judgedIn = [];
  const verdicts = [];
  const deadline = Date.now() + 30 * 60_000;
  while (pending.size && Date.now() < deadline) {
    await pool([...pending.entries()], 25, async ([id, s]) => {
      const r = await call('GET', `/submissions/${id}`, null, s.tok);
      const sub = r.body.submission;
      if (sub && (sub.state === 'done' || sub.state === 'error' || (!sub.state && sub.verdict))) {
        judgedIn.push(performance.now() - s.sentAt);
        verdicts.push(sub.state === 'error' ? 'error' : sub.verdict);
        pending.delete(id);
      }
    });
    if (pending.size) await sleep(1000);
  }
  const drained = performance.now() - rushStart;
  console.log(`\n4. judged ${judgedIn.length}/${accepted.length} submissions; the queue was empty ${fmt(drained)} after the rush began`);
  console.log(`   verdicts: ${JSON.stringify(count(verdicts))} (expected about ${Math.ceil(students.length / 5)} WA)`);
  line('Submit → result', judgedIn);
  const board = await call('GET', `/contests/${slug}/leaderboard`, null, host);
  console.log(`   leaderboard: ${board.body.rows?.length ?? 0} rows, still judging: ${board.body.judging ?? '?'}, answered in ${fmt(board.ms)}`);
  if (pending.size) console.log(`   ⚠ ${pending.size} submissions were still waiting after 30 minutes`);
  console.log(`\nThroughput: ${(judgedIn.length / (drained / 60_000)).toFixed(0)} submissions judged per minute`);
}

main().catch((e) => {
  console.error(`\nLoad test failed: ${e.message}`);
  process.exit(1);
});
