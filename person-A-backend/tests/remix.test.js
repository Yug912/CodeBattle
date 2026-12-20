import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({ getRoom: vi.fn(), notifySubmission: vi.fn(async () => {}), notifyContestUpdate: vi.fn() }));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { Problem } = await import('../src/models/Problem.js');
const { remixContests, orderCandidates, difficultyShape, creditDifficulty } = await import('../src/services/remix.js');

beforeAll(setupDB);
afterAll(teardownDB);

// Two fake LeetCode contests, 4 questions each (credit 3 = easy … 6 = hard)
const contestQs = (c) => [3, 4, 5, 6].map((credit, i) => ({ title: `${c} Q${i + 1}`, titleSlug: `${c}-q${i + 1}`, credit }));
const fetchContest = vi.fn(async (c) => contestQs(c));
const fetchDraft = vi.fn(async (slug) => ({ draft: { title: `Original ${slug}`, difficulty: 'medium', description: 'x', constraints: '', samples: [] } }));
// A stand-in for Claude: a "double the number" problem in Python (so the real judge can build the tests)
const rewriteOk = (draft) => ({
  language: 'python',
  title: `Fresh ${draft.title.split(' ').pop()}`,
  description: 'Print **twice** the number.',
  inputFormat: 'One integer x.',
  outputFormat: '2x',
  constraints: '0 ≤ x ≤ 10^9',
  tags: ['Math', 'warm up'],
  sampleInputs: ['3', '10\n'],
  sampleExplanation: '3 doubled is 6.',
  solutionCpp: 'print(int(input())*2)',
  generatorCpp: 'i=int(input())\nprint(i*7)',
});

describe('remix: picking questions', () => {
  it('shapes the difficulty like a weekly round', () => {
    expect(difficultyShape(4)).toEqual(['easy', 'medium', 'medium', 'hard']);
    expect(difficultyShape(2)).toEqual(['easy', 'hard']);
    expect([3, 4, 5, 6, 7].map(creditDifficulty)).toEqual(['easy', 'medium', 'medium', 'hard', 'hard']);
  });

  it('puts one question of each wanted difficulty first, then the rest as backups', () => {
    const pool = [...contestQs('a'), ...contestQs('b')];
    const order = orderCandidates(pool, 4, () => 0.42);
    expect(order).toHaveLength(8);
    expect(order.slice(0, 4).map((q) => creditDifficulty(q.credit))).toEqual(['easy', 'medium', 'medium', 'hard']);
  });
});

describe('remix: building a contest', () => {
  let host;
  beforeAll(async () => {
    host = await makeUser('rmx');
  });

  it('builds renamed problems with judge-made tests, and replaces one that fails with a backup', async () => {
    let calls = 0;
    const rewrite = vi.fn(async (draft) => {
      calls += 1;
      if (calls === 2) throw new Error('the generated solution does not compile');
      return rewriteOk(draft);
    });
    const out = await remixContests({ contests: ['weekly-contest-1', 'weekly-contest-2'], count: 4, userId: host.user.id }, { fetchContest, fetchDraft, rewrite, rng: () => 0.3 });

    expect(out.poolSize).toBe(8);
    expect(out.problems).toHaveLength(4);
    expect(out.failed).toEqual([{ from: expect.any(Object), reason: 'the generated solution does not compile' }]);
    expect(rewrite).toHaveBeenCalledTimes(5); // 4 + 1 backup
    // easiest first, and questions from both contests are in the pool
    expect(out.problems[0].difficulty).toBe('easy');
    expect(out.problems.at(-1).difficulty).toBe('hard');

    const saved = await Problem.findOne({ slug: out.problems[0].slug }).select('+hiddenTests +referenceSolution +generator +remixedFrom');
    expect(saved).toMatchObject({ visibility: 'unlisted', title: expect.stringMatching(/^Fresh /), tags: ['math', 'warm-up'] });
    expect(saved.author.toString()).toBe(host.user.id);
    expect(saved.samples.map((s) => [s.input, s.output])).toEqual([['3\n', '6\n'], ['10\n', '20\n']]); // outputs from the solution
    expect(saved.hiddenTests).toHaveLength(12);
    expect([saved.hiddenTests[1].input, saved.hiddenTests[1].output]).toEqual(['14\n', '28\n']);
    expect(saved.remixedFrom).toMatchObject({ site: 'leetcode', url: expect.stringContaining('leetcode.com/problems/') });

    // contestants never see the source; the host does (edit view)
    const pub = await api().get(`/api/problems/${saved.slug}`).set(host.auth);
    expect(JSON.stringify(pub.body)).not.toMatch(/leetcode|Original/i);
    const edit = await api().get(`/api/challenges/${saved.slug}`).set(host.auth);
    expect(edit.body.challenge.remixedFrom.url).toContain('leetcode.com/problems/');
  });

  it('never builds more problems than asked for, and stops early when the API is unusable', async () => {
    const before = await Problem.countDocuments({ author: host.user.id });
    const out = await remixContests({ contests: ['c1', 'c2'], count: 2, userId: host.user.id }, { fetchContest, fetchDraft, rewrite: async (d) => rewriteOk(d) });
    expect(out.problems).toHaveLength(2);
    expect(await Problem.countDocuments({ author: host.user.id })).toBe(before + 2);

    const { RemixError } = await import('../src/services/remix.js');
    const noKey = vi.fn(async () => {
      throw new RemixError('Rewriting needs Claude API access on the server');
    });
    await expect(remixContests({ contests: ['c1', 'c2'], count: 3, userId: host.user.id }, { fetchContest, fetchDraft, rewrite: noKey })).rejects.toThrow(/Claude API access/);
    expect(noKey.mock.calls.length).toBeLessThanOrEqual(3); // no retrying every backup
  });

  it('validates the request', async () => {
    const one = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400'] });
    expect(one.status).toBe(400);
    const bad = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400', 'two-sum'] });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toMatch(/not a LeetCode contest/);
    const dup = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400', 'https://leetcode.com/contest/weekly-contest-400/'] });
    expect(dup.status).toBe(400);
    expect(JSON.stringify(dup.body)).toMatch(/2 different contests/);
    const anon = await api().post('/api/contests/remix').send({ contests: ['weekly-contest-1', 'weekly-contest-2'] });
    expect(anon.status).toBe(401);
  });
});
