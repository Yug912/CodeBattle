/**
 * Judge smoke test. No DB needed. Checks every verdict for every language.
 *   npm run judge:smoke                 (uses JUDGE_MODE from .env)
 *   JUDGE_MODE=docker npm run judge:smoke
 */
process.env.JWT_SECRET ??= 'smoke';
const { judge, runCode } = await import('../src/judge/index.js');
const { env } = await import('../src/config/env.js');
const { localToolchainAvailable } = await import('../src/judge/languages.js');

const tests = [
  { input: '2 3\n', output: '5\n', isSample: true },
  { input: '-4 10\n', output: '6\n', isSample: false },
];

const programs = {
  python: {
    AC: 'a,b=map(int,input().split())\nprint(a+b)',
    WA: 'a,b=map(int,input().split())\nprint(a-b)',
    TLE: 'while True: pass',
    RE: 'raise Exception("boom")',
    CE: null,
  },
  javascript: {
    AC: "const [a,b]=require('fs').readFileSync(0,'utf8').trim().split(/\\s+/).map(Number);console.log(a+b)",
    WA: 'console.log(42)',
    TLE: 'for(;;){}',
    RE: 'throw new Error("boom")',
    CE: null,
  },
  cpp: {
    AC: '#include <iostream>\nint main(){long long a,b;std::cin>>a>>b;std::cout<<a+b<<"\\n";}',
    WA: '#include <iostream>\nint main(){std::cout<<0;}',
    TLE: 'int main(){volatile int x=0;for(;;)x++;}',
    RE: '#include <cstdlib>\nint main(){std::abort();}',
    CE: 'int main(){ this is not c++ }',
  },
  java: {
    AC: 'import java.util.*;\npublic class Main{public static void main(String[] a){Scanner s=new Scanner(System.in);long x=s.nextLong(),y=s.nextLong();System.out.println(x+y);}}',
    WA: 'public class Main{public static void main(String[] a){System.out.println(0);}}',
    TLE: 'public class Main{public static void main(String[] a){while(true){}}}',
    RE: 'public class Main{public static void main(String[] a){throw new RuntimeException("boom");}}',
    CE: 'public class Main{ nope }',
  },
};

let failures = 0;
console.log(`judge mode: ${env.judgeMode}\n`);
for (const [lang, cases] of Object.entries(programs)) {
  if (env.judgeMode === 'local' && !(await localToolchainAvailable(lang))) {
    console.log(`- ${lang.padEnd(10)} skipped (toolchain not installed locally)`);
    continue;
  }
  for (const [expected, code] of Object.entries(cases)) {
    if (!code) continue;
    const t0 = Date.now();
    const res = await judge({ language: lang, code, tests, timeLimitMs: 1000 });
    const ok = res.verdict === expected;
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${lang.padEnd(10)} expect ${expected.padEnd(3)} got ${res.verdict.padEnd(3)} ${res.passed}/${res.total}  ${Date.now() - t0}ms`);
  }
}
const run = await runCode({ language: 'python', code: 'print(input()[::-1])', input: 'battle' });
const runOk = run.status === 'OK' && run.stdout.trim() === 'elttab';
if (!runOk) failures++;
console.log(`${runOk ? '✓' : '✗'} runCode stdout=${JSON.stringify(run.stdout)}`);

console.log(failures ? `\n${failures} FAILED` : '\nall passed');
process.exit(failures ? 1 : 0);
