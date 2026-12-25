import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({ getRoom: vi.fn(), notifySubmission: vi.fn(async () => {}), notifyContestUpdate: vi.fn() }));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { Problem } = await import('../src/models/Problem.js');
const { remixContests, planRemix, orderCandidates, difficultyShape, creditDifficulty } = await import('../src/services/remix.js');
const { parseContestRef, codechefDifficulties, fetchQuestionDraft } = await import('../src/services/importer.js');

beforeAll(setupDB);
afterAll(teardownDB);

// Two fake LeetCode contests, 4 questions each (credit 3 = easy … 6 = hard)
const contestQs = (c) => [3, 4, 5, 6].map((credit, i) => ({ title: `${c} Q${i + 1}`, titleSlug: `${c}-q${i + 1}`, credit }));
const fetchContest = vi.fn(async (c) => contestQs(c));
const fetchDraft = vi.fn(async (q) => ({
  title: `Original ${q.titleSlug ?? q.title}`,
  difficulty: 'medium',
  description: q.statement ?? 'x',
  constraints: '',
  samples: [{ input: '4\n', output: '8\n' }, { input: '0\n', output: '0\n' }],
  notation: 'stdin',
}));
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
  exampleInputs: ['4', '0\n'],
  multipleAnswers: false,
  solutionCpp: 'print(int(input())*2)',
  generatorCpp: 'i=int(input())\nprint(i*7)',
  smallGeneratorCpp: 'i=int(input())\nprint(i)',
});
// A stand-in for the separate brute-force call
const brute = vi.fn(async () => ({ language: 'python', bruteCpp: 'x=int(input())\nprint(sum(2 for _ in range(x)))' }));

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
    const out = await remixContests({ contests: ['weekly-contest-1', 'weekly-contest-2'], count: 4, userId: host.user.id }, { fetchContest, fetchDraft, rewrite, brute, rng: () => 0.3 });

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
    const out = await remixContests({ contests: ['c1', 'c2'], count: 2, userId: host.user.id }, { fetchContest, fetchDraft, brute, rewrite: async (d) => rewriteOk(d) });
    expect(out.problems).toHaveLength(2);
    expect(await Problem.countDocuments({ author: host.user.id })).toBe(before + 2);

    const { RemixError } = await import('../src/services/remix.js');
    const noKey = vi.fn(async () => {
      throw new RemixError('Rewriting needs Claude API access on the server');
    });
    await expect(remixContests({ contests: ['c1', 'c2'], count: 3, userId: host.user.id }, { fetchContest, fetchDraft, brute, rewrite: noKey })).rejects.toThrow(/Claude API access/);
    expect(noKey.mock.calls.length).toBeLessThanOrEqual(3); // no retrying every backup
  });

  it('validates the request', async () => {
    const one = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400'] });
    expect(one.status).toBe(400);
    const bad = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400', 'two-sum'] });
    expect(bad.status).toBe(400);
    expect(JSON.stringify(bad.body)).toMatch(/not a contest we know/);
    const dup = await api().post('/api/contests/remix').set(host.auth).send({ contests: ['weekly-contest-400', 'https://leetcode.com/contest/weekly-contest-400/'] });
    expect(dup.status).toBe(400);
    expect(JSON.stringify(dup.body)).toMatch(/2 different contests/);
    const anon = await api().post('/api/contests/remix').send({ contests: ['weekly-contest-1', 'weekly-contest-2'] });
    expect(anon.status).toBe(401);
  });
});

describe('remix: LeetCode, Codeforces and CodeChef contests', () => {
  let host;
  beforeAll(async () => {
    host = await makeUser('rmx2');
  });

  it('understands contest ids and links from all three sites', () => {
    const key = (r) => parseContestRef(r)?.key ?? null;
    expect(key('weekly-contest-400')).toBe('leetcode:weekly-contest-400');
    expect(key('https://leetcode.com/contest/biweekly-contest-130/')).toBe('leetcode:biweekly-contest-130');
    expect(key('https://codeforces.com/contest/2000')).toBe('codeforces:2000');
    expect(key('CF 1999')).toBe('codeforces:1999');
    expect(key('https://www.codechef.com/START150D')).toBe('codechef:START150D');
    expect(key('start150')).toBe('codechef:START150');
    expect(key('https://www.codechef.com/problems/IOI2024')).toBe(null);
    expect(key('two-sum')).toBe(null);
  });

  it('rates CodeChef problems by how many people solved them', () => {
    expect(codechefDifficulties([{ successful_submissions: '1000' }, { successful_submissions: '300' }, { successful_submissions: '20' }])).toEqual(['easy', 'medium', 'hard']);
  });

  it('needs a pasted statement for Codeforces (servers may not download it)', async () => {
    const q = { site: 'codeforces', ref: { contestId: 2000, index: 'A' }, title: '2000A. Primary Task', difficulty: 'easy' };
    await expect(fetchQuestionDraft(q)).rejects.toThrow(/paste the statement/);
    const d = await fetchQuestionDraft({ ...q, statement: 'Given n integers, print their sum. The first line has n, the second the numbers.' });
    expect(d).toMatchObject({ notation: 'stdin', description: expect.stringContaining('print their sum') });
  });

  it('pools mixed sites, and only uses Codeforces picks that have a statement', async () => {
    const lc = (c) => [['easy', 'a'], ['medium', 'b'], ['hard', 'c']].map(([difficulty, x]) => ({ site: 'leetcode', ref: { titleSlug: `${c.id}-${x}` }, title: `${c.id} ${x}`, difficulty }));
    const cf = (c) => [['easy', 'A'], ['medium', 'B'], ['hard', 'C']].map(([difficulty, index]) => ({ site: 'codeforces', ref: { contestId: Number(c.id), index }, title: `${c.id}${index}`, difficulty, needsStatement: true }));
    const fetchMixed = vi.fn(async (c) => (c.site === 'codeforces' ? cf(c) : lc(c)));
    const contests = [parseContestRef('weekly-contest-1'), parseContestRef('cf2000')];

    const plan = await planRemix({ contests, count: 2 }, { fetchContest: fetchMixed, rng: () => 0.99 });
    expect(plan.poolSize).toBe(6);
    expect(plan.picks.map((q) => q.contest)).toContain('Codeforces 2000');

    // paste one Codeforces statement; the others are left out
    const picks = plan.picks.map((q) => (q.site === 'codeforces' && q.ref.index === 'A' ? { ...q, statement: 'Print twice the number you are given on the only line of input.' } : q));
    const used = [];
    const out = await remixContests(
      { contests, count: 2, userId: host.user.id, picks, poolSize: plan.poolSize },
      { fetchDraft: async (q) => (used.push(q), fetchDraft(q)), brute, rewrite: async (d) => rewriteOk(d) },
    );
    expect(out.problems).toHaveLength(2);
    expect(used.filter((q) => q.site === 'codeforces').every((q) => q.statement)).toBe(true);

    const onlyCf = plan.picks.filter((q) => q.site === 'codeforces');
    await expect(remixContests({ contests, count: 2, userId: host.user.id, picks: onlyCf }, { fetchDraft, brute, rewrite: async (d) => rewriteOk(d) })).rejects.toThrow(/Paste the statement/);
  });

  it('accepts validated picks only', async () => {
    const res = await api()
      .post('/api/contests/remix')
      .set(host.auth)
      .send({ contests: ['weekly-contest-1', 'cf2000'], picks: [{ site: 'leetcode', ref: { titleSlug: '../../etc' }, title: 'x', difficulty: 'easy', contest: 'c' }] });
    expect(res.status).toBe(400);
  });
});
