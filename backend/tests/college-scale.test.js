import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { env } = await import('../src/config/env.js');
const { Contest } = await import('../src/models/Contest.js');
const { Submission } = await import('../src/models/Submission.js');
const { claimNext, judgeQueued, startSubmissionWorker, stopSubmissionWorker } = await import('../src/services/submissionQueue.js');
const { computeLeaderboard, clearLeaderboardCache } = await import('../src/services/contestScore.js');

beforeAll(setupDB);
afterAll(teardownDB);

const SUM = 'a,b=map(int,input().split())\nprint(a+b)';
const HALF = 'a,b=map(int,input().split())\nprint(a+b if a<5 else 0)';

describe('Login limits for a whole college on one network', () => {
  it('lets more than 50 logins through from one address (the old limit)', async () => {
    const u = await makeUser('lab');
    for (let i = 0; i < 55; i++) {
      const res = await api().post('/api/auth/login').send({ email: u.user.email, password: 'secret123' });
      expect(res.status).toBe(200);
    }
  });

  it('counts wrong passwords per account, without blocking anyone else on the network', async () => {
    const amy = await makeUser('amy');
    const bob = await makeUser('bob');
    for (let i = 0; i < env.loginFailLimit; i++) {
      expect((await api().post('/api/auth/login').send({ email: amy.user.email, password: 'wrong-pass' })).status).toBe(401);
    }
    const blocked = await api().post('/api/auth/login').send({ email: amy.user.email, password: 'secret123' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toMatch(/wrong passwords for this account/);
    // the same email in capitals is the same account
    expect((await api().post('/api/auth/login').send({ email: amy.user.email.toUpperCase(), password: 'secret123' })).status).toBe(429);
    // bob, on the same network, is fine
    expect((await api().post('/api/auth/login').send({ email: bob.user.email, password: 'secret123' })).status).toBe(200);
  });

  it('never limits addresses on the allow list', async () => {
    const u = await makeUser('allow');
    const saved = env.authIpLimit;
    env.authIpLimit = 1; // this address has already made far more requests than that
    try {
      expect((await api().post('/api/auth/login').send({ email: u.user.email, password: 'secret123' })).status).toBe(429);
      env.rateLimitAllowIps = ['127.0.0.1', '::ffff:127.0.0.1', '::1'];
      expect((await api().post('/api/auth/login').send({ email: u.user.email, password: 'secret123' })).status).toBe(200);
    } finally {
      env.authIpLimit = saved;
      env.rateLimitAllowIps = [];
    }
  });
});

describe('Contest submission queue', () => {
  beforeAll(() => {
    env.submitQueue = true;
  });
  afterAll(() => {
    env.submitQueue = false;
  });

  async function runningContest() {
    const host = await makeUser('host');
    const res = await api()
      .post('/api/contests')
      .set(host.auth)
      .send({ title: 'Rush Cup', startsAt: new Date(Date.now() + 60_000).toISOString(), durationMinutes: 60, problems: [{ slug: 'sum-of-two', points: 100 }] });
    expect(res.status).toBe(201);
    const slug = res.body.contest.slug;
    const people = [];
    for (const n of ['amy', 'bob']) {
      const u = await makeUser(n);
      await api().post(`/api/contests/${slug}/join`).set(u.auth).send({});
      people.push(u);
    }
    await Contest.updateOne({ slug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });
    const submit = (who, code = SUM) =>
      api().post('/api/submissions').set(who.auth).send({ problemSlug: 'sum-of-two', language: 'python', code, contestSlug: slug });
    const board = async () => (await api().get(`/api/contests/${slug}/leaderboard`).set(host.auth)).body;
    const judgeAll = async () => {
      for (let s = await claimNext(); s; s = await claimNext()) await judgeQueued(s);
    };
    return { host, slug, amy: people[0], bob: people[1], submit, board, judgeAll };
  }

  it('accepts a contest submission at once and scores it after judging', async () => {
    const t = await runningContest();
    const res = await t.submit(t.amy);
    expect(res.status).toBe(202);
    expect(res.body.submission).toMatchObject({ state: 'queued', position: expect.any(Number) });
    expect(res.body.submission.verdict).toBeUndefined();

    let b = await t.board();
    expect(b.judging).toBe(1);
    expect(b.rows.find((r) => r.user.id === t.amy.user.id).score).toBe(0); // not judged yet, so no score

    await t.judgeAll();
    b = await t.board();
    expect(b.judging).toBe(0);
    expect(b.rows.find((r) => r.user.id === t.amy.user.id).score).toBe(100);

    const one = await api().get(`/api/submissions/${res.body.submission.id}`).set(t.amy.auth);
    expect(one.body.submission).toMatchObject({ state: 'done', verdict: 'AC', score: 100, position: null });
  });

  it('scores partial credit with the points available when it was submitted', async () => {
    const t = await runningContest();
    await t.submit(t.bob, HALF);
    await t.judgeAll();
    const sub = await Submission.findOne({ contestSlug: t.slug, user: t.bob.user.id });
    expect(sub.state).toBe('done');
    expect(sub.score).toBeGreaterThan(0);
    expect(sub.score).toBeLessThan(100);
  });

  it('counts a submission made before the end, even when it is judged after the contest ends', async () => {
    const t = await runningContest();
    await t.submit(t.amy);
    await Contest.updateOne({ slug: t.slug }, { endsAt: new Date() }); // contest is now over
    expect((await t.submit(t.bob)).status).toBe(400); // too late for anyone new
    const before = await t.board();
    expect(before.status).toBe('ended');
    expect(before.judging).toBe(1); // "judging remaining submissions…"
    await t.judgeAll();
    const after = await t.board();
    expect(after.judging).toBe(0); // final
    expect(after.rows.find((r) => r.user.id === t.amy.user.id).score).toBe(100);
  });

  it('allows 2 waiting submissions per person, even with quick repeated clicks', async () => {
    const t = await runningContest();
    const results = await Promise.all([t.submit(t.amy), t.submit(t.amy), t.submit(t.amy), t.submit(t.amy)]);
    expect(results.filter((r) => r.status === 202)).toHaveLength(2);
    const refused = results.find((r) => r.status === 429);
    expect(refused.body.error.message).toMatch(/2 submissions waiting/);
    expect(await Submission.countDocuments({ contestSlug: t.slug, user: t.amy.user.id })).toBe(2);
    // someone else isn't affected
    expect((await t.submit(t.bob)).status).toBe(202);
    // once judged, amy can submit again
    await t.judgeAll();
    expect((await t.submit(t.amy)).status).toBe(202);
    await t.judgeAll();
  });

  it('judges the oldest submission first and shows each one its place in line', async () => {
    const t = await runningContest();
    const first = (await t.submit(t.amy)).body.submission;
    const second = (await t.submit(t.bob)).body.submission;
    expect(second.position).toBe(first.position + 1);
    const next = await claimNext();
    expect(next._id.toString()).toBe(first.id);
    await judgeQueued(next);
    expect((await api().get(`/api/submissions/${second.id}`).set(t.bob.auth)).body.submission.position).toBe(1);
    await t.judgeAll();
  });

  it("doesn't let anyone else read your submission", async () => {
    const t = await runningContest();
    const mine = (await t.submit(t.amy)).body.submission;
    expect((await api().get(`/api/submissions/${mine.id}`).set(t.bob.auth)).status).toBe(404);
    expect((await api().get('/api/submissions/not-an-id').set(t.amy.auth)).status).toBe(404);
    await t.judgeAll();
  });

  it('puts submissions left running by a restart back in line', async () => {
    const t = await runningContest();
    const sub = (await t.submit(t.amy)).body.submission;
    await Submission.updateOne({ _id: sub.id }, { state: 'running' }); // the server died mid-judge
    const saved = env.submitWorkers;
    env.submitWorkers = 0; // so the worker doesn't pick it up straight away
    try {
      await startSubmissionWorker();
      stopSubmissionWorker();
    } finally {
      env.submitWorkers = saved;
    }
    expect((await Submission.findById(sub.id)).state).toBe('queued');
    await t.judgeAll();
    expect((await Submission.findById(sub.id)).verdict).toBe('AC');
  });

  it('still judges practice submissions straight away', async () => {
    const u = await makeUser('prac');
    const res = await api().post('/api/submissions').set(u.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: SUM });
    expect(res.status).toBe(201);
    expect(res.body.submission).toMatchObject({ state: 'done', verdict: 'AC' });
  });
});

describe('Leaderboard cache', () => {
  it('works the leaderboard out once per contest within the cache time', async () => {
    env.submitQueue = false;
    const host = await makeUser('cache');
    const res = await api()
      .post('/api/contests')
      .set(host.auth)
      .send({ title: 'Cache Cup', startsAt: new Date(Date.now() + 60_000).toISOString(), durationMinutes: 60, problems: [{ slug: 'sum-of-two', points: 100 }] });
    const slug = res.body.contest.slug;
    const amy = await makeUser('amy');
    await api().post(`/api/contests/${slug}/join`).set(amy.auth).send({});
    await Contest.updateOne({ slug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });

    const saved = env.leaderboardCacheMs;
    env.leaderboardCacheMs = 60_000;
    try {
      const c = await Contest.findOne({ slug });
      const first = await computeLeaderboard(c);
      expect(first[0].score).toBe(0);
      await api().post('/api/submissions').set(amy.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: SUM, contestSlug: slug });
      expect((await computeLeaderboard(c))[0].score).toBe(0); // same cached result
      clearLeaderboardCache(slug);
      expect((await computeLeaderboard(c))[0].score).toBe(100); // worked out again
    } finally {
      env.leaderboardCacheMs = saved;
      clearLeaderboardCache();
    }
  });
});
