/**
 * Day 6: user-authored challenges (HackerRank-style problem setting).
 * A challenge is a Problem with an author. Authors write the statement, samples, hidden tests, limits,
 * and (optionally) a reference solution they can run against every test to check it or to generate outputs.
 */
import { z } from 'zod';
import { Problem } from '../models/Problem.js';
import { Contest } from '../models/Contest.js';
import { runBatch, JudgeError, JudgeBusyError } from '../judge/index.js';
import { LANGUAGE_IDS } from '../judge/languages.js';
import { outputsMatch } from '../judge/compare.js';
import { makeSlug } from '../utils/slug.js';
import { importProblem, ImportError } from '../services/importer.js';
import { badRequest, conflict, forbidden, HttpError, notFound } from '../utils/HttpError.js';

const MAX_TEST_BYTES = 256 * 1024;
const text = (max) => z.string().max(max).default('');
const io = z.string().max(MAX_TEST_BYTES, 'A test can be at most 256 KB');
const language = z.enum(LANGUAGE_IDS);

export const challengeSchema = z
  .object({
    title: z.string().trim().min(3, 'Title is too short').max(80),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    tags: z.array(z.string().trim().toLowerCase().min(1).max(20)).max(5).default([]),
    description: z.string().trim().min(10, 'Describe the problem (10+ characters)').max(10_000),
    inputFormat: text(2000),
    outputFormat: text(2000),
    constraints: text(2000),
    samples: z
      .array(z.object({ input: io, output: io.min(1, 'Sample output is required'), explanation: text(1000) }))
      .min(1, 'Add at least one sample')
      .max(5),
    hiddenTests: z
      .array(z.object({ input: io, output: io.min(1, 'Every hidden test needs an expected output') }))
      .min(1, 'Add at least one hidden test')
      .max(50),
    timeLimitMs: z.coerce.number().int().min(500).max(10_000).default(2000),
    memoryLimitMb: z.coerce.number().int().min(64).max(512).default(256),
    visibility: z.enum(['public', 'unlisted']).default('public'),
    starterCode: z.record(language, z.string().max(10_000)).optional(),
    referenceSolution: z.object({ language, code: z.string().max(64 * 1024) }).nullable().optional(),
    generator: z.object({ language, code: z.string().max(64 * 1024) }).nullable().optional(),
    source: z
      .object({ site: z.enum(['leetcode', 'codeforces']), url: z.url().max(300), title: z.string().max(120).default('') })
      .optional(),
  })
  .refine(
    (c) => [...c.samples, ...c.hiddenTests].reduce((n, t) => n + t.input.length + t.output.length, 0) <= 1_800_000,
    'All tests together must be under ~1.8 MB',
  );

export const validateSchema = z.object({
  language,
  code: z.string().min(1).max(64 * 1024),
  inputs: z.array(io).min(1).max(55),
  expected: z.array(z.string().max(MAX_TEST_BYTES).nullable()).optional(), // same order as inputs; null = unknown
  timeLimitMs: z.coerce.number().int().min(500).max(10_000).default(2000),
  memoryLimitMb: z.coerce.number().int().min(64).max(512).default(256),
});

/** Default starter template per language, used when the author leaves starter code empty */
const STARTER = {
  python: 'import sys\n\ndef main():\n    data = sys.stdin.read().split()\n    # your code here\n\nmain()\n',
  javascript: "const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n// your code here\n",
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // your code here\n    return 0;\n}\n',
  java: 'import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        // your code here\n    }\n}\n',
};

function toDoc(body) {
  const starterCode = Object.fromEntries(LANGUAGE_IDS.map((l) => [l, body.starterCode?.[l]?.trim() ? body.starterCode[l] : STARTER[l]]));
  return { ...body, starterCode, referenceSolution: body.referenceSolution ?? undefined, generator: body.generator ?? undefined };
}

/** Author's full view, including hidden tests and the reference solution */
function toEditView(p) {
  return {
    ...p.toPublic(),
    visibility: p.visibility,
    hiddenTests: p.hiddenTests,
    referenceSolution: p.referenceSolution ?? null,
    generator: p.generator ?? null,
    updatedAt: p.updatedAt,
  };
}

