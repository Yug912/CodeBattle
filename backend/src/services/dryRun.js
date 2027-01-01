/**
 * Dry Run (contests only). Passing all tests gives codeShare % of a problem's points; the rest comes from working out,
 * by hand, the output of 2 small inputs within a server-side timer.
 *
 * Inputs: the host's own inputs first, then small hidden tests (input ≤ 80 chars, output ≤ 40). Never the public samples.
 * Expected outputs are always worked out on the server: official problems run their seed solve() in a worker with a
 * time limit, challenges run their reference solution in the judge, and only when neither exists does the host type it.
 */
import { Worker } from 'node:worker_threads';
import { Problem } from '../models/Problem.js';
import { runBatch } from '../judge/index.js';
import { outputsMatch } from '../judge/compare.js';

export const SMALL_INPUT = 80;
export const SMALL_OUTPUT = 40;
export const DRY_RUN_DEFAULTS = { enabled: false, codeShare: 80, timerSec: 90, wrongRule: 'one_attempt' };
const SOLVE_TIMEOUT_MS = 5000;

export class DryRunError extends Error {}

/** Inputs needed per problem: 2, or 4 with the retry rule (a fresh input for each retry) */
export const inputsNeeded = (wrongRule) => (wrongRule === 'retry' ? 4 : 2);

/** Small hidden tests that can be used (never one whose input is also a public sample) */
export function smallHiddenTests(problem) {
  const samples = new Set((problem.samples ?? []).map((s) => s.input.trim()));
  const seen = new Set();
  return [...(problem.dryRunPool ?? []), ...(problem.hiddenTests ?? [])].filter(
    (t) =>
      t.input.length <= SMALL_INPUT && t.output.length <= SMALL_OUTPUT && t.input.trim() && !samples.has(t.input.trim()) &&
      !seen.has(t.input.trim()) && seen.add(t.input.trim()),
  );
}

/** Per problem: { smallHidden, needsOutput } — needsOutput = the host must type outputs (no solver, no reference) */
export async function poolInfo(slugs) {
  const docs = await Problem.find({ slug: { $in: slugs } }).select('+hiddenTests +dryRunPool +referenceSolution slug author samples');
  return Object.fromEntries(
    docs.map((d) => [d.slug, { smallHidden: smallHiddenTests(d).length, needsOutput: !!d.author && !d.referenceSolution?.code }]),
  );
}

/** Run an official problem's solve() in a worker, killed after SOLVE_TIMEOUT_MS */
export function officialOutputs(slug, inputs, timeoutMs = SOLVE_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./solveWorker.js', import.meta.url), { workerData: { slug, inputs } });
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new DryRunError(`Working out the outputs for "${slug}" took too long`));
    }, timeoutMs);
    worker.once('message', (msg) => {
      clearTimeout(timer);
      worker.terminate();
      if (msg.error) reject(new DryRunError(`"${slug}": ${msg.error}`));
      else resolve(msg.outputs);
    });
    worker.once('error', (e) => {
      clearTimeout(timer);
      reject(new DryRunError(`"${slug}": ${e.message}`));
    });
  });
}

/**
 * The host's inputs with expected outputs worked out on the server.
 * hostInputs: [{ slug, input, output? }] (output is only used when the problem has no solver and no reference solution)
 */
