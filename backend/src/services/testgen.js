/**
 * Build hidden tests from a generator program + an accepted solution, through the real judge.
 * Shared by POST /challenges/generate (editor's "⚙ Generate tests") and the LeetCode contest remix.
 */
import { runBatch, JudgeError, JudgeBusyError } from '../judge/index.js';
import { outputsMatch } from '../judge/compare.js';
import { badRequest, HttpError } from '../utils/HttpError.js';

export const MAX_TEST_BYTES = 256 * 1024;
// all tests of one challenge together (inputs + outputs): keeps a challenge well inside MongoDB's 16 MB document limit
export const MAX_TOTAL_TEST_BYTES = 8 * 1024 * 1024;
export const totalTestBytes = (tests) => tests.reduce((n, t) => n + (t.input?.length ?? 0) + (t.output?.length ?? 0), 0);
const GENERATOR_TIME_MS = 3000;
const STATUS_TEXT = { TLE: 'took too long', RE: 'crashed', MLE: 'ran out of memory', OLE: 'printed too much' };
export const why = (r) => STATUS_TEXT[r.status] ?? r.status;

export async function batch(args) {
  try {
    return await runBatch(args);
  } catch (e) {
    if (e instanceof JudgeBusyError) throw new HttpError(503, e.message);
    if (e instanceof JudgeError) throw badRequest(e.message);
    throw e;
  }
}

/** The accepted solution must reproduce every sample that has an expected output. Throws 400 otherwise. */
export async function checkSamples(solution, samples, limits) {
  const usable = samples.filter((s) => s.output.trim());
  if (!usable.length) return null;
  const chk = await batch({ ...solution, inputs: usable.map((s) => s.input), ...limits });
  if (chk.compileError) return { stage: 'solution', compileError: chk.compileError };
  const bad = chk.results.findIndex((r, i) => r.status !== 'OK' || !outputsMatch(r.stdout, usable[i].output));
  if (bad >= 0) {
    const r = chk.results[bad];
    throw badRequest(
      r.status === 'OK'
        ? `Your solution gives a wrong answer on sample ${bad + 1}, so its outputs can't be trusted. Fix it first.`
        : `Your solution ${why(r)} on sample ${bad + 1}. Fix it first.`,
    );
  }
  return null;
}

/**
 * Build `count` hidden tests whose expected outputs can be trusted:
 *  1. the generator prints an input for i = 1, 2, 3, … (duplicates and bad inputs are dropped);
 *  2. the accepted solution runs on every input TWICE: a test is kept only if both runs finish OK and
 *     print the same answer. A different answer means undefined behaviour (reading past an array,
 *     an uninitialised variable…), usually because the input breaks the problem's limits;
 *  3. if some inputs were dropped (too slow, duplicates…), more are generated (i = count+1, …) until
 *     there are `count` tests, trying at most 3 × count inputs in all.
 * Strict rule: a correct solution never crashes or changes its answer on a valid input. If that happens
 * even once, the generator is making inputs outside the problem's limits (or the solution has a bug), so
 * NO outputs from that solution can be trusted: no tests are returned (untrusted: true) and the editor
 * explains how to fix it.
 * Returns { tests: {n,input,output,timeMs}[], skipped: {n,reason}[], duplicates, maxTimeMs, requested,
 * crashed, unstable, untrusted } or { compileError, stage, tests: [] }.
 */
export const MAX_GENERATOR_TRIES = 3;

