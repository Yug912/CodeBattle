import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const realtime = await import('../src/services/realtime.js');
const { Contest } = await import('../src/models/Contest.js');

beforeAll(setupDB);
afterAll(teardownDB);

const SUM = 'a,b=map(int,input().split())\nprint(a+b)';
const challengeBody = (over = {}) => ({
  title: 'Double It',
  difficulty: 'easy',
  tags: ['math'],
  description: 'Read n and print **2n**.',
  inputFormat: 'One integer n',
  outputFormat: '2n',
  constraints: '|n| ≤ 10^9',
  samples: [{ input: '2\n', output: '4\n', explanation: '' }],
  hiddenTests: [
    { input: '5\n', output: '10\n' },
    { input: '-3\n', output: '-6\n' },
    { input: '0\n', output: '0\n' },
  ],
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  visibility: 'unlisted',
  referenceSolution: { language: 'python', code: 'print(int(input())*2)' },
  ...over,
});
const minutesFromNow = (m) => new Date(Date.now() + m * 60_000).toISOString();

describe('challenges', () => {
  let author;
  let other;
  let slug;
  beforeAll(async () => {
    author = await makeUser('auth');
    other = await makeUser('oth');
  });

  it('creates a challenge with a unique slug and default starter code', async () => {
    const res = await api().post('/api/challenges').set(author.auth).send(challengeBody());
    expect(res.status).toBe(201);
    slug = res.body.challenge.slug;
    expect(slug).toMatch(/^double-it-[a-f0-9]{4}$/);
    expect(res.body.challenge.hiddenTests).toHaveLength(3);
    expect(res.body.challenge.starterCode.python).toContain('sys.stdin');
  });

  it('validates input', async () => {
    const res = await api().post('/api/challenges').set(author.auth).send(challengeBody({ hiddenTests: [], samples: [] }));
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.path)).toEqual(expect.arrayContaining(['samples', 'hiddenTests']));
  });

  it('unlisted challenges are hidden from Practice and from strangers', async () => {
    const list = await api().get('/api/problems');
    expect(list.body.problems.some((p) => p.slug === slug)).toBe(false);
    expect((await api().get(`/api/problems/${slug}`)).status).toBe(404);
    expect((await api().get(`/api/problems/${slug}`).set(other.auth)).status).toBe(404);
    expect((await api().get(`/api/problems/${slug}`).set(author.auth)).status).toBe(200);
    const sub = await api().post('/api/submissions').set(other.auth).send({ problemSlug: slug, language: 'python', code: 'print(1)' });
    expect(sub.status).toBe(404);
  });

  it('only the author can read the edit view, update or delete', async () => {
    expect((await api().get(`/api/challenges/${slug}`).set(other.auth)).status).toBe(403);
    const edit = await api().get(`/api/challenges/${slug}`).set(author.auth);
    expect(edit.body.challenge.referenceSolution.language).toBe('python');
    expect((await api().put(`/api/challenges/${slug}`).set(other.auth).send(challengeBody())).status).toBe(403);
  });

  it('public challenges show up in Practice as community problems, but never in battles', async () => {
    const res = await api().put(`/api/challenges/${slug}`).set(author.auth).send(challengeBody({ visibility: 'public' }));
    expect(res.status).toBe(200);
    const community = await api().get('/api/problems?source=community');
    expect(community.body.problems).toEqual([expect.objectContaining({ slug, official: false, author: expect.objectContaining({ username: author.user.username }) })]);
    const official = await api().get('/api/problems?source=official');
    expect(official.body.problems.every((p) => p.official)).toBe(true);
    for (let i = 0; i < 8; i++) {
      const r = await api().get('/api/problems/random?difficulty=easy');
      expect(r.body.problem.slug).not.toBe(slug);
    }
    // practising a public community challenge works
    const sub = await api().post('/api/submissions').set(other.auth).send({ problemSlug: slug, language: 'python', code: 'print(int(input())*2)' });
    expect(sub.body.submission.verdict).toBe('AC');
    await api().put(`/api/challenges/${slug}`).set(author.auth).send(challengeBody()); // back to unlisted
  });

  it('validate runs a reference solution: checks outputs and generates missing ones', async () => {
    const res = await api()
      .post('/api/challenges/validate')
      .set(author.auth)
      .send({ language: 'python', code: 'print(int(input())*2)', inputs: ['2\n', '7\n', '1\n'], expected: ['4\n', null, '3\n'] });
    expect(res.body.results.map((r) => r.matches)).toEqual([true, null, false]);
    expect(res.body.results[1].output).toBe('14\n');
    expect(res.body.allOk).toBe(false);
    const ce = await api().post('/api/challenges/validate').set(author.auth).send({ language: 'cpp', code: 'nope', inputs: ['1'] });
    const { localToolchainAvailable } = await import('../src/judge/languages.js');
    if (await localToolchainAvailable('cpp')) expect(ce.body.compileError).toBeTruthy();
  });

  it('generate builds hidden tests from a generator + an accepted solution', async () => {
    const generator = {
      language: 'python',
      // test i: i==3 crashes, i==4 repeats test 1 (duplicate), others print "i*10"
      code: 'i=int(input())\nif i==3: raise SystemExit(1)\nprint(10 if i==4 else i*10)',
    };
    const solution = { language: 'python', code: 'print(int(input())*2)' };
    const res = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution, generator, count: 5, samples: [{ input: '2\n', output: '4\n' }] });
    expect(res.status).toBe(200);
    // 5 asked for: input 3 is bad and 4 is a duplicate, so inputs 6 and 7 are generated to make up the count
    expect(res.body.tests.map((t) => [t.n, t.input, t.output])).toEqual([
      [1, '10\n', '20\n'],
      [2, '20\n', '40\n'],
      [5, '50\n', '100\n'],
      [6, '60\n', '120\n'],
      [7, '70\n', '140\n'],
    ]);
    expect(res.body).toMatchObject({ requested: 5, untrusted: false, crashed: 0, unstable: 0 });
    expect(res.body.duplicates).toBe(1);
    expect(res.body.skipped).toEqual([{ n: 3, reason: expect.stringContaining('generator crashed') }]);

    // a solution that fails a sample is refused (its outputs can't be trusted)
    const wrong = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'print(int(input())*3)' }, generator, count: 2, samples: [{ input: '2\n', output: '4\n' }] });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.message).toMatch(/wrong answer on sample 1/);

    // the solution timing out on a generated input skips that test
    const slow = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'import time\nn=int(input())\nif n==20: time.sleep(5)\nprint(n)' }, generator: { language: 'python', code: 'print(int(input())*10)' }, count: 2, timeLimitMs: 500 });
    expect(slow.body.tests.map((t) => t.n)).toEqual([1, 3]); // input 3 replaces the slow input 2
    expect(slow.body.skipped[0]).toMatchObject({ n: 2, reason: expect.stringContaining('took too long') });
  });

  it('generate offers no tests when the solution crashes or changes its answer (outputs untrusted)', async () => {
    const generator = { language: 'python', code: 'print(int(input()))' };
    // crashes on input 4 (like an array that is too small for the inputs): nothing can be trusted
    const crash = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'n=int(input())\nassert n!=4\nprint(n*2)' }, generator, count: 6 });
    expect(crash.status).toBe(200);
    expect(crash.body).toMatchObject({ tests: [], untrusted: true, crashed: 1, requested: 6 });
    expect(crash.body.skipped).toEqual([{ n: 4, reason: expect.stringContaining('crashed') }]);

    // a different answer on the second run: nothing can be trusted either
    const random = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'import random\ninput()\nprint(random.random())' }, generator, count: 3 });
    expect(random.body).toMatchObject({ tests: [], untrusted: true, crashed: 0 });
    expect(random.body.unstable).toBeGreaterThan(0);
    expect(random.body.skipped[0].reason).toMatch(/different answers/);
  });

  it('big test sets: up to 8 MB in total saves; more is refused with a clear message', async () => {
    const big = (kb) => `${'7 '.repeat(kb * 512)}\n`; // kb KB of input
    // 14 tests of 200 KB = 2.8 MB: used to fail with "Payload too large" (the old 2 MB limit)
    const ok = await api()
      .post('/api/challenges')
      .set(author.auth)
      .send(challengeBody({ title: 'Big Tests', hiddenTests: Array.from({ length: 14 }, () => ({ input: big(200), output: '1\n' })) }));
    expect(ok.status).toBe(201);
    // 40 tests of 250 KB = 10 MB: over the 8 MB total
    const tooBig = await api()
      .post('/api/challenges')
      .set(author.auth)
      .send(challengeBody({ title: 'Too Big', hiddenTests: Array.from({ length: 40 }, () => ({ input: big(250), output: '1\n' })) }));
    expect(tooBig.status).toBe(400);
    expect(tooBig.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'hiddenTests', message: expect.stringMatching(/at most 8 MB; these are 9\.8 MB/) })]));
  });

  it('generation stops adding tests before the 8 MB total', async () => {
    const res = await api()
      .post('/api/challenges/generate')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'print(1)' }, generator: { language: 'python', code: "i=int(input())\nprint(str(i)+' '+'x'*250000)" }, count: 40 });
    expect(res.status).toBe(200);
    expect(res.body.totalBytes).toBeLessThanOrEqual(8 * 1024 * 1024);
    expect(res.body.tests.length).toBeGreaterThan(25);
    expect(res.body.tests.length).toBeLessThan(40);
    expect(res.body.skipped.some((k) => /under 8 MB in total/.test(k.reason))).toBe(true);
  }, 120_000);

  it('saves the generator with the challenge (author only)', async () => {
    const body = { ...challengeBody(), generator: { language: 'cpp', code: 'int main(){}' } };
    await api().put(`/api/challenges/${slug}`).set(author.auth).send(body).expect(200);
    const got = await api().get(`/api/challenges/${slug}`).set(author.auth);
    expect(got.body.challenge.generator).toEqual({ language: 'cpp', code: 'int main(){}' });
    const pub = await api().get(`/api/problems/${slug}`).set(author.auth);
    expect(pub.body.problem?.generator).toBeUndefined();
  });

  it('lists my challenges with test counts', async () => {
    const res = await api().get('/api/challenges/mine').set(author.auth);
    expect(res.body.challenges[0]).toMatchObject({ slug, tests: 4, contests: 0 });
  });

  describe('contests', () => {
    let alice;
    let bob;
    let carol;
    let contestSlug;
    beforeAll(async () => {
      alice = await makeUser('ali');
      bob = await makeUser('bob');
      carol = await makeUser('car');
    });

    const create = (body, who = author) =>
      api()
        .post('/api/contests')
        .set(who.auth)
        .send({
          title: 'Weekly #1',
          description: 'Have fun',
          startsAt: minutesFromNow(30),
          durationMinutes: 120,
          visibility: 'public',
          problems: [
            { slug, points: 100 },
            { slug: 'sum-of-two', points: 50 },
          ],
          ...body,
        });

    it('a running contest can be extended (open pages are told), never shortened', async () => {
      const res = await create({});
      const cs = res.body.contest.slug;
      const startsAt = new Date(Date.now() - 10 * 60_000);
      await Contest.updateOne({ slug: cs }, { startsAt, endsAt: new Date(startsAt.getTime() + 60 * 60_000) });
      realtime.notifyContestUpdate.mockClear();
      const longer = await api().patch(`/api/contests/${cs}`).set(author.auth).send({ durationMinutes: 75 });
      expect(longer.status).toBe(200);
      expect(new Date(longer.body.contest.endsAt).getTime()).toBe(startsAt.getTime() + 75 * 60_000);
      expect(realtime.notifyContestUpdate).toHaveBeenCalledWith(cs);
      expect((await api().patch(`/api/contests/${cs}`).set(author.auth).send({ durationMinutes: 30 })).status).toBe(409);
      // a title change alone doesn't send an update
      realtime.notifyContestUpdate.mockClear();
      expect((await api().patch(`/api/contests/${cs}`).set(author.auth).send({ title: 'Renamed' })).status).toBe(200);
      expect(realtime.notifyContestUpdate).not.toHaveBeenCalled();
      await Contest.deleteOne({ slug: cs });
    });

    it('rejects bad contests', async () => {
      expect((await create({ startsAt: minutesFromNow(-60) })).status).toBe(400);
      expect((await create({ durationMinutes: 5 })).status).toBe(400);
      expect((await create({ problems: [] })).status).toBe(400);
      expect((await create({ problems: [{ slug: 'nope', points: 10 }] })).status).toBe(400);
      expect((await create({ problems: [{ slug, points: 10 }, { slug, points: 20 }] })).status).toBe(400);
      // someone else's unlisted challenge can't be used
      expect((await create({}, alice)).status).toBe(403);
    });

    it('creates an upcoming contest; problems stay hidden until it starts', async () => {
      const res = await create({});
      expect(res.status).toBe(201);
      contestSlug = res.body.contest.slug;
      expect(res.body.contest).toMatchObject({ status: 'upcoming', isOwner: true, problemCount: 2 });

      const asOwner = await api().get(`/api/contests/${contestSlug}`).set(author.auth);
      expect(asOwner.body.contest.problems).toHaveLength(2);
      const asAlice = await api().get(`/api/contests/${contestSlug}`).set(alice.auth);
      expect(asAlice.body.contest.problems).toBeNull();
      expect((await api().get(`/api/contests/${contestSlug}/problems/${slug}`).set(alice.auth)).status).toBe(403);

      const upcoming = await api().get('/api/contests?status=upcoming');
      expect(upcoming.body.contests.map((c) => c.slug)).toContain(contestSlug);
    });

    it('joins before the start; owner cannot join; cannot submit early', async () => {
      expect((await api().post(`/api/contests/${contestSlug}/join`).set(alice.auth).send({})).body.joined).toBe(true);
      expect((await api().post(`/api/contests/${contestSlug}/join`).set(author.auth).send({})).status).toBe(400);
      const early = await api().post('/api/submissions').set(alice.auth).send({ problemSlug: slug, language: 'python', code: 'print(1)', contestSlug });
      expect(early.status).toBe(400);
      const mine = await api().get('/api/contests?status=mine').set(alice.auth);
      expect(mine.body.contests[0]).toMatchObject({ slug: contestSlug, joined: true });
    });

    it('owner can edit everything before the start', async () => {
      const res = await api().patch(`/api/contests/${contestSlug}`).set(author.auth).send({ durationMinutes: 90, title: 'Weekly #1 (edited)' });
      expect(res.status).toBe(200);
      expect(new Date(res.body.contest.endsAt) - new Date(res.body.contest.startsAt)).toBe(90 * 60_000);
      expect((await api().patch(`/api/contests/${contestSlug}`).set(alice.auth).send({ title: 'hax' })).status).toBe(403);
    });

    it('running: partial scoring, best score counts, ranking and tie-breaks', async () => {
      // start it now
      await Contest.updateOne({ slug: contestSlug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });
      await api().post(`/api/contests/${contestSlug}/join`).set(bob.auth).send({});

      const sub = (who, problemSlug, code) =>
        api().post('/api/submissions').set(who.auth).send({ problemSlug, language: 'python', code, contestSlug });

      // carol never joined
      expect((await sub(carol, slug, 'print(1)')).status).toBe(403);
      // not in contest
      expect((await sub(alice, 'max-subarray', 'print(1)')).status).toBe(400);

      // alice: partial (passes "2→4" sample and "0→0"?? no: prints n+2 → only 2→4 passes): 1/4 of 100 = 25
      const partial = await sub(alice, slug, 'print(int(input())+2)');
      expect(partial.body.submission).toMatchObject({ verdict: 'WA', passed: 1, total: 4, score: 25 });
      expect(realtime.notifyContestUpdate).toHaveBeenCalledWith(contestSlug);

      // bob: full on the challenge = 100
      expect((await sub(bob, slug, 'print(int(input())*2)')).body.submission.score).toBe(100);
      // alice: full on challenge (100) + full on sum-of-two (50) = 150, then a worse attempt doesn't lower it
      await sub(alice, slug, 'print(int(input())*2)');
      await sub(alice, 'sum-of-two', SUM);
      await sub(alice, slug, 'print(0)');

      const lb = await api().get(`/api/contests/${contestSlug}/leaderboard`).set(alice.auth);
      expect(lb.body.rows.map((r) => [r.user.username, r.score, r.rank])).toEqual([
        [alice.user.username, 150, 1],
        [bob.user.username, 100, 2],
      ]);
      expect(lb.body.rows[0].problems[slug]).toMatchObject({ score: 100, attempts: 3, solved: true });
      expect(lb.body.rows[0].solved).toBe(2);

      // bob ties alice later → alice still first (reached 150 earlier)
      await sub(bob, 'sum-of-two', SUM);
      const lb2 = await api().get(`/api/contests/${contestSlug}/leaderboard`);
      expect(lb2.body.rows.map((r) => r.user.username)).toEqual([alice.user.username, bob.user.username]);
      expect(lb2.body.rows.map((r) => r.score)).toEqual([150, 150]);
      expect(lb2.body.rows.map((r) => r.rank)).toEqual([1, 2]);

      const detail = await api().get(`/api/contests/${contestSlug}`).set(bob.auth);
      expect(detail.body.contest.problems[0].my).toMatchObject({ score: 100, solved: true });
    });

    it('running: owner can only extend, and challenge tests are locked', async () => {
      expect((await api().patch(`/api/contests/${contestSlug}`).set(author.auth).send({ problems: [{ slug, points: 1 }] })).status).toBe(409);
      expect((await api().patch(`/api/contests/${contestSlug}`).set(author.auth).send({ durationMinutes: 5 })).status).toBe(400);
      expect((await api().patch(`/api/contests/${contestSlug}`).set(author.auth).send({ durationMinutes: 600 })).status).toBe(200);
      const changed = challengeBody({ hiddenTests: [{ input: '1\n', output: '2\n' }] });
      expect((await api().put(`/api/challenges/${slug}`).set(author.auth).send(changed)).status).toBe(409);
      const wording = challengeBody({ description: 'Read n and print **twice** n.' });
      expect((await api().put(`/api/challenges/${slug}`).set(author.auth).send(wording)).status).toBe(200);
      expect((await api().delete(`/api/challenges/${slug}`).set(author.auth)).status).toBe(409);
    });

    it('participants (and only them) can open the unlisted challenge while it runs', async () => {
      expect((await api().get(`/api/problems/${slug}`).set(alice.auth)).status).toBe(200);
      expect((await api().get(`/api/problems/${slug}`).set(carol.auth)).status).toBe(404);
      const cp = await api().get(`/api/contests/${contestSlug}/problems/${slug}`).set(bob.auth);
      expect(cp.body).toMatchObject({ points: 100, my: { score: 100 } });
      expect(JSON.stringify(cp.body)).not.toMatch(/hiddenTests|referenceSolution/);
    });

    it('ended: read-only, open to everyone, submissions no longer count', async () => {
      await Contest.updateOne({ slug: contestSlug }, { endsAt: new Date(Date.now() - 1000) });
      const late = await api().post('/api/submissions').set(bob.auth).send({ problemSlug: slug, language: 'python', code: 'print(1)', contestSlug });
      expect(late.status).toBe(400);
      expect((await api().post(`/api/contests/${contestSlug}/join`).set(carol.auth).send({})).status).toBe(400);
      expect((await api().patch(`/api/contests/${contestSlug}`).set(author.auth).send({ title: 'Renamed later' })).status).toBe(409);
      // after it ends anyone can view and practise the unlisted problem
      expect((await api().get(`/api/problems/${slug}`).set(carol.auth)).status).toBe(200);
      expect((await api().get(`/api/contests/${contestSlug}`)).body.contest.problems).toHaveLength(2);
      const past = await api().get('/api/contests?status=ended');
      expect(past.body.contests.map((c) => c.slug)).toContain(contestSlug);
    });

    it('private contests need the join code', async () => {
      const res = await create({ visibility: 'private', title: 'Secret round', problems: [{ slug: 'sum-of-two', points: 10 }] }, alice);
      const { slug: s, joinCode } = res.body.contest;
      expect(joinCode).toMatch(/^[A-F0-9]{8}$/);
      expect((await api().get('/api/contests?status=upcoming')).body.contests.map((c) => c.slug)).not.toContain(s);
      expect((await api().get(`/api/contests/${s}`).set(bob.auth)).body.contest.joinCode).toBeUndefined();
      expect((await api().post(`/api/contests/${s}/join`).set(bob.auth).send({ code: 'WRONG' })).status).toBe(403);
      expect((await api().post(`/api/contests/${s}/join`).set(bob.auth).send({ code: joinCode.toLowerCase() })).status).toBe(200);
      // owner can delete before start
      expect((await api().delete(`/api/contests/${s}`).set(alice.auth)).status).toBe(204);
    });
  });
});