async function loadOwned(slug, userId) {
  const p = await Problem.findOne({ slug }).select('+hiddenTests +referenceSolution +generator');
  if (!p || !p.author) throw notFound('Challenge not found');
  if (p.author.toString() !== userId) throw forbidden('Only the author can edit this challenge');
  return p;
}

/** Contests that use this challenge and have already started (so its tests must not change under people) */
const startedContestsUsing = (slug) => Contest.find({ 'problems.slug': slug, startsAt: { $lte: new Date() } }).select('slug title');

export const importSchema = z.object({ url: z.string().min(8).max(300) });

/** POST /challenges/import: returns a DRAFT (nothing is saved) for the editor to prefill. */
export async function importChallenge(req, res) {
  try {
    res.json(await importProblem(req.valid.body.url));
  } catch (e) {
    if (e instanceof ImportError) throw badRequest(e.message);
    throw e;
  }
}

export async function createChallenge(req, res) {
  const doc = toDoc(req.valid.body);
  const problem = await Problem.create({ ...doc, slug: makeSlug(doc.title), author: req.user.id });
  res.status(201).json({ challenge: toEditView(problem) });
}

export async function myChallenges(req, res) {
  const list = await Problem.find({ author: req.user.id }).select('+hiddenTests').sort({ updatedAt: -1 });
  const inContests = await Contest.aggregate([
    { $match: { 'problems.slug': { $in: list.map((p) => p.slug) } } },
    { $unwind: '$problems' },
    { $group: { _id: '$problems.slug', n: { $sum: 1 } } },
  ]);
  const usage = Object.fromEntries(inContests.map((u) => [u._id, u.n]));
  res.json({
    challenges: list.map((p) => ({
      ...p.toSummary(),
      tests: p.samples.length + p.hiddenTests.length,
      contests: usage[p.slug] ?? 0,
      updatedAt: p.updatedAt,
    })),
  });
}

export async function getChallenge(req, res) {
  const p = await loadOwned(req.params.slug, req.user.id);
  res.json({ challenge: toEditView(p) });
}

export async function updateChallenge(req, res) {
  const p = await loadOwned(req.params.slug, req.user.id);
  const doc = toDoc(req.valid.body);
  const started = await startedContestsUsing(p.slug);
  if (started.length) {
    // Changing tests or limits mid-contest would be unfair. Only wording fixes are allowed.
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const testsChanged =
      !same(doc.hiddenTests, p.hiddenTests.map(({ input, output }) => ({ input, output }))) ||
      !same(doc.samples.map(({ input, output }) => ({ input, output })), p.samples.map(({ input, output }) => ({ input, output }))) ||
      doc.timeLimitMs !== p.timeLimitMs ||
      doc.memoryLimitMb !== p.memoryLimitMb;
    if (testsChanged) {
      throw conflict(`Tests and limits are locked: used by a contest that has started ("${started[0].title}")`);
    }
  }
  p.set(doc);
  await p.save();
  res.json({ challenge: toEditView(p) });
}

export async function deleteChallenge(req, res) {
  const p = await loadOwned(req.params.slug, req.user.id);
  const used = await Contest.find({ 'problems.slug': p.slug }).select('title');
  if (used.length) throw conflict(`Remove it from "${used[0].title}" first. It's used in ${used.length} contest(s).`);
  await p.deleteOne();
  res.status(204).end();
}

/** Run a reference solution on many inputs: check expected outputs and/or generate them. */
export async function validateChallenge(req, res) {
  const { language, code, inputs, expected, timeLimitMs, memoryLimitMb } = req.valid.body;
  let out;
  try {
    out = await runBatch({ language, code, inputs, timeLimitMs, memoryLimitMb });
  } catch (e) {
    if (e instanceof JudgeBusyError) throw new HttpError(503, e.message);
    if (e instanceof JudgeError) throw badRequest(e.message);
    throw e;
  }
  if (out.compileError) return res.json({ compileError: out.compileError, results: [] });
  const results = out.results.map((r, i) => {
    const exp = expected?.[i];
    return {
      index: i,
      status: r.status,
      timeMs: r.timeMs,
      // Outputs over the 256 KB test cap can't be used as expected outputs anyway
      output: r.stdout.length <= MAX_TEST_BYTES ? r.stdout : '',
      tooLong: r.stdout.length > MAX_TEST_BYTES || undefined,
      stderr: r.stderr || undefined,
      truncated: r.truncated || undefined,
      matches: exp == null || exp === '' ? null : r.status === 'OK' && outputsMatch(r.stdout, exp),
    };
  });
  res.json({
    results,
    allOk: results.every((r) => r.status === 'OK' && r.matches !== false),
  });
}

