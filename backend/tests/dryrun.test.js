import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const realtime = await import('../src/services/realtime.js');
const { Contest } = await import('../src/models/Contest.js');
const { DryRunAttempt } = await import('../src/models/DryRunAttempt.js');
const { pickInputs, smallHiddenTests, shareFor, officialOutputs } = await import('../src/services/dryRun.js');

beforeAll(setupDB);
afterAll(teardownDB);

const DOUBLE = 'print(int(input())*2)';
const challenge = (over = {}) => ({
  title: 'Double It',
  difficulty: 'easy',
  tags: ['math'],
  description: 'Read n and print 2n.',
  inputFormat: 'n',
  outputFormat: '2n',
  constraints: '',
  samples: [{ input: '2\n', output: '4\n', explanation: '' }],
  hiddenTests: [
    { input: '5\n', output: '10\n' },
    { input: '-3\n', output: '-6\n' },
    { input: '0\n', output: '0\n' },
    { input: '2\n', output: '4\n' }, // same as the sample: never used
  ],
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  visibility: 'unlisted',
  referenceSolution: { language: 'python', code: DOUBLE },
  ...over,
});
const later = (m) => new Date(Date.now() + m * 60_000).toISOString();
const answerFor = (input) => String(Number(input.trim()) * 2);

async function setup({ wrongRule = 'one_attempt', hostInputs = [], enabled = true, timerSec = 90, codeShare = 70 } = {}) {
  const host = await makeUser('host');
  const alice = await makeUser('alice');
  const ch = await api().post('/api/challenges').set(host.auth).send(challenge());
  const slug = ch.body.challenge.slug;
  const res = await api()
    .post('/api/contests')
    .set(host.auth)
    .send({
      title: 'Dry Run Cup',
      startsAt: later(30),
      durationMinutes: 60,
      problems: [{ slug, points: 100 }],
      proctored: false,
      dryRun: { enabled, wrongRule, codeShare, timerSec },
      dryRunInputs: hostInputs.map((input) => ({ slug, input })),
    });
  expect(res.status).toBe(201);
  const contestSlug = res.body.contest.slug;
  await api().post(`/api/contests/${contestSlug}/join`).set(alice.auth).send({});
  await Contest.updateOne({ slug: contestSlug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });
  const base = `/api/contests/${contestSlug}/problems/${slug}/dry-run`;
  const submit = (who, code = DOUBLE) => api().post('/api/submissions').set(who.auth).send({ problemSlug: slug, language: 'python', code, contestSlug });
  const board = async () => (await api().get(`/api/contests/${contestSlug}/leaderboard`).set(host.auth)).body.rows[0];
  return { host, alice, slug, contestSlug, base, submit, board };
}

describe('Dry Run: unit', () => {
  it('uses small hidden tests only, never the public samples', () => {
    const p = { samples: [{ input: '2\n' }], hiddenTests: [{ input: '2\n', output: '4\n' }, { input: '9\n', output: '18\n' }, { input: 'x'.repeat(81), output: '1' }] };
    expect(smallHiddenTests(p).map((t) => t.input)).toEqual(['9\n']);
  });
  it('picks the host inputs first', () => {
    const picked = pickInputs({ hostInputs: [{ input: '7\n', output: '14\n' }], problem: { samples: [], hiddenTests: [{ input: '1\n', output: '2\n' }, { input: '3\n', output: '6\n' }] }, count: 2 });
    expect(picked[0]).toEqual({ input: '7\n', expected: '14\n' });
  });
  it('shares: half of the rest per answer, half of that for a retry', () => {
    expect(shareFor(70, false)).toBe(15);
    expect(shareFor(70, true)).toBe(7.5);
  });
  it('works out official outputs with the seed solve() in a worker', async () => {
    expect(await officialOutputs('sum-of-two', ['4 5\n'])).toEqual(['9\n']);
    await expect(officialOutputs('no-such-problem', ['1\n'])).rejects.toThrow(/no official solver/);
  });
});

