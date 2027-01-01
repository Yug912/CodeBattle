import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { generateTestsWithAi, AiTestsError } = await import('../src/services/aiTests.js');

beforeAll(setupDB);
afterAll(teardownDB);

// Fake AI replies (no key needed): the generator prints i; the validator rejects multiples of 4 ("limits")
const GEN = '#include <iostream>\nint main(){long long i; std::cin>>i; std::cout<<i<<"\\n";}';
const VALIDATOR = '#include <iostream>\nint main(){long long x; if(!(std::cin>>x)) return 1; if(x%4==0){ std::cerr<<"x = "<<x<<" is a multiple of 4"; return 1;} return 0;}';
const REJECT_ALL = '#include <iostream>\nint main(){ std::cerr<<"too big"; return 1; }';
const statement = { title: 'Double', description: 'Print twice x.', inputFormat: 'One integer x.', outputFormat: 'One integer.', constraints: '1 <= x <= 100, x is not a multiple of 4' };
const solution = { language: 'python', code: 'print(int(input())*2)' };
const samples = [{ input: '3\n', output: '6\n' }];
const base = { statement, samples, solution, count: 5, timeLimitMs: 2000, memoryLimitMb: 256 };

describe('Generate tests with AI', () => {
  it('drops inputs outside the limits, checks the rest twice, and makes up the count', async () => {
    const askAi = vi.fn(async () => ({ generatorCpp: GEN, validatorCpp: VALIDATOR }));
    const res = await generateTestsWithAi(base, { askAi });
    expect(askAi).toHaveBeenCalledTimes(1);
    // the AI sees the statement and the accepted code (as data)
    expect(askAi.mock.calls[0][0].user).toContain('1 <= x <= 100');
    expect(askAi.mock.calls[0][0].user).toContain('print(int(input())*2)');
    expect(res.tests.map((t) => [t.input, t.output])).toEqual([['1\n', '2\n'], ['2\n', '4\n'], ['3\n', '6\n'], ['5\n', '10\n'], ['6\n', '12\n']]);
    // 4 is rejected; making up the count generates 6–10, where 8 is rejected too
    expect(res).toMatchObject({ rejected: 2, untrusted: false, attempts: 1, generator: { language: 'cpp', code: GEN } });
    expect(res.skipped).toEqual([
      { n: 4, reason: "input breaks the problem's limits: x = 4 is a multiple of 4" },
      { n: 8, reason: "input breaks the problem's limits: x = 8 is a multiple of 4" },
    ]);
  });

  it('a validator that rejects a sample is sent back to the AI once with the reason', async () => {
    const askAi = vi
      .fn()
      .mockResolvedValueOnce({ generatorCpp: GEN, validatorCpp: REJECT_ALL })
      .mockResolvedValueOnce({ generatorCpp: GEN, validatorCpp: VALIDATOR });
    const res = await generateTestsWithAi(base, { askAi });
    expect(askAi).toHaveBeenCalledTimes(2);
    expect(askAi.mock.calls[1][0].user).toMatch(/rejected sample 1 \(too big\)/);
    expect(res.tests).toHaveLength(5);
    expect(res.attempts).toBe(2);
  });

  it('a solution that crashes on valid inputs gets no tests (no retry: the AI can’t fix it)', async () => {
    const askAi = vi.fn(async () => ({ generatorCpp: GEN, validatorCpp: VALIDATOR }));
    const res = await generateTestsWithAi({ ...base, solution: { language: 'python', code: 'x=int(input())\nassert x!=5\nprint(x*2)' } }, { askAi });
    expect(askAi).toHaveBeenCalledTimes(1);
    expect(res).toMatchObject({ tests: [], untrusted: true, crashed: 1 });
  });

  it('an AI error becomes a clear message', async () => {
    const askAi = vi.fn(async () => { throw new Error('rate limited'); });
    await expect(generateTestsWithAi(base, { askAi })).rejects.toThrow(AiTestsError);
  });

  it('the endpoint needs a statement, and the accepted code must pass the samples', async () => {
    const author = await makeUser('ait');
    const noStatement = await api()
      .post('/api/challenges/auto-tests')
      .set(author.auth)
      .send({ solution, statement: {}, samples, count: 5 });
    expect(noStatement.status).toBe(400);
    expect(noStatement.body.error.message).toMatch(/statement first/);

    const wrong = await api()
      .post('/api/challenges/auto-tests')
      .set(author.auth)
      .send({ solution: { language: 'python', code: 'print(0)' }, statement, samples, count: 5 });
    expect(wrong.status).toBe(400);
    expect(wrong.body.error.message).toMatch(/wrong answer on sample 1/);
  });
});
