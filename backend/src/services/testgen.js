/**
 * Build hidden tests from a generator program + an accepted solution, through the real judge.
 * Shared by POST /challenges/generate (editor's "⚙ Generate tests") and the LeetCode contest remix.
 */
import { runBatch, JudgeError, JudgeBusyError } from '../judge/index.js';
import { outputsMatch } from '../judge/compare.js';
import { badRequest, HttpError } from '../utils/HttpError.js';

export const MAX_TEST_BYTES = 256 * 1024;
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
 * Run the generator with i = 1..count on stdin, drop duplicates, then run the solution on each input.
 * Returns { tests: {n,input,output,timeMs}[], skipped: {n,reason}[], duplicates, maxTimeMs } or { compileError, stage, tests: [] }.
 */
export async function generateFromProgram({ solution, generator, count, timeLimitMs, memoryLimitMb }) {
  const gen = await batch({
    ...generator,
    inputs: Array.from({ length: count }, (_, i) => `${i + 1}\n`),
    timeLimitMs: GENERATOR_TIME_MS,
    memoryLimitMb: 512,
  });
  if (gen.compileError) return { stage: 'generator', compileError: gen.compileError, tests: [] };
  const skipped = [];
  const seen = new Set();
  const inputs = [];
  let duplicates = 0;
  gen.results.forEach((r, i) => {
    const n = i + 1;
    if (r.truncated || r.stdout.length > MAX_TEST_BYTES) return skipped.push({ n, reason: 'generated input is over 256 KB' });
    if (r.status !== 'OK') return skipped.push({ n, reason: `generator ${why(r)}${r.stderr ? `: ${r.stderr.trim().split('\n').pop()}` : ''}` });
    if (!r.stdout.trim()) return skipped.push({ n, reason: 'generator printed nothing' });
    if (seen.has(r.stdout)) return duplicates++;
    seen.add(r.stdout);
    inputs.push({ n, input: r.stdout });
  });
  if (!inputs.length) return { tests: [], skipped, duplicates, maxTimeMs: 0 };

  const out = await batch({ ...solution, inputs: inputs.map((t) => t.input), timeLimitMs, memoryLimitMb });
  if (out.compileError) return { stage: 'solution', compileError: out.compileError, tests: [] };
  const tests = [];
  out.results.forEach((r, k) => {
    const { n, input } = inputs[k];
    if (r.truncated || r.stdout.length > MAX_TEST_BYTES) return skipped.push({ n, reason: 'output is over 256 KB' });
    if (r.status !== 'OK') return skipped.push({ n, reason: `your solution ${why(r)} (${r.timeMs} ms)` });
    tests.push({ n, input, output: r.stdout, timeMs: r.timeMs });
  });
  skipped.sort((a, b) => a.n - b.n);
  return { tests, skipped, duplicates, maxTimeMs: Math.max(0, ...tests.map((t) => t.timeMs)) };
}