describe('Dry Run: host settings', () => {
  it('blocks saving until every problem has enough inputs (4 with the retry rule)', async () => {
    const host = await makeUser('h2');
    const slug = (await api().post('/api/challenges').set(host.auth).send(challenge())).body.challenge.slug;
    const body = (dryRunInputs) => ({
      title: 'Not enough', startsAt: later(30), durationMinutes: 60, problems: [{ slug, points: 100 }],
      dryRun: { enabled: true, wrongRule: 'retry' }, dryRunInputs,
    });
    const short = await api().post('/api/contests').set(host.auth).send(body([]));
    expect(short.status).toBe(400);
    expect(short.body.error.message).toMatch(/at least 4 small inputs.*has 3/);
    // one of the host's own inputs fixes it; its output comes from the reference solution, not from the host
    const ok = await api().post('/api/contests').set(host.auth).send(body([{ slug, input: '21', output: 'wrong on purpose' }]));
    expect(ok.status).toBe(201);
    const c = await Contest.findOne({ slug: ok.body.contest.slug }).select('+dryRunInputs');
    expect(c.dryRunInputs[0].output.trim()).toBe('42');
  });

  it('checks the ranges and locks the settings once the contest starts', async () => {
    const { host, contestSlug } = await setup();
    const bad = await api().post('/api/contests').set(host.auth).send({ title: 'x'.repeat(5), startsAt: later(9), durationMinutes: 60, problems: [{ slug: 'sum-of-two' }], dryRun: { enabled: true, codeShare: 95 } });
    expect(bad.status).toBe(400);
    const locked = await api().patch(`/api/contests/${contestSlug}`).set(host.auth).send({ dryRun: { enabled: false } });
    expect(locked.status).toBe(409);
  });
});

describe('Dry Run: participant flow', () => {
  let t;
  beforeAll(async () => {
    t = await setup({ hostInputs: ['11'] });
  });

  it('code earns 70% and unlocks the Dry Run; the host never takes part', async () => {
    const before = await api().get(t.base).set(t.alice.auth);
    expect(before.body.unlocked).toBe(false);
    expect((await api().post(`${t.base}/start`).set(t.alice.auth)).status).toBe(400);
    const sub = await t.submit(t.alice);
    expect(sub.body.submission.verdict).toBe('AC');
    expect(sub.body.submission.score).toBe(70);
    const row = await t.board();
    expect(row.score).toBe(70);
    expect(row.problems[t.slug].dryRun).toEqual({ state: 'partial', pct: 70 });
    expect((await api().post(`${t.base}/start`).set(t.host.auth)).status).toBe(403);
  });

  it("doesn't leak the host's inputs or any expected output before the start", async () => {
    const c = await api().get(`/api/contests/${t.contestSlug}`).set(t.alice.auth);
    expect(c.body.contest.dryRunInputs).toBeUndefined();
    expect(JSON.stringify(c.body)).not.toMatch(/"11(\\n)?"/);
    const owner = await api().get(`/api/contests/${t.contestSlug}`).set(t.host.auth);
    expect(owner.body.contest.dryRunInputs[0].input.trim()).toBe('11');
  });

  let first;
  it('starts on the server; a refresh or second tab gets the same inputs and deadline', async () => {
    const [a, b] = await Promise.all([api().post(`${t.base}/start`).set(t.alice.auth), api().post(`${t.base}/start`).set(t.alice.auth)]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    first = a.body.attempt;
    expect(first.slots).toHaveLength(2);
    expect(first.slots.map((s) => s.input.trim())).toContain('11'); // host input first
    expect(first.slots.map((s) => s.input.trim())).not.toContain('2'); // never the sample
    expect(JSON.stringify(a.body)).not.toMatch(/expected/);
    const again = await api().get(t.base).set(t.alice.auth);
    expect(again.body.attempt.slots.map((s) => s.input)).toEqual(first.slots.map((s) => s.input));
    expect(again.body.attempt.deadline).toBe(first.deadline);
    expect(await DryRunAttempt.countDocuments({ contestSlug: t.contestSlug })).toBe(1);
  });

  it('locks Run and Submit while the timer runs', async () => {
    const run = await api().post('/api/judge/run').set(t.alice.auth).send({ language: 'python', code: 'print(1)' });
    expect(run.status).toBe(409);
    expect(run.body.error.message).toMatch(/Dry Run in progress/);
    expect((await t.submit(t.alice)).status).toBe(409);
    expect((await api().post('/api/judge/run-samples').set(t.alice.auth).send({ problemSlug: t.slug, language: 'python', code: DOUBLE })).status).toBe(409);
  });

  it('a correct answer adds 15%, once, even when double-clicked', async () => {
    realtime.notifyContestUpdate.mockClear();
    const answer = answerFor(first.slots[0].input);
    const [x, y] = await Promise.all([0, 1].map(() => api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 0, answer: `${answer}\n` })));
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    expect((x.status === 200 ? x : y).body.correct).toBe(true);
    expect((await t.board()).score).toBe(85);
    expect(realtime.notifyContestUpdate).toHaveBeenCalledWith(t.contestSlug);
  });

  it('a wrong answer (one attempt) finishes it: "fully submitted" at 85%, Run unlocked', async () => {
    const res = await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 1, answer: '999999' });
    expect(res.body.correct).toBe(false);
    expect(res.body.attempt.status).toBe('finished');
    expect(res.body.attempt.totalPct).toBe(85);
    expect(JSON.stringify(res.body)).not.toMatch(/expected/);
    const row = await t.board();
    expect(row.score).toBe(85);
    expect(row.problems[t.slug].dryRun).toEqual({ state: 'full', pct: 85 });
    const my = await api().get(`/api/contests/${t.contestSlug}`).set(t.alice.auth);
    expect(my.body.contest.problems[0].my).toMatchObject({ score: 85, dryRun: { state: 'full', pct: 85 } });
    expect((await api().post('/api/judge/run').set(t.alice.auth).send({ language: 'python', code: 'print(1)' })).status).toBe(200);
  });
});

