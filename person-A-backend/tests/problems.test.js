import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, makeUser, setupDB, teardownDB } from './helpers.js';
import { Submission } from '../src/models/Submission.js';

beforeAll(setupDB);
afterAll(teardownDB);

describe('problems', () => {
  it('lists summaries, filterable by difficulty', async () => {
    const all = await api().get('/api/problems');
    expect(all.body.problems).toHaveLength(177); // 257 official minus the 80 still in the weekly reserve
    const easy = await api().get('/api/problems?difficulty=easy');
    expect(easy.body.problems.every((p) => p.difficulty === 'easy')).toBe(true);
    expect((await api().get('/api/problems?difficulty=impossible')).status).toBe(400);
  });

  it('never exposes hidden tests', async () => {
    const res = await api().get('/api/problems/max-subarray');
    expect(res.status).toBe(200);
    expect(res.body.problem.samples.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toMatch(/hiddenTests/);
    const rnd = await api().get('/api/problems/random');
    expect(JSON.stringify(rnd.body)).not.toMatch(/hiddenTests/);
  });

  it('404s unknown slugs', async () => {
    expect((await api().get('/api/problems/nope')).status).toBe(404);
  });

  it('random excludes problems the players already solved, with fallback', async () => {
    const u = await makeUser();
    const easy = (await api().get('/api/problems?difficulty=easy&source=official')).body.problems.map((p) => p.slug);
    const keep = 'reverse-words';
    // "solve" every easy problem except one, so random must pick that one
    await Submission.insertMany(
      easy.filter((s) => s !== keep).map((problemSlug) => ({ user: u.user.id, problemSlug, language: 'python', code: 'x', verdict: 'AC' })),
    );
    for (let i = 0; i < 10; i++) {
      const res = await api().get(`/api/problems/random?difficulty=easy&excludeSolvedBy=${u.user.id}`);
      expect(res.body.problem.slug).toBe(keep);
    }
    await Submission.create({ user: u.user.id, problemSlug: keep, language: 'python', code: 'x', verdict: 'AC' });
    const fallback = await api().get(`/api/problems/random?difficulty=easy&excludeSolvedBy=${u.user.id}`);
    expect(fallback.status).toBe(200); // solved everything → still get a problem
  });
});

describe('interactive practice endpoints', () => {
  it('lists acceptance stats and my solved / attempted status', async () => {
    const u = await makeUser('stat');
    const before = await api().get('/api/problems').set(u.auth);
    expect(before.body.problems.every((p) => p.status === null)).toBe(true);
    // problems no other test submits to
    await api().post('/api/submissions').set(u.auth).send({ problemSlug: 'top-k-frequent', language: 'python', code: 'print(0)' });
    await api().post('/api/submissions').set(u.auth).send({ problemSlug: 'top-k-frequent', language: 'python', code: 'import sys\nfrom collections import Counter\nd=sys.stdin.read().split()\nn,k=int(d[0]),int(d[1])\nc=Counter(d[2:2+n])\nprint("\\n".join(f"{w} {x}" for w,x in sorted(c.items(),key=lambda p:(-p[1],p[0]))[:k]))' });
    await api().post('/api/submissions').set(u.auth).send({ problemSlug: 'anagram-groups', language: 'python', code: 'print(1)' });
    const res = await api().get('/api/problems').set(u.auth);
    const by = Object.fromEntries(res.body.problems.map((p) => [p.slug, p]));
    expect(by['top-k-frequent'].status).toBe('solved');
    expect(by['anagram-groups'].status).toBe('attempted');
    expect(by['edit-distance'].status).toBeNull();
    expect(by['top-k-frequent'].stats).toMatchObject({ submissions: 2, accepted: 1, solvers: 1, acceptance: 50 });
    expect(by['edit-distance'].stats).toEqual({ submissions: 0, accepted: 0, solvers: 0, acceptance: null });
    // anonymous: stats yes, status null
    const anon = await api().get('/api/problems');
    expect(anon.body.problems.find((p) => p.slug === 'top-k-frequent')).toMatchObject({ status: null, stats: { accepted: 1 } });
  });

  it('runs all samples in one call and compares them', async () => {
    const u = await makeUser('smp');
    const ok = await api().post('/api/judge/run-samples').set(u.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: 'a,b=map(int,input().split())\nprint(a+b)' });
    expect(ok.body).toMatchObject({ passed: 2, total: 2 });
    expect(ok.body.results[0]).toMatchObject({ input: '2 3\n', expected: '5\n', output: '5\n', passed: true, status: 'OK' });
    const half = await api().post('/api/judge/run-samples').set(u.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: 'print(5)' });
    expect(half.body.results.map((r) => r.passed)).toEqual([true, false]);
    const crash = await api().post('/api/judge/run-samples').set(u.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: 'raise SystemExit(1)' });
    expect(crash.body.results[0].status).toBe('RE');
    expect((await api().post('/api/judge/run-samples').set(u.auth).send({ problemSlug: 'nope', language: 'python', code: 'x' })).status).toBe(404);
  });

  it('per-problem history includes the code', async () => {
    const u = await makeUser('his');
    await api().post('/api/submissions').set(u.auth).send({ problemSlug: 'fizzbuzz', language: 'python', code: 'print("v1")' });
    const res = await api().get('/api/submissions/mine?problem=fizzbuzz').set(u.auth);
    expect(res.body.submissions).toHaveLength(1);
    expect(res.body.submissions[0]).toMatchObject({ problemSlug: 'fizzbuzz', code: 'print("v1")', verdict: 'WA' });
    const all = await api().get('/api/submissions/mine').set(u.auth);
    expect(all.body.submissions[0].code).toBeUndefined();
  });
});