export async function generateFromProgram({ solution, generator, validator = null, count, timeLimitMs, memoryLimitMb }) {
  const maxI = count * MAX_GENERATOR_TRIES;
  const skipped = [];
  const seen = new Set();
  const tests = [];
  let duplicates = 0;
  let crashed = 0;
  let unstable = 0;
  let rejected = 0; // inputs the validator says break the problem's limits
  let totalBytes = 0;
  let nextI = 1;

  while (tests.length < count && nextI <= maxI) {
    // first round: exactly `count` inputs; later rounds: twice what is still missing, to finish in few rounds
    const need = count - tests.length;
    const size = Math.min(maxI - nextI + 1, nextI === 1 ? count : Math.max(5, need * 2));
    const numbers = Array.from({ length: size }, (_, k) => nextI + k);
    nextI += size;

    const gen = await batch({
      ...generator,
      inputs: numbers.map((n) => `${n}\n`),
      timeLimitMs: GENERATOR_TIME_MS,
      memoryLimitMb: 512,
    });
    if (gen.compileError) return { stage: 'generator', compileError: gen.compileError, tests: [] };
    const inputs = [];
    gen.results.forEach((r, k) => {
      const n = numbers[k];
      if (r.truncated || r.stdout.length > MAX_TEST_BYTES) return skipped.push({ n, reason: 'generated input is over 256 KB' });
      if (r.status !== 'OK') return skipped.push({ n, reason: `generator ${why(r)}${r.stderr ? `: ${r.stderr.trim().split('\n').pop()}` : ''}` });
      if (!r.stdout.trim()) return skipped.push({ n, reason: 'generator printed nothing' });
      if (seen.has(r.stdout)) return duplicates++;
      seen.add(r.stdout);
      inputs.push({ n, input: r.stdout });
    });
    if (!inputs.length) continue;

    // optional limits check: a validator program exits 0 only for an input that follows the format and every constraint
    if (validator) {
      const v = await batch({ ...validator, inputs: inputs.map((t) => t.input), timeLimitMs: GENERATOR_TIME_MS, memoryLimitMb: 512 });
      if (v.compileError) return { stage: 'validator', compileError: v.compileError, tests: [] };
      const ok = [];
      inputs.forEach((t, k) => {
        const r = v.results[k];
        if (r.status === 'OK') return ok.push(t);
        rejected++;
        const reason = r.stderr?.trim().split('\n').pop() || r.stdout?.trim().split('\n').pop() || '';
        skipped.push({ n: t.n, reason: `input breaks the problem's limits${reason ? `: ${reason.slice(0, 120)}` : ''}` });
      });
      inputs.splice(0, inputs.length, ...ok);
      if (!inputs.length) continue;
    }

    const run = () => batch({ ...solution, inputs: inputs.map((t) => t.input), timeLimitMs, memoryLimitMb });
    const first = await run();
    if (first.compileError) return { stage: 'solution', compileError: first.compileError, tests: [] };
    const second = await run();
    if (second.compileError) return { stage: 'solution', compileError: second.compileError, tests: [] };

    inputs.forEach(({ n, input }, k) => {
      const a = first.results[k];
      const b = second.results[k];
      const bad = [a, b].find((r) => r.status !== 'OK' || r.truncated || r.stdout.length > MAX_TEST_BYTES);
      if (bad) {
        if (bad.truncated || bad.stdout.length > MAX_TEST_BYTES) return skipped.push({ n, reason: 'output is over 256 KB' });
        if (bad.status === 'RE') crashed++;
        return skipped.push({ n, reason: `your solution ${why(bad)} (${bad.timeMs} ms)` });
      }
      if (a.stdout !== b.stdout) {
        unstable++;
        return skipped.push({ n, reason: 'your solution gave different answers when run twice, so its output can’t be trusted' });
      }
      if (tests.length >= count) return;
      const size = input.length + a.stdout.length;
      if (totalBytes + size > MAX_TOTAL_TEST_BYTES) {
        return skipped.push({ n, reason: `left out to keep all tests under ${MAX_TOTAL_TEST_BYTES / 1024 / 1024} MB in total (this one is ${Math.ceil(size / 1024)} KB)` });
      }
      totalBytes += size;
      tests.push({ n, input, output: a.stdout, timeMs: Math.max(a.timeMs, b.timeMs) });
    });
    if (crashed || unstable) break; // no point generating more: nothing from this solution can be trusted
  }
  const untrusted = crashed + unstable > 0;
  if (untrusted) tests.length = 0;

  skipped.sort((x, y) => x.n - y.n);
  return {
    tests,
    skipped,
    duplicates,
    requested: count,
    crashed,
    unstable,
    rejected,
    untrusted,
    totalBytes,
    maxTimeMs: Math.max(0, ...tests.map((t) => t.timeMs)),
  };
}
