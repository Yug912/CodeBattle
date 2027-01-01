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
import { checkSamples, generateFromProgram, MAX_TOTAL_TEST_BYTES, totalTestBytes } from '../services/testgen.js';
import { AiTestsError, generateTestsWithAi } from '../services/aiTests.js';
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
  .superRefine((c, ctx) => {
    const total = totalTestBytes([...c.samples, ...c.hiddenTests]);
    if (total > MAX_TOTAL_TEST_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['hiddenTests'],
        message: `All tests together can be at most 8 MB; these are ${(total / 1024 / 1024).toFixed(1)} MB. Remove or shrink some of the biggest tests.`,
      });
    }
  });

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
    remixedFrom: p.remixedFrom ?? null, // host-only: the LeetCode problem a remix was made from
    aiChecks: p.aiChecks ?? null, // host-only: the checks the server ran on an AI-made problem
    hostCheck: p.hostCheck?.at ? { by: p.hostCheck.by, at: p.hostCheck.at } : null, // host-only: "I've checked this"
    updatedAt: p.updatedAt,
  };
}

async function loadOwned(slug, userId) {
  const p = await Problem.findOne({ slug }).select('+hiddenTests +referenceSolution +generator +remixedFrom +aiChecks +hostCheck');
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

/** What the host's check covers: statement, samples, tests, limits and the reference solution */
const contentKey = (p) =>
  JSON.stringify([
    p.title, p.description, p.inputFormat, p.outputFormat, p.constraints,
    (p.samples ?? []).map(({ input, output, explanation }) => [input, output, explanation ?? '']),
    (p.hiddenTests ?? []).map(({ input, output }) => [input, output]),
    p.timeLimitMs, p.memoryLimitMb, p.referenceSolution?.language ?? null, p.referenceSolution?.code ?? null,
  ]);

/** POST /challenges/:slug/host-check: the author confirms they checked this (AI-made) problem */
export async function hostCheckChallenge(req, res) {
  const p = await loadOwned(req.params.slug, req.user.id);
  p.set('hostCheck', { by: req.user.id, at: new Date() });
  await p.save();
  res.json({ challenge: toEditView(p) });
}

export const aiStatusSchema = z.object({
  slugs: z.string().max(2000).transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 20)),
});

/** GET /challenges/ai-status?slugs=a,b: for the caller's own AI-made problems, the checks, host check and source */
export async function aiStatus(req, res) {
  const docs = await Problem.find({ slug: { $in: req.valid.query.slugs }, author: req.user.id, aiChecks: { $exists: true } }).select('+aiChecks +hostCheck +remixedFrom slug title');
  res.json({
    problems: Object.fromEntries(
      docs.map((d) => [d.slug, { title: d.title, checks: d.aiChecks, hostCheck: d.hostCheck?.at ? { at: d.hostCheck.at } : null, source: d.remixedFrom ?? null }]),
    ),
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
  const solutionChanged = (doc.referenceSolution?.code ?? '') !== (p.referenceSolution?.code ?? '');
  const before = contentKey(p);
  p.set(doc);
  if (solutionChanged) p.set('dryRunPool', undefined);
  // any change to what solvers get (statement, samples, tests, limits) or to the solution needs a fresh check
  if (contentKey(p) !== before) p.set('hostCheck', undefined);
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

const program = z.object({ language, code: z.string().min(1).max(64 * 1024) });

export const generateSchema = z.object({
  solution: program, // an ACCEPTED solution: its output on each generated input becomes the expected output
  generator: program, // reads the test number i (1..count) from stdin, prints ONE test input
  count: z.coerce.number().int().min(1).max(50).default(10),
  samples: z.array(z.object({ input: io, output: io })).max(5).default([]), // the solution must pass these first
  timeLimitMs: z.coerce.number().int().min(500).max(10_000).default(2000),
  memoryLimitMb: z.coerce.number().int().min(64).max(512).default(256),
});

/**
 * POST /challenges/generate: build hidden tests automatically (see services/testgen.js).
 * Nothing is saved: the editor shows the tests and the author chooses Replace/Append.
 */
export async function generateTests(req, res) {
  const { solution, generator, count, samples, timeLimitMs, memoryLimitMb } = req.valid.body;
  const limits = { timeLimitMs, memoryLimitMb };
  const sampleCheck = await checkSamples(solution, samples, limits);
  if (sampleCheck) return res.json({ ...sampleCheck, tests: [] });
  res.json(await generateFromProgram({ solution, generator, count, ...limits }));
}

export const autoTestsSchema = z.object({
  solution: program, // an ACCEPTED solution
  statement: z.object({
    title: z.string().max(200).default(''),
    description: z.string().max(20_000).default(''),
    inputFormat: z.string().max(5_000).default(''),
    outputFormat: z.string().max(5_000).default(''),
    constraints: z.string().max(5_000).default(''),
  }),
  count: z.coerce.number().int().min(1).max(50).default(10),
  samples: z.array(z.object({ input: io, output: io })).max(5).default([]),
  timeLimitMs: z.coerce.number().int().min(500).max(10_000).default(2000),
  memoryLimitMb: z.coerce.number().int().min(64).max(512).default(256),
});

/**
 * POST /challenges/auto-tests: "Generate tests with AI". The AI reads the statement and the accepted solution and
 * writes an input generator plus a limits checker; our judge does every check (see services/aiTests.js).
 * The solution must pass the samples first. Nothing is saved.
 */
export async function autoTests(req, res) {
  const { solution, statement, count, samples, timeLimitMs, memoryLimitMb } = req.valid.body;
  if (!`${statement.description}${statement.inputFormat}${statement.constraints}`.trim()) {
    throw badRequest('Write the statement first (at least the input format and constraints): the AI reads it to make valid inputs.');
  }
  const limits = { timeLimitMs, memoryLimitMb };
  const usable = samples.filter((s) => s.input.trim() && s.output.trim());
  const sampleCheck = await checkSamples(solution, usable, limits);
  if (sampleCheck) return res.json({ ...sampleCheck, tests: [] });
  try {
    res.json(await generateTestsWithAi({ statement, samples: usable, solution, count, ...limits }));
  } catch (e) {
    if (e instanceof AiTestsError) throw new HttpError(502, e.message);
    throw e;
  }
}

