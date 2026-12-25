import { z } from 'zod';
import { Problem } from '../models/Problem.js';
import { Submission } from '../models/Submission.js';
import { runCode, runBatch, judge, JudgeError, JudgeBusyError } from '../judge/index.js';
import { outputsMatch } from '../judge/compare.js';
import { getRoom, notifySubmission, notifyContestUpdate } from '../services/realtime.js';
import { canViewProblem } from '../services/access.js';
import { Contest } from '../models/Contest.js';
import { assertCanSubmit } from './assessment.controller.js';
import { LANGUAGE_IDS, listLanguages } from '../judge/languages.js';
import { badRequest, forbidden, notFound, HttpError } from '../utils/HttpError.js';

const language = z.enum(LANGUAGE_IDS);
const code = z.string().min(1, 'Code is empty').max(64 * 1024, 'Code exceeds 64 KB');

export const runSchema = z.object({ language, code, input: z.string().max(64 * 1024).default('') });
export const submitSchema = z.object({
  problemSlug: z.string().min(1),
  language,
  code,
  roomId: z.string().max(64).optional(),
  contestSlug: z.string().max(80).optional(), // Day 6
  assessmentToken: z.string().max(40).optional(), // recruiter assessments
}).refine((b) => [b.roomId, b.contestSlug, b.assessmentToken].filter(Boolean).length <= 1, 'A submission is for one battle, contest or assessment');

const wrapJudge = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof JudgeBusyError) throw new HttpError(503, e.message);
    if (e instanceof JudgeError) throw badRequest(e.message);
    throw e;
  }
};

export const runSamplesSchema = z.object({ problemSlug: z.string().min(1), language, code });

/** POST /judge/run-samples: run the code on every public sample, compile once (interactive "Run samples" button). */
export async function runSamples(req, res) {
  const { problemSlug, language: lang, code: src } = req.valid.body;
  const problem = await Problem.findOne({ slug: problemSlug });
  if (!problem || !(await canViewProblem(problem, req.user.id))) throw notFound('Problem not found');
  const out = await wrapJudge(() =>
    runBatch({
      language: lang,
      code: src,
      inputs: problem.samples.map((s) => s.input),
      timeLimitMs: problem.timeLimitMs,
      memoryLimitMb: problem.memoryLimitMb,
    }),
  );
  if (out.compileError) return res.json({ compileError: out.compileError, results: [] });
  const results = out.results.map((r, i) => {
    const s = problem.samples[i];
    return {
      index: i,
      input: s.input,
      expected: s.output,
      output: r.stdout.slice(0, 64 * 1024),
      stderr: r.stderr || undefined,
      status: r.status, // OK | TLE | RE | MLE
      passed: r.status === 'OK' && outputsMatch(r.stdout, s.output),
      timeMs: r.timeMs,
    };
  });
  res.json({ results, passed: results.filter((r) => r.passed).length, total: results.length });
}

export const mineQuerySchema = z.object({ problem: z.string().max(100).optional() });

export function languages(_req, res) {
  res.json({ languages: listLanguages() });
}

export async function run(req, res) {
  const result = await wrapJudge(() => runCode(req.valid.body));
  res.json(result);
}

export async function submit(req, res) {
  const { problemSlug, language, code, roomId, contestSlug, assessmentToken } = req.valid.body;

  // Day 2: battle submissions must belong to a live battle on this problem
  if (roomId) {
    let room;
    try {
      room = await getRoom(roomId);
    } catch {
      throw new HttpError(503, 'Battle service unavailable');
    }
    if (!room) throw notFound('Battle room not found');
    if (!room.players.some((p) => p.userId === req.user.id)) throw forbidden('You are not in this battle');
    if (room.status !== 'in_progress') throw badRequest('Battle is not in progress');
    if (room.problemSlug !== problemSlug) throw badRequest('Wrong problem for this battle');
  }

  // Day 6: contest submissions must be for a running contest the user joined, on one of its problems
  let contestProblem = null;
  if (contestSlug) {
    const contest = await Contest.findOne({ slug: contestSlug });
    if (!contest) throw notFound('Contest not found');
    contestProblem = contest.problems.find((p) => p.slug === problemSlug);
    if (!contestProblem) throw badRequest('That problem is not part of this contest');
    const status = contest.status();
    if (status === 'upcoming') throw badRequest('The contest has not started yet');
    if (status === 'ended') throw badRequest('The contest has ended. You can still practise this problem without a contest.');
    if (!contest.hasJoined(req.user.id)) throw forbidden('Join the contest to submit');
    if (contest.isDisqualified(req.user.id)) throw forbidden('You were removed from this contest after too many proctoring warnings');
    // Dry Run contests: code earns codeShare % of the points; the rest comes from the Dry Run
    if (contest.dryRun?.enabled) contestProblem = { points: (contestProblem.points * contest.dryRun.codeShare) / 100 };
  }

  // Assessments: only while the candidate's personal timer is running
  let assessment = null;
  if (assessmentToken) {
    const ok = await assertCanSubmit(assessmentToken, req.user.id, problemSlug);
    assessment = ok.assessment;
    contestProblem = { points: ok.points }; // same partial-credit scoring as contests
  }

  const problem = await Problem.findOne({ slug: problemSlug }).select('+hiddenTests');
  if (!problem) throw notFound('Problem not found');
  if (!contestProblem && !roomId && !(await canViewProblem(problem, req.user.id))) throw notFound('Problem not found');

  // Samples first, so early failures show useful feedback, then the hidden tests.
  const tests = [
    ...problem.samples.map((s) => ({ input: s.input, output: s.output, isSample: true })),
    ...problem.hiddenTests.map((t) => ({ input: t.input, output: t.output, isSample: false })),
  ];

  const result = await wrapJudge(() =>
    judge({
      language,
      code,
      tests,
      timeLimitMs: problem.timeLimitMs,
      memoryLimitMb: problem.memoryLimitMb,
      stopOnFail: !contestProblem, // contests give partial credit, so every test must run
    }),
  );
  const score = contestProblem ? Math.round(((contestProblem.points * result.passed) / result.total) * 100) / 100 : undefined;

  const submission = await Submission.create({
    user: req.user.id,
    problemSlug,
    language,
    code,
    roomId,
    contestSlug,
    assessmentId: assessment?._id,
    score,
    ...result,
  });
  if (contestSlug) notifyContestUpdate(contestSlug); // live leaderboard (fire and forget)

  if (roomId) {
    await notifySubmission({
      roomId,
      userId: req.user.id,
      verdict: result.verdict,
      passed: result.passed,
      total: result.total,
    });
  }

  res.status(201).json({ submission: submission.toPublic() });
}

export async function mySubmissions(req, res) {
  const { problem } = req.valid.query;
  const subs = await Submission.find({ user: req.user.id, ...(problem && { problemSlug: problem }) })
    .sort({ createdAt: -1 })
    .limit(problem ? 30 : 50);
  // With ?problem= the code is included, so the UI can reload any past attempt into the editor
  res.json({ submissions: subs.map((s) => ({ ...s.toPublic(), ...(problem && { code: s.code }) })) });
}
