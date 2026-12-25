import { z } from 'zod';
import mongoose from 'mongoose';
import { Problem } from '../models/Problem.js';
import { Submission } from '../models/Submission.js';
import { notFound } from '../utils/HttpError.js';
import { canViewProblem } from '../services/access.js';

const difficultyQuery = z.object({ difficulty: z.enum(['easy', 'medium', 'hard']).optional() });
export const listQuerySchema = difficultyQuery.extend({
  // Day 6: official (seeded) vs community (user challenges)
  source: z.enum(['official', 'community']).optional(),
});
export const randomQuerySchema = difficultyQuery.extend({
  // comma-separated user ids: skip problems any of them solved in the last 30 days (Day 2)
  excludeSolvedBy: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(',').filter((id) => mongoose.isValidObjectId(id)).slice(0, 2) : [])),
});

export async function listProblems(req, res) {
  const { difficulty, source } = req.valid.query;
  const filter = { visibility: { $ne: 'unlisted' } }; // unlisted challenges live only inside contests
  if (difficulty) filter.difficulty = difficulty;
  if (source === 'official') filter.author = null;
  if (source === 'community') filter.author = { $ne: null };
  const problems = await Problem.find(filter).sort({ author: 1, difficulty: 1, title: 1 }).populate('author', 'username');
  const slugs = problems.map((p) => p.slug);

  // Acceptance stats for everyone, plus solved/attempted status for the signed-in user (one aggregate each)
  const [stats, mine] = await Promise.all([
    Submission.aggregate([
      { $match: { problemSlug: { $in: slugs } } },
      {
        $group: {
          _id: '$problemSlug',
          submissions: { $sum: 1 },
          accepted: { $sum: { $cond: [{ $eq: ['$verdict', 'AC'] }, 1, 0] } },
          solvers: { $addToSet: { $cond: [{ $eq: ['$verdict', 'AC'] }, '$user', null] } },
        },
      },
    ]),
    req.user
      ? Submission.aggregate([
          { $match: { user: new mongoose.Types.ObjectId(req.user.id), problemSlug: { $in: slugs } } },
          { $group: { _id: '$problemSlug', solved: { $max: { $cond: [{ $eq: ['$verdict', 'AC'] }, 1, 0] } } } },
        ])
      : [],
  ]);
  const statBy = Object.fromEntries(stats.map((s) => [s._id, s]));
  const mineBy = Object.fromEntries(mine.map((m) => [m._id, m.solved ? 'solved' : 'attempted']));
  res.json({
    problems: problems.map((p) => {
      const s = statBy[p.slug];
      return {
        ...p.toSummary(),
        stats: {
          submissions: s?.submissions ?? 0,
          accepted: s?.accepted ?? 0,
          solvers: s ? s.solvers.filter(Boolean).length : 0,
          acceptance: s?.submissions ? Math.round((s.accepted / s.submissions) * 100) : null,
        },
        status: mineBy[p.slug] ?? null,
      };
    }),
  });
}

export async function randomProblem(req, res) {
  const { difficulty, excludeSolvedBy } = req.valid.query;
  // Battles use official problems only (Day 6: community challenges are not battle-vetted)
  const base = { author: null, visibility: { $ne: 'unlisted' }, ...(difficulty && { difficulty }) };
  let solved = [];
  if (excludeSolvedBy.length) {
    solved = await Submission.distinct('problemSlug', {
      user: { $in: excludeSolvedBy },
      verdict: 'AC',
      createdAt: { $gte: new Date(Date.now() - 30 * 24 * 3600 * 1000) },
    });
  }
  const sample = (match) => Problem.aggregate([{ $match: match }, { $sample: { size: 1 } }]);
  // Prefer an unsolved problem, and fall back to any problem at that difficulty
  let [picked] = solved.length ? await sample({ ...base, slug: { $nin: solved } }) : [];
  if (!picked) [picked] = await sample(base);
  if (!picked) throw notFound('No problems available');
  const problem = await Problem.findById(picked._id);
  res.json({ problem: problem.toPublic() });
}

export async function getProblem(req, res) {
  const problem = await Problem.findOne({ slug: req.params.slug }).populate('author', 'username');
  // Unlisted challenges look like 404s to anyone who can't see them (no existence leak)
  if (!problem || !(await canViewProblem(problem, req.user?.id))) throw notFound('Problem not found');
  res.json({ problem: problem.toPublic() });
}

/** GET /internal/problems/:slug/test-count: how many tests a battle submission runs (samples + hidden), never the tests */
export async function internalTestCount(req, res) {
  const problem = await Problem.findOne({ slug: String(req.params.slug) }).select('+hiddenTests samples');
  if (!problem) throw notFound('Problem not found');
  res.json({ total: problem.samples.length + problem.hiddenTests.length });
}

