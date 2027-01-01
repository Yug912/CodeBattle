import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Battle submissions talk to the realtime service, so we fake it
vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const realtime = await import('../src/services/realtime.js');
const { judge } = await import('../src/judge/index.js');
const { localToolchainAvailable } = await import('../src/judge/languages.js');

beforeAll(setupDB);
afterAll(teardownDB);

const tests = [
  { input: '2 3\n', output: '5\n', isSample: true },
  { input: '-4 10\n', output: '6\n', isSample: false },
];
const PROGRAMS = {
  python: { AC: 'a,b=map(int,input().split())\nprint(a+b)', WA: 'print(0)', TLE: 'while True: pass', RE: 'raise SystemExit(3)' },
  javascript: {
    AC: "const [a,b]=require('fs').readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(a+b)",
    WA: 'console.log(1)',
    TLE: 'for(;;){}',
    RE: 'process.exit(2)',
  },
  cpp: {
    AC: '#include <iostream>\nint main(){long long a,b;std::cin>>a>>b;std::cout<<a+b;}',
    WA: 'int main(){}',
    TLE: 'int main(){volatile int x=0;for(;;)x++;}',
    RE: '#include <cstdlib>\nint main(){std::abort();}',
    CE: 'int main(){ nope }',
  },
};

describe.each(Object.keys(PROGRAMS))('judge: %s', async (lang) => {
  const available = await localToolchainAvailable(lang);
  for (const [verdict, code] of Object.entries(PROGRAMS[lang])) {
    it.skipIf(!available)(`→ ${verdict}`, async () => {
      // Tight limit only where we WANT a timeout. Elsewhere be generous: on macOS a freshly compiled binary is
      // security-scanned on first launch, which can take longer than a tight limit on a busy machine.
      const res = await judge({ language: lang, code, tests, timeLimitMs: verdict === 'TLE' ? 800 : 5000 });
      expect(res.verdict).toBe(verdict);
      expect(res.total).toBe(2);
    });
  }
});

describe('C++ standards', async () => {
  const available = await localToolchainAvailable('cpp');
  // the compiler reports its standard in __cplusplus (C++23 is above 202002); std::ranges::sort needs C++20
  const cpp23 = '#include <iostream>\nstatic_assert(__cplusplus > 202002L);\nint main(){long long a,b; std::cin>>a>>b; std::cout<<a+b;}';
  const cpp20 = '#include <algorithm>\n#include <iostream>\n#include <vector>\nint main(){long long a,b; std::cin>>a>>b; std::vector<long long> v{b,a}; std::ranges::sort(v); std::cout<<v[0]+v[1];}';
  it.skipIf(!available)('C++20 and C++23 compile with their standard; C++17 rejects C++23 code', async () => {
    expect((await judge({ language: 'cpp20', code: cpp20, tests, timeLimitMs: 5000 })).verdict).toBe('AC');
    expect((await judge({ language: 'cpp23', code: cpp23, tests, timeLimitMs: 5000 })).verdict).toBe('AC');
    expect((await judge({ language: 'cpp', code: cpp23, tests, timeLimitMs: 5000 })).verdict).toBe('CE');
  });
});

describe('judge details', () => {
  it('reveals sample data on failure but hides hidden-test data', async () => {
    const sampleFail = await judge({ language: 'python', code: 'print(0)', tests });
    expect(sampleFail.firstFailed).toMatchObject({ index: 0, isSample: true, expected: '5\n', actual: '0\n' });
    const hiddenFail = await judge({ language: 'python', code: 'print(5)', tests });
    expect(hiddenFail.passed).toBe(1);
    expect(hiddenFail.firstFailed).toEqual({ index: 1, isSample: false });
  });
});

describe('large outputs', () => {
  it('judges outputs bigger than 64 KB correctly (regression: used to be truncated → WA)', async () => {
    const n = 30000;
    const expected = `${Array.from({ length: n }, (_, i) => i % 1000).join(' ')}\n`; // ~110 KB
    expect(expected.length).toBeGreaterThan(64 * 1024);
    const res = await judge({
      language: 'python',
      code: 'print(*[i % 1000 for i in range(30000)])',
      tests: [{ input: '', output: expected, isSample: false }],
    });
    expect(res.verdict).toBe('AC');
  });

  it('kills programs that print more than 1 MB', async () => {
    const res = await judge({ language: 'python', code: "import sys\nsys.stdout.write('x' * 3_000_000)", tests: [{ input: '', output: 'x' }] });
    expect(res.verdict).toBe('RE');
  });
});

describe('judge HTTP', () => {
  it('/judge/run runs custom stdin', async () => {
    const u = await makeUser();
    const res = await api().post('/api/judge/run').set(u.auth).send({ language: 'python', code: 'print(input()[::-1])', input: 'abc' });
    expect(res.body).toMatchObject({ status: 'OK', stdout: 'cba\n' });
  });

  it('/judge/run needs auth and a known language', async () => {
    expect((await api().post('/api/judge/run').send({ language: 'python', code: 'x' })).status).toBe(401);
    const u = await makeUser();
    expect((await api().post('/api/judge/run').set(u.auth).send({ language: 'cobol', code: 'x' })).status).toBe(400);
  });

  it('/submissions judges against hidden tests and stores history', async () => {
    const u = await makeUser();
    const res = await api()
      .post('/api/submissions')
      .set(u.auth)
      .send({ problemSlug: 'sum-of-two', language: 'python', code: 'a,b=map(int,input().split())\nprint(a+b)' });
    expect(res.status).toBe(201);
    expect(res.body.submission).toMatchObject({ verdict: 'AC', passed: res.body.submission.total });
    expect(res.body.submission.total).toBeGreaterThan(10);
    const mine = await api().get('/api/submissions/mine').set(u.auth);
    expect(mine.body.submissions).toHaveLength(1);
  });

  it('battle submissions are checked against the room and pushed to realtime', async () => {
    const u = await makeUser();
    const other = await makeUser();
    const room = (status, players = [u.user.id, other.user.id], problemSlug = 'sum-of-two') => ({
      id: 'ROOM01',
      status,
      problemSlug,
      players: players.map((userId) => ({ userId })),
    });
    const send = () =>
      api().post('/api/submissions').set(u.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: 'print(5)', roomId: 'ROOM01' });

    realtime.getRoom.mockResolvedValueOnce(null);
    expect((await send()).status).toBe(404);
    realtime.getRoom.mockResolvedValueOnce(room('in_progress', [other.user.id]));
    expect((await send()).status).toBe(403);
    realtime.getRoom.mockResolvedValueOnce(room('finished'));
    expect((await send()).status).toBe(400);
    realtime.getRoom.mockResolvedValueOnce(room('in_progress', undefined, 'max-subarray'));
    expect((await send()).status).toBe(400);
    realtime.getRoom.mockRejectedValueOnce(new Error('down'));
    expect((await send()).status).toBe(503);

    realtime.getRoom.mockResolvedValueOnce(room('in_progress'));
    const ok = await send();
    expect(ok.status).toBe(201);
    expect(realtime.notifySubmission).toHaveBeenCalledWith(
      expect.objectContaining({ roomId: 'ROOM01', userId: u.user.id, verdict: 'WA', passed: 1 }),
    );
  });
});