export async function resolveHostInputs(hostInputs) {
  const slugs = [...new Set(hostInputs.map((h) => h.slug))];
  const docs = await Problem.find({ slug: { $in: slugs } }).select('+referenceSolution slug author timeLimitMs memoryLimitMb');
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  const out = [];
  for (const slug of slugs) {
    const p = bySlug[slug];
    if (!p) throw new DryRunError(`Unknown problem "${slug}"`);
    const mine = hostInputs.filter((h) => h.slug === slug);
    const inputs = mine.map((h) => (h.input.endsWith('\n') ? h.input : `${h.input}\n`));
    let outputs;
    if (!p.author) {
      outputs = await officialOutputs(slug, inputs);
    } else if (p.referenceSolution?.code) {
      const { language, code } = p.referenceSolution;
      const run = await runBatch({ language, code, inputs, timeLimitMs: p.timeLimitMs, memoryLimitMb: p.memoryLimitMb });
      if (run.compileError) throw new DryRunError(`The reference solution of "${slug}" doesn't compile`);
      const bad = run.results.findIndex((r) => r.status !== 'OK');
      if (bad >= 0) throw new DryRunError(`The reference solution of "${slug}" fails on your input ${bad + 1} (${run.results[bad].status})`);
      outputs = run.results.map((r) => r.stdout);
    } else {
      const missing = mine.findIndex((h) => !String(h.output ?? '').trim());
      if (missing >= 0) throw new DryRunError(`"${slug}" has no reference solution, so type the expected output of your input ${missing + 1}`);
      outputs = mine.map((h) => (h.output.endsWith('\n') ? h.output : `${h.output}\n`));
    }
    outputs.forEach((o, i) => {
      if (o.length > SMALL_OUTPUT + 1) throw new DryRunError(`The output of your input ${i + 1} for "${slug}" is longer than ${SMALL_OUTPUT} characters`);
      out.push({ slug, input: inputs[i], output: o });
    });
  }
  return out;
}

/** Throws a clear message unless every problem has enough inputs */
export async function assertEnoughInputs(problems, hostInputs, wrongRule) {
  const need = inputsNeeded(wrongRule);
  const info = await poolInfo(problems.map((p) => p.slug));
  const short = problems
    .map((p) => ({ slug: p.slug, have: (info[p.slug]?.smallHidden ?? 0) + hostInputs.filter((h) => h.slug === p.slug).length }))
    .filter((x) => x.have < need);
  if (short.length) {
    throw new DryRunError(
      `Dry Run needs at least ${need} small inputs per problem${need === 4 ? ' (the retry rule uses 2 more)' : ''}. ` +
        `Add your own inputs for: ${short.map((x) => `${x.slug} (has ${x.have})`).join(', ')}.`,
    );
  }
}

const shuffle = (a, rng) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Random inputs for an attempt: the host's first, then small hidden tests. Returns [{ input, expected }]. */
export function pickInputs({ hostInputs, problem, count, rng = Math.random }) {
  const seen = new Set();
  const take = (list) => shuffle(list.filter((t) => !seen.has(t.input.trim()) && seen.add(t.input.trim())), rng);
  const host = take(hostInputs.map((h) => ({ input: h.input, expected: h.output })));
  const hidden = take(smallHiddenTests(problem).map((t) => ({ input: t.input, expected: t.output })));
  return [...host, ...hidden].slice(0, count);
}

export { outputsMatch };

/** Shares in percent: each correct answer gets half the remaining share, a correct retry half of that */
export const shareFor = (codeShare, retry) => ((100 - codeShare) / 2) * (retry ? 0.5 : 1);

/** Public view of an attempt: inputs and results, never the expected outputs (unless revealExpected, after the contest) */
export function attemptView(a, { revealExpected = false, now = Date.now() } = {}) {
  if (!a) return null;
  const running = a.isRunning(now);
  return {
    status: running ? 'running' : 'finished',
    finishReason: a.finishReason ?? (running ? null : 'expired'),
    startedAt: a.startedAt,
    deadline: a.deadline,
    earnedPct: a.earnedPct,
    totalPct: a.codeShare + a.earnedPct,
    wrongRule: a.wrongRule,
    noTimer: !!a.noTimer,
    slots: a.slots.map((s) => ({
      input: s.input,
      state: s.state,
      answer: s.answer ?? null,
      wrongTries: s.wrongTries ?? 0,
      // the retry input is shown only once it is in play
      retryInput: s.state.startsWith('retry') ? s.retryInput : null,
      retryAnswer: s.retryAnswer ?? null,
      ...(revealExpected && { expected: s.expected, retryExpected: s.state.startsWith('retry') ? s.retryExpected : undefined }),
    })),
  };
}