describe('Dry Run: other outcomes', () => {
  it('2 correct gives 100%', async () => {
    const t = await setup();
    await t.submit(t.alice);
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    for (const slot of [0, 1]) await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot, answer: answerFor(a.slots[slot].input) });
    expect((await t.board()).score).toBe(100);
  });

  it('0 correct (skipped) keeps the 70%', async () => {
    const t = await setup();
    await t.submit(t.alice);
    await api().post(`${t.base}/start`).set(t.alice.auth);
    const res = await api().post(`${t.base}/skip`).set(t.alice.auth);
    expect(res.body.attempt).toMatchObject({ status: 'finished', finishReason: 'skipped', totalPct: 70 });
    expect((await t.board()).problems[t.slug].dryRun).toEqual({ state: 'partial', pct: 70 });
  });

  it('retry rule: a wrong answer shows a new input worth half (7.5%)', async () => {
    const t = await setup({ wrongRule: 'retry', hostInputs: ['8'] });
    await t.submit(t.alice);
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    expect(a.slots[0].retryInput).toBeNull(); // not shown until needed
    const wrong = await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 0, answer: 'nope' });
    expect(wrong.body.retry).toBe(true);
    const retryInput = wrong.body.attempt.slots[0].retryInput;
    expect(retryInput).toBeTruthy();
    expect(retryInput).not.toBe(a.slots[0].input);
    await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 0, answer: answerFor(retryInput) });
    expect((await t.board()).score).toBe(77.5);
    const second = await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 0, answer: answerFor(retryInput) });
    expect(second.status).toBe(409);
  });

  it('timer expiry: answers are refused, earned points stay, Run unlocks', async () => {
    const t = await setup();
    await t.submit(t.alice);
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 0, answer: answerFor(a.slots[0].input) });
    await DryRunAttempt.updateOne({ contestSlug: t.contestSlug }, { deadline: new Date(Date.now() - 1000) });
    const late = await api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot: 1, answer: answerFor(a.slots[1].input) });
    expect(late.status).toBe(409);
    expect(late.body.error.message).toMatch(/Time is up/);
    expect((await t.board()).score).toBe(85);
    expect((await api().post('/api/judge/run').set(t.alice.auth).send({ language: 'python', code: 'print(1)' })).status).toBe(200);
  });

  it('the deadline never goes past the contest end', async () => {
    const t = await setup();
    await t.submit(t.alice);
    const end = new Date(Date.now() + 20_000);
    await Contest.updateOne({ slug: t.contestSlug }, { endsAt: end });
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    expect(new Date(a.deadline).getTime()).toBe(end.getTime());
  });

  it('unlimited attempts: a wrong answer keeps the same input, a later correct one gets the full share', async () => {
    const t = await setup({ wrongRule: 'unlimited' });
    await t.submit(t.alice);
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    const send = (slot, answer) => api().post(`${t.base}/answer`).set(t.alice.auth).send({ slot, answer });
    for (let i = 0; i < 3; i++) {
      const w = await send(0, '999999');
      expect(w.body).toMatchObject({ correct: false, tryAgain: true });
      expect(w.body.attempt.slots[0]).toMatchObject({ state: 'pending', input: a.slots[0].input, wrongTries: i + 1 });
      expect(w.body.attempt.status).toBe('running');
    }
    expect((await t.board()).score).toBe(70);
    const ok = await send(0, answerFor(a.slots[0].input));
    expect(ok.body.correct).toBe(true);
    expect((await send(0, answerFor(a.slots[0].input))).status).toBe(409); // answered once only
    await send(1, answerFor(a.slots[1].input));
    const row = await t.board();
    expect(row.score).toBe(100);
    expect(row.problems[t.slug].dryRun).toEqual({ state: 'full', pct: 100 });
  });

  it('no timer: the Dry Run lasts until the contest ends, and Run stays locked until it is finished or stopped', async () => {
    const t = await setup({ timerSec: 0 });
    const c = await Contest.findOne({ slug: t.contestSlug });
    expect(c.dryRun.timerSec).toBe(0);
    await t.submit(t.alice);
    const a = (await api().post(`${t.base}/start`).set(t.alice.auth)).body.attempt;
    expect(a.noTimer).toBe(true);
    expect(new Date(a.deadline).getTime()).toBe(c.endsAt.getTime());
    expect((await api().post('/api/judge/run').set(t.alice.auth).send({ language: 'python', code: 'print(1)' })).status).toBe(409);
    await api().post(`${t.base}/skip`).set(t.alice.auth);
    expect((await api().post('/api/judge/run').set(t.alice.auth).send({ language: 'python', code: 'print(1)' })).status).toBe(200);
  });

  it('new contests default to an 80% code share; the timer is 30–600 seconds or none', async () => {
    const host = await makeUser('host');
    const ch = await api().post('/api/challenges').set(host.auth).send(challenge());
    const base = { title: 'Defaults Cup', startsAt: later(30), durationMinutes: 60, problems: [{ slug: ch.body.challenge.slug }] };
    const ok = await api().post('/api/contests').set(host.auth).send({ ...base, dryRun: { enabled: false } });
    expect(ok.status).toBe(201);
    expect((await Contest.findOne({ slug: ok.body.contest.slug })).dryRun).toMatchObject({ codeShare: 80, timerSec: 90, wrongRule: 'one_attempt' });
    const bad = await api().post('/api/contests').set(host.auth).send({ ...base, dryRun: { enabled: false, timerSec: 10 } });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toMatch(/or no timer/);
  });

  it('Dry Run off: the old scores, and no Dry Run endpoints', async () => {
    const t = await setup({ enabled: false });
    const sub = await t.submit(t.alice);
    expect(sub.body.submission.score).toBe(100);
    const row = await t.board();
    expect(row.score).toBe(100);
    expect(row.problems[t.slug].dryRun).toBeUndefined();
    expect((await api().post(`${t.base}/start`).set(t.alice.auth)).status).toBe(400);
  });
});
