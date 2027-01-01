/**
 * Judge public API:
 *   runCode({ language, code, input })                 → RunResult (custom stdin, for the "Run" button)
 *   judge({ language, code, tests, timeLimitMs, memoryLimitMb }) → JudgeResult (for submissions)
 *
 * tests: [{ input, output, isSample }]. Judging stops at the first failing test.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { LANGUAGES } from './languages.js';
import { localRunner } from './runners/local.js';
import { dockerRunner } from './runners/docker.js';
import { outputsMatch } from './compare.js';
import { JobQueue, JudgeBusyError } from './queue.js';

export { JudgeBusyError };

const MAX_CODE_BYTES = 64 * 1024;
const DEFAULT_RUN_TIME_MS = 3000;
const SNIPPET = 1000; // chars of input/expected/actual we return

const queue = new JobQueue({ concurrency: env.judgeMaxConcurrency, maxPending: env.judgeMaxQueue });

export const judgeStats = () => ({ queue: queue.stats() });

export function getRunner(mode = env.judgeMode) {
  return mode === 'docker' ? dockerRunner : localRunner;
}

export class JudgeError extends Error {}

function getLang(language) {
  const lang = LANGUAGES[language];
  if (!lang) throw new JudgeError(`Unsupported language: ${language}`);
  return lang;
}

/** Write the source into a fresh temp dir and compile if needed. Caller must call cleanup(). */
async function prepare(runner, lang, code) {
  if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) throw new JudgeError('Code exceeds 64 KB');
  await fs.mkdir(env.judgeWorkDir, { recursive: true });
  const dir = await fs.mkdtemp(path.join(env.judgeWorkDir, 'job-'));
  await fs.chmod(dir, 0o777); // container runs as nobody and must write the compiled binary
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  await fs.writeFile(path.join(dir, lang.file), code, { mode: 0o644 });

  if (lang.compile) {
    const res = await runner.compile(lang, dir);
    if (res.infraError) {
      await cleanup();
      throw new JudgeError(`Judge infrastructure error: ${res.infraError}`);
    }
    if (res.exitCode !== 0 || res.timedOut) {
      await cleanup();
      return { compileError: (res.timedOut ? 'Compilation timed out\n' : '') + (res.stderr || res.stdout).slice(0, 4000) };
    }
  }
  return { dir, cleanup };
}

function classify(res) {
  if (res.infraError) throw new JudgeError(`Judge infrastructure error: ${res.infraError}`);
  if (res.timedOut) return 'TLE';
  if (res.oom) return 'MLE';
  if (res.outputExceeded) return 'RE';
  if (res.exitCode !== 0) return 'RE';
  return 'OK';
}

export function runCode({ language, code, input = '', timeLimitMs = DEFAULT_RUN_TIME_MS, memoryLimitMb = 256 }) {
  const lang = getLang(language);
  const runner = getRunner();
  return queue.run(async () => {
    const prep = await prepare(runner, lang, code);
    if (prep.compileError) {
      return { status: 'CE', stdout: '', stderr: prep.compileError, timeMs: 0, exitCode: null };
    }
    try {
      const res = await runner.run(lang, prep.dir, input, {
        timeoutMs: Math.round(timeLimitMs * lang.timeFactor),
        memoryMb: memoryLimitMb + (lang.extraMemoryMb ?? 0),
      });
      const status = classify(res);
      return {
        status,
        stdout: res.stdout.length > 64 * 1024 ? `${res.stdout.slice(0, 64 * 1024)}\n…[output truncated for display]` : res.stdout,
        stderr: res.outputExceeded ? `${res.stderr}\n[output limit exceeded]` : res.stderr,
        timeMs: res.timeMs,
        exitCode: res.exitCode,
      };
    } finally {
      await prep.cleanup();
    }
  });
}

/**
 * stopOnFail (default true): stop at the first failing test (battles and practice, which is faster).
 * stopOnFail false: run every test so `passed` counts all passing tests (contest partial scoring, Day 6).
 * The verdict is always the first failure's verdict, or AC.
 */
export function judge({ language, code, tests, timeLimitMs = 2000, memoryLimitMb = 256, stopOnFail = true, background = false }) {
  const lang = getLang(language);
  const runner = getRunner();
  const total = tests.length;
  return queue.run(async () => {
    const prep = await prepare(runner, lang, code);
    if (prep.compileError) {
      return { verdict: 'CE', passed: 0, total, timeMs: 0, compileError: prep.compileError };
    }
    let maxTime = 0;
    let passed = 0;
    let firstFail = null;
    try {
      for (let i = 0; i < tests.length; i++) {
        const t = tests[i];
        const res = await runner.run(lang, prep.dir, t.input, {
          timeoutMs: Math.round(timeLimitMs * lang.timeFactor),
          memoryMb: memoryLimitMb + (lang.extraMemoryMb ?? 0),
        });
        maxTime = Math.max(maxTime, res.timeMs);
        const status = classify(res);
        const verdict = status === 'OK' ? (outputsMatch(res.stdout, t.output) ? 'AC' : 'WA') : status;
        if (verdict === 'AC') {
          passed++;
          continue;
        }
        firstFail ??= {
          verdict,
          firstFailed: {
            index: i,
            isSample: !!t.isSample,
            // Only reveal the data for sample tests. Hidden tests stay hidden.
            ...(t.isSample && {
              input: t.input.slice(0, SNIPPET),
              expected: t.output.slice(0, SNIPPET),
              actual: res.stdout.slice(0, SNIPPET),
            }),
            ...(verdict === 'RE' && { stderr: res.stderr.slice(0, SNIPPET) }),
          },
        };
        if (stopOnFail) break;
      }
      if (firstFail) return { ...firstFail, passed, total, timeMs: maxTime };
      return { verdict: 'AC', passed: total, total, timeMs: maxTime };
    } finally {
      await prep.cleanup();
    }
  }, { background });
}

/**
 * Compile once, run many inputs (Day 6): challenge authors validate a reference solution and generate
 * expected outputs. Returns full stdout (capped at 64 KB per test by exec.js).
 */
export function runBatch({ language, code, inputs, timeLimitMs = 2000, memoryLimitMb = 256 }) {
  const lang = getLang(language);
  const runner = getRunner();
  return queue.run(async () => {
    const prep = await prepare(runner, lang, code);
    if (prep.compileError) return { compileError: prep.compileError, results: [] };
    try {
      const results = [];
      for (const input of inputs) {
        const res = await runner.run(lang, prep.dir, input, {
          timeoutMs: Math.round(timeLimitMs * lang.timeFactor),
          memoryMb: memoryLimitMb + (lang.extraMemoryMb ?? 0),
        });
        results.push({
          status: classify(res),
          stdout: res.stdout,
          stderr: res.stderr.slice(0, SNIPPET),
          timeMs: res.timeMs,
          truncated: res.outputExceeded,
        });
      }
      return { results };
    } finally {
      await prep.cleanup();
    }
  });
}
