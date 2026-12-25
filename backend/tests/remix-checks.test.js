import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({ getRoom: vi.fn(), notifySubmission: vi.fn(async () => {}), notifyContestUpdate: vi.fn() }));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { Problem } = await import('../src/models/Problem.js');
const { remixContests, writeBruteForce } = await import('../src/services/remix.js');
const { answerValues, sameAnswer, multipleAnswerReason, BRUTE_MIN_INPUTS } = await import('../src/services/remixChecks.js');
const { smallHiddenTests } = await import('../src/services/dryRun.js');
const { fetchQuestionDraft } = await import('../src/services/importer.js');

beforeAll(setupDB);
afterAll(teardownDB);

// One fake contest with one question, so a failed problem isn't replaced by a backup
const fetchContest = async () => [{ title: 'Doubling', titleSlug: 'doubling', credit: 3 }];
const draftWith = (over = {}) => async () => ({
  title: 'Original Doubling',
  difficulty: 'easy',
  description: 'Given x, print 2x.',
  constraints: '0 <= x <= 100',
  samples: [{ input: 'x = 4\n', output: '8' }, { input: 'x = 0\n', output: '0' }], // LeetCode notation; answers from the source
  notation: 'leetcode',
  ...over,
});
// Fake AI replies, in Python so the real judge runs them
const rewriteWith = (over = {}) => ({
  language: 'python',
  title: 'Twin Lanterns',
  description: 'Each lantern has a twin. Print how many lanterns there are in total.',
  inputFormat: 'One integer x.',
  outputFormat: 'One integer.',
  constraints: '0 ≤ x ≤ 10^9',
  tags: ['math'],
  sampleInputs: ['3\n', '10\n'],
  sampleExplanation: '3 lanterns, 3 twins.',
  exampleInputs: ['4\n', '0\n'],
  multipleAnswers: false,
  solutionCpp: 'print(int(input())*2)',
  generatorCpp: 'i=int(input())\nprint(i*1000)',
  smallGeneratorCpp: 'i=int(input())\nprint(i+3)', // 4..35: 32 different inputs (10 is also a sample, so Dry Run skips it)
  ...over,
});
const bruteOk = vi.fn(async () => ({ language: 'python', bruteCpp: 'x=int(input())\nprint(sum(2 for _ in range(x)))' }));

const remixOne = (userId, deps) => remixContests({ contests: ['c1', 'c2'], count: 1, userId }, { fetchContest, ...deps });

describe('remix checks: comparing answers and spotting several-answer problems', () => {
  it('compares answer values, not punctuation', () => {
    expect(answerValues('[[1,2],[3]]')).toEqual(['1', '2', '3']);
    expect(sameAnswer('1 2\n3\n', '[[1,2],[3]]')).toBe(true);
    expect(sameAnswer('abc\n', '"abc"')).toBe(true);
    expect(sameAnswer('True\n', 'true')).toBe(true);
    expect(sameAnswer('2.50\n', '2.5')).toBe(true);
    expect(sameAnswer('2 1\n', '[1,2]')).toBe(false);
    expect(sameAnswer('2\n1 2\n', '[1,2]')).toBe(false); // an extra count is a different answer
    expect(sameAnswer('', '')).toBe(false);
  });

  it('spots wording that allows several correct answers', () => {
    expect(multipleAnswerReason('You may return the answer in any order.')).toMatch(/several correct answers \("in any order"\)/);
    expect(multipleAnswerReason('If there are multiple answers, print any of them.')).toMatch(/several correct answers/);
    expect(multipleAnswerReason('Print the minimum number of moves.')).toBe(null);
  });
});