const GENERATOR_TIME_MS = 3000;
const program = z.object({ language, code: z.string().min(1).max(64 * 1024) });

export const generateSchema = z.object({
  solution: program, // an ACCEPTED solution: its output on each generated input becomes the expected output
  generator: program, // reads the test number i (1..count) from stdin, prints ONE test input
  count: z.coerce.number().int().min(1).max(50).default(10),
  samples: z.array(z.object({ input: io, output: io })).max(5).default([]), // the solution must pass these first
  timeLimitMs: z.coerce.number().int().min(500).max(10_000).default(2000),
  memoryLimitMb: z.coerce.number().int().min(64).max(512).default(256),
});

async function batch(args) {
  try {
    return await runBatch(args);
  } catch (e) {
    if (e instanceof JudgeBusyError) throw new HttpError(503, e.message);
    if (e instanceof JudgeError) throw badRequest(e.message);
    throw e;
  }
}

const STATUS_TEXT = { TLE: 'took too long', RE: 'crashed', MLE: 'ran out of memory', OLE: 'printed too much' };
const why = (r) => STATUS_TEXT[r.status] ?? r.status;

/**
 * POST /challenges/generate: build hidden tests automatically.
 *   1. the accepted solution must pass the samples (so we don't generate outputs from a wrong solution)
 *   2. run the generator with i = 1..count on stdin → one input each (duplicates dropped)
 *   3. run the accepted solution on each input → expected outputs
 * Nothing is saved: the editor shows the tests and the author chooses Replace/Append.
 */
export async function generateTests(req, res) {
  const { solution, generator, count, samples, timeLimitMs, memoryLimitMb } = req.valid.body;
  const limits = { timeLimitMs, memoryLimitMb };

  // 1. sanity check against the samples
  const usableSamples = samples.filter((s) => s.output.trim());
  if (usableSamples.length) {
    const chk = await batch({ ...solution, inputs: usableSamples.map((s) => s.input), ...limits });
    if (chk.compileError) return res.json({ stage: 'solution', compileError: chk.compileError, tests: [] });
    const bad = chk.results.findIndex((r, i) => r.status !== 'OK' || !outputsMatch(r.stdout, usableSamples[i].output));
    if (bad >= 0) {
      const r = chk.results[bad];
      throw badRequest(
        r.status === 'OK'
          ? `Your solution gives a wrong answer on sample ${bad + 1}, so its outputs can't be trusted. Fix it first.`
          : `Your solution ${why(r)} on sample ${bad + 1}. Fix it first.`,
      );
    }
  }

  // 2. generate inputs
  const gen = await batch({
    ...generator,
    inputs: Array.from({ length: count }, (_, i) => `${i + 1}\n`),
    timeLimitMs: GENERATOR_TIME_MS,
    memoryLimitMb: 512,
  });
  if (gen.compileError) return res.json({ stage: 'generator', compileError: gen.compileError, tests: [] });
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
  if (!inputs.length) return res.json({ tests: [], skipped, duplicates });

  // 3. expected outputs from the accepted solution
  const out = await batch({ ...solution, inputs: inputs.map((t) => t.input), ...limits });
  if (out.compileError) return res.json({ stage: 'solution', compileError: out.compileError, tests: [] });
  const tests = [];
  out.results.forEach((r, k) => {
    const { n, input } = inputs[k];
    if (r.truncated || r.stdout.length > MAX_TEST_BYTES) return skipped.push({ n, reason: 'output is over 256 KB' });
    if (r.status !== 'OK') return skipped.push({ n, reason: `your solution ${why(r)} (${r.timeMs} ms)` });
    tests.push({ n, input, output: r.stdout, timeMs: r.timeMs });
  });
  skipped.sort((a, b) => a.n - b.n);
  res.json({ tests, skipped, duplicates, maxTimeMs: Math.max(0, ...tests.map((t) => t.timeMs)) });
}
