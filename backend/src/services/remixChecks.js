/**
 * Checks an AI-made (remixed) problem must pass before it is offered to the host. The AI only writes text and code;
 * every verdict here comes from our own code and the judge:
 *
 *  1. Original examples: the AI converts the original problem's example inputs to the new format, and the AI's solution
 *     must print the ORIGINAL expected answers (taken from the source site, never from the AI).
 *  2. Brute force: a separate AI call that never sees the solution writes a simple brute-force program. Both must agree
 *     on at least BRUTE_MIN_INPUTS small generated inputs.
 *  3. Single answer: problems that accept several correct outputs are rejected, because our judge compares exact output.
 *
 * A failed check throws CheckFailed; `final` means a retry can't fix it (the problem itself is unsuitable).
 */
import { batch, why } from './testgen.js';
import { outputsMatch } from '../judge/compare.js';
import { SMALL_INPUT, SMALL_OUTPUT } from './dryRun.js';

export const BRUTE_MIN_INPUTS = 20;
const SMALL_TESTS_TRIED = 32; // generator runs; duplicates are dropped
export const DRY_RUN_POOL = 6;
const BRUTE_TIME_MS = 5000;
const GENERATOR_TIME_MS = 3000;

export class CheckFailed extends Error {
  constructor(message, { final = false } = {}) {
    super(message);
    this.final = final;
  }
}

const withNewline = (s) => (s.endsWith('\n') ? s : `${s}\n`);
const clip = (s, n) => {
  const t = String(s ?? '').trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
};

/**
 * The values in an answer, ignoring how they're punctuated: LeetCode writes [1,2] or "abc" or true, a stdin program
 * prints "1 2" or "abc" or "true". Brackets, braces, parentheses, commas and double quotes are separators.
 */
export function answerValues(text) {
  return String(text ?? '')
    .replace(/[[\](){},"]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (/^(true|false)$/i.test(t) ? t.toLowerCase() : t));
}

const isNum = (t) => /^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(t);

/** Same values in the same order (numbers compared by value, so 2.50 = 2.5) */
export function sameAnswer(actual, expected) {
  const a = answerValues(actual);
  const e = answerValues(expected);
  if (!e.length || a.length !== e.length) return false;
  return a.every((t, i) => t === e[i] || (isNum(t) && isNum(e[i]) && Math.abs(Number(t) - Number(e[i])) <= 1e-9 * Math.max(1, Math.abs(Number(e[i])))));
}

// Wording that means more than one output is accepted. Checked by our code on the ORIGINAL statement,
// so it doesn't depend on the AI noticing.
const MULTI_ANSWER = [
  /\bany (one )?of them\b/i,
  /\bin any order\b/i,
  /\bif there are (several|multiple|many) (possible |correct |valid )?(answers|solutions|ways)\b/i,
  /\b(print|output|return|find) any\b/i,
  /\bany (valid|correct|possible) (answer|solution|arrangement|permutation|order)\b/i,
  /\bmultiple (correct |valid |possible )?answers\b/i,
];

/** The reason a problem accepts several answers, from its original wording, or null */
export function multipleAnswerReason(text) {
  const hit = MULTI_ANSWER.map((re) => re.exec(String(text ?? ''))).find(Boolean);
  return hit ? `the original accepts several correct answers ("${hit[0]}"), but our judge compares exact output` : null;
}

/** Check 1: the solution must reproduce the original examples' expected answers. Returns { passed, total }. */
export async function checkOriginalExamples(solution, exampleInputs, originals, limits) {
  if (exampleInputs.length !== originals.length) {
    throw new CheckFailed(`converted ${exampleInputs.length} of the original's ${originals.length} examples (they must match one to one)`);
  }
  const run = await batch({ ...solution, inputs: exampleInputs.map(withNewline), ...limits });
  if (run.compileError) throw new CheckFailed('the solution does not compile');
  run.results.forEach((r, i) => {
    if (r.status !== 'OK') throw new CheckFailed(`the solution ${why(r)} on original example ${i + 1}`);
    if (!sameAnswer(r.stdout, originals[i].output)) {
      throw new CheckFailed(`the solution gives a wrong answer on original example ${i + 1}: expected ${clip(originals[i].output, 60)}, got ${clip(r.stdout, 60)}`);
    }
  });
  return { passed: originals.length, total: originals.length };
}

/**
 * Check 2: run the small generator, then the solution and the brute force on every small input; they must agree.
 * Returns { inputs: n agreed, small: [{input, output}] } (the small inputs, with outputs, for the Dry Run pool).
 */
export async function checkBruteAgreement({ solution, brute, smallGenerator, limits }) {
  const gen = await batch({
    ...smallGenerator,
    inputs: Array.from({ length: SMALL_TESTS_TRIED }, (_, i) => `${i + 1}\n`),
    timeLimitMs: GENERATOR_TIME_MS,
    memoryLimitMb: 256,
  });
  if (gen.compileError) throw new CheckFailed('the small-input generator does not compile');
  const inputs = [...new Set(gen.results.filter((r) => r.status === 'OK' && r.stdout.trim() && r.stdout.length <= 4096).map((r) => r.stdout))];
  if (inputs.length < BRUTE_MIN_INPUTS) {
    throw new CheckFailed(`the small-input generator made only ${inputs.length} different inputs (need ${BRUTE_MIN_INPUTS})`);
  }

  const [fast, slow] = await Promise.all([
    batch({ ...solution, inputs, ...limits }),
    batch({ ...brute, inputs, timeLimitMs: BRUTE_TIME_MS, memoryLimitMb: limits.memoryLimitMb }),
  ]);
  if (fast.compileError) throw new CheckFailed('the solution does not compile');
  if (slow.compileError) throw new CheckFailed('the brute-force solution does not compile');
  const small = [];
  for (let i = 0; i < inputs.length; i++) {
    const f = fast.results[i];
    const s = slow.results[i];
    if (f.status !== 'OK') throw new CheckFailed(`the solution ${why(f)} on a small input:\n${clip(inputs[i], 200)}`);
    if (s.status !== 'OK') throw new CheckFailed(`the brute-force solution ${why(s)} on a small input:\n${clip(inputs[i], 200)}`);
    if (!outputsMatch(f.stdout, s.stdout)) {
      throw new CheckFailed(
        `the solution and a separately written brute-force solution disagree on this input:\n${clip(inputs[i], 200)}\n(solution: ${clip(f.stdout, 60)}, brute force: ${clip(s.stdout, 60)})`,
      );
    }
    small.push({ input: inputs[i], output: f.stdout });
  }
  return { inputs: inputs.length, small };
}

/** Up to DRY_RUN_POOL small tests (input ≤ 80 chars, output ≤ 40) that aren't samples, for contest Dry Runs */
export function dryRunPoolFrom(small, sampleInputs) {
  const samples = new Set(sampleInputs.map((s) => s.trim()));
  return small
    .filter((t) => t.input.length <= SMALL_INPUT && t.output.length <= SMALL_OUTPUT && t.output.trim() && !samples.has(t.input.trim()))
    .slice(0, DRY_RUN_POOL);
}