describe('remix checks: building problems', () => {
  let host;
  beforeAll(async () => {
    host = await makeUser('chk');
  });
  afterEach(() => vi.clearAllMocks());

  it('rejects a wrong AI solution on the original examples, after one retry that is told what failed', async () => {
    const before = await Problem.countDocuments({ author: host.user.id });
    const rewrite = vi.fn(async () => rewriteWith({ solutionCpp: 'print(int(input())*3)' }));
    const out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite, brute: bruteOk });

    expect(out.problems).toHaveLength(0);
    expect(out.failed[0].reason).toBe('failed a check twice: the solution gives a wrong answer on original example 1: expected 8, got 12');
    expect(rewrite).toHaveBeenCalledTimes(2);
    expect(rewrite.mock.calls[0][1].feedback).toBeUndefined();
    expect(rewrite.mock.calls[1][1].feedback).toMatch(/wrong answer on original example 1/);
    expect(await Problem.countDocuments({ author: host.user.id })).toBe(before); // never offered
  });

  it('rejects a solution that passes the examples but disagrees with the separate brute force', async () => {
    // right on 4 and 0, wrong from 20 up: only the brute-force comparison can catch it
    const rewrite = vi.fn(async () => rewriteWith({ solutionCpp: 'x=int(input())\nprint(x*2 if x<20 else x*2+1)' }));
    const out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite, brute: bruteOk });
    expect(out.problems).toHaveLength(0);
    expect(out.failed[0].reason).toMatch(/^failed a check twice: the solution and a separately written brute-force solution disagree on this input:\n20\n\(solution: 41, brute force: 40\)/);
    expect(bruteOk).toHaveBeenCalledTimes(2);
  });

  it('builds the problem when the retry fixes it, and saves only the checks that really ran', async () => {
    const rewrite = vi
      .fn()
      .mockResolvedValueOnce(rewriteWith({ solutionCpp: 'print(int(input())+4)' })) // right on 4, wrong on 0
      .mockResolvedValueOnce(rewriteWith());
    const out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite, brute: bruteOk });

    expect(out.failed).toEqual([]);
    expect(rewrite.mock.calls[1][1].feedback).toMatch(/original example 2: expected 0, got 4/);
    const [p] = out.problems;
    expect(p.checks).toMatchObject({
      compiles: true,
      originalExamples: { passed: 2, total: 2 },
      bruteAgreement: { inputs: 32 },
      singleAnswer: true,
      samples: 2,
      tests: 12,
      timeLimitMs: 2000,
      dryRunInputs: 6,
      attempts: 2,
    });
    expect(p.checks.bruteAgreement.inputs).toBeGreaterThanOrEqual(BRUTE_MIN_INPUTS);

    const saved = await Problem.findOne({ slug: p.slug }).select('+aiChecks +dryRunPool +hiddenTests');
    expect(saved.aiChecks.originalExamples).toEqual({ passed: 2, total: 2 });
    // 6 small Dry Run inputs: small, never a sample, outputs from the verified solution
    expect(saved.dryRunPool).toHaveLength(6);
    for (const t of saved.dryRunPool) {
      expect(t.input.length).toBeLessThanOrEqual(80);
      expect(t.output.length).toBeLessThanOrEqual(40);
      expect(['3', '10']).not.toContain(t.input.trim());
      expect(Number(t.output)).toBe(Number(t.input) * 2);
    }
    // Dry Run uses them (first), next to small hidden tests
    expect(smallHiddenTests(saved).slice(0, 6).map(({ input, output }) => ({ input, output }))).toEqual(saved.dryRunPool.map(({ input, output }) => ({ input, output })));

    // the host sees the checks in the editor; solvers never see them or the Dry Run inputs
    const edit = await api().get(`/api/challenges/${p.slug}`).set(host.auth);
    expect(edit.body.challenge.aiChecks.bruteAgreement).toEqual({ inputs: 32 });
    const pub = await api().get(`/api/problems/${p.slug}`).set(host.auth);
    expect(JSON.stringify(pub.body)).not.toMatch(/aiChecks|dryRunPool|bruteAgreement/);
  });

  it('drops the Dry Run inputs when the host replaces the reference solution', async () => {
    const out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite: async () => rewriteWith(), brute: bruteOk });
    const slug = out.problems[0].slug;
    const { body } = await api().get(`/api/challenges/${slug}`).set(host.auth);
    const c = body.challenge;
    const keep = {
      title: c.title, difficulty: c.difficulty, tags: c.tags, description: c.description, inputFormat: c.inputFormat, outputFormat: c.outputFormat,
      constraints: c.constraints, samples: c.samples.map(({ input, output, explanation }) => ({ input, output, explanation })),
      hiddenTests: c.hiddenTests.map(({ input, output }) => ({ input, output })), timeLimitMs: c.timeLimitMs, memoryLimitMb: c.memoryLimitMb,
      visibility: c.visibility, referenceSolution: c.referenceSolution,
    };
    const same = await api().put(`/api/challenges/${slug}`).set(host.auth).send(keep);
    expect(same.status).toBe(200);
    expect((await Problem.findOne({ slug }).select('+dryRunPool')).dryRunPool).toHaveLength(6);
    const changed = await api().put(`/api/challenges/${slug}`).set(host.auth).send({ ...keep, referenceSolution: { language: 'python', code: 'print(2*int(input()))' } });
    expect(changed.status).toBe(200);
    expect((await Problem.findOne({ slug }).select('+dryRunPool')).dryRunPool ?? []).toHaveLength(0);
  });

  it('rejects problems with several correct answers: flagged by the AI, or spotted in the original wording', async () => {
    const flagged = vi.fn(async () => rewriteWith({ multipleAnswers: true }));
    let out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite: flagged, brute: bruteOk });
    expect(out.failed[0].reason).toBe('the problem accepts several correct answers, but our judge compares exact output');
    expect(flagged).toHaveBeenCalledTimes(1); // a retry can't fix that

    const rewrite = vi.fn(async () => rewriteWith());
    out = await remixOne(host.user.id, { fetchDraft: draftWith({ description: 'Return all pairs. You may return the answer in any order.' }), rewrite, brute: bruteOk });
    expect(out.failed[0].reason).toMatch(/the original accepts several correct answers \("in any order"\)/);
    expect(rewrite).not.toHaveBeenCalled(); // checked before spending an AI call
  });

  it('needs the original examples with answers, and enough different small inputs', async () => {
    const rewrite = vi.fn(async () => rewriteWith());
    let out = await remixOne(host.user.id, { fetchDraft: draftWith({ samples: [] }), rewrite, brute: bruteOk });
    expect(out.failed[0].reason).toMatch(/no examples with answers to check against/);
    expect(rewrite).not.toHaveBeenCalled();

    const few = vi.fn(async () => rewriteWith({ smallGeneratorCpp: 'i=int(input())\nprint(i%5)' }));
    out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite: few, brute: bruteOk });
    expect(out.failed[0].reason).toBe(`failed a check twice: the small-input generator made only 5 different inputs (need ${BRUTE_MIN_INPUTS})`);

    const wrongCount = vi.fn(async () => rewriteWith({ exampleInputs: ['4\n'] }));
    out = await remixOne(host.user.id, { fetchDraft: draftWith(), rewrite: wrongCount, brute: bruteOk });
    expect(out.failed[0].reason).toMatch(/converted 1 of the original's 2 examples/);
  });

  it('uses the examples the host pastes for Codeforces', async () => {
    const q = { site: 'codeforces', ref: { contestId: 2000, index: 'A' }, title: '2000A. Primary Task', difficulty: 'easy' };
    const statement = 'Given n integers, print their sum. The first line has n, the second the numbers.';
    const d = await fetchQuestionDraft({ ...q, statement, examples: [{ input: '2\n1 2\n', output: '3\n' }, { input: ' ', output: '1' }] });
    expect(d.samples).toEqual([{ input: '2\n1 2\n', output: '3\n' }]); // empty ones are dropped
  });
});

describe('remix checks: the brute-force call never sees the solution', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
  });

  it('sends only the new statement and formats', async () => {
    process.env.ADAPTION_API_KEY = 'test-key';
    process.env.REMIX_PROVIDER = 'adaption';
    let sent;
    const fetchImpl = async (url, init) => {
      sent = JSON.parse(init.body);
      return { ok: true, status: 200, headers: new Map(), json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '{"bruteCpp":"int main(){}"}' } }] }) };
    };
    const r = rewriteWith({ solutionCpp: 'SECRET_SOLUTION_CODE', generatorCpp: 'SECRET_GENERATOR' });
    expect(await writeBruteForce(r, { fetchImpl })).toEqual({ bruteCpp: 'int main(){}' });
    const text = JSON.stringify(sent.messages);
    expect(text).toContain('Each lantern has a twin');
    expect(text).not.toMatch(/SECRET_SOLUTION_CODE|SECRET_GENERATOR/);
    expect(sent.response_format.json_schema.name).toBe('brute_force');
  });
});
