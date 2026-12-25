/**
 * Recruiter assessments: recruiters build a short hiring test, share a link, and review each candidate's
 * score, time, proctoring log and code. Candidates see their verdicts but not other candidates.
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Assessment, candidateStatus } from '../models/Assessment.js';
import { Problem } from '../models/Problem.js';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { applyViolation, VIOLATIONS } from '../services/proctoring.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/HttpError.js';

const problemsSchema = z
  .array(z.object({ slug: z.string().min(1), points: z.coerce.number().int().min(1).max(1000).default(100) }))
  .min(1, 'Pick at least one problem')
  .max(5, 'At most 5 problems')
  .refine((ps) => new Set(ps.map((p) => p.slug)).size === ps.length, 'A problem is listed twice');

const base = {
  title: z.string().trim().min(3).max(80),
  description: z.string().trim().max(5000).default(''),
  problems: problemsSchema,
  durationMinutes: z.coerce.number().int().min(10, 'At least 10 minutes').max(300, 'At most 5 hours'),
  closesAt: z.coerce.date().nullable().optional(),
  proctored: z.boolean().default(true),
  maxWarnings: z.coerce.number().int().min(1).max(10).default(3),
};
export const createSchema = z.object(base);
// No defaults here: a field that wasn't sent must stay undefined (defaults would look like changes to locked settings)
export const updateSchema = z.object({
  title: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().max(5000).optional(),
  problems: problemsSchema.optional(),
  durationMinutes: z.coerce.number().int().min(10).max(300).optional(),
  closesAt: z.coerce.date().nullable().optional(),
  proctored: z.boolean().optional(),
  maxWarnings: z.coerce.number().int().min(1).max(10).optional(),
});
export const violationSchema = z.object({ type: z.enum(VIOLATIONS) });

const GRACE_MS = 5000; // a submission sent right at the buzzer still counts
const newToken = () => randomBytes(9).toString('base64url');

async function checkProblems(problems, userId) {
  const docs = await Problem.find({ slug: { $in: problems.map((p) => p.slug) } }).select('slug visibility author');
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  for (const p of problems) {
    const d = bySlug[p.slug];
    if (!d) throw badRequest(`Unknown problem "${p.slug}"`);
    if (d.visibility === 'unlisted' && d.author?.toString() !== userId) throw forbidden(`"${p.slug}" is someone else's unlisted challenge`);
  }
}

async function loadOwned(id, userId) {
  if (!mongoose.isValidObjectId(id)) throw notFound('Assessment not found');
  const a = await Assessment.findById(id);
  if (!a) throw notFound('Assessment not found');
  if (!a.isOwner(userId)) throw forbidden('Only the recruiter who created this assessment can see it');
  return a;
}

async function loadByToken(token) {
  const a = await Assessment.findOne({ token: String(token) }).populate('owner', 'username');
  if (!a) throw notFound('This invite link is not valid');
  return a;
}

const totalPoints = (a) => a.problems.reduce((n, p) => n + p.points, 0);

function recruiterView(a) {
  const now = Date.now();
  const counts = { started: 0, inProgress: 0, finished: 0 };
  for (const c of a.candidates) {
    counts.started++;
    counts[candidateStatus(c, now) === 'finished' ? 'finished' : 'inProgress']++;
  }
  return {
    id: a.id,
    title: a.title,
    description: a.description,
    token: a.token,
    problems: a.problems,
    durationMinutes: a.durationMinutes,
    closesAt: a.closesAt,
    proctored: a.proctored,
    maxWarnings: a.maxWarnings,
    totalPoints: totalPoints(a),
    open: a.isOpen(),
    counts,
    createdAt: a.createdAt,
  };
}

/** best score per problem for one or many candidates */
async function scoresFor(a, userIds) {
  const subs = await Submission.find({ assessmentId: a._id, user: { $in: userIds } })
    .select('user problemSlug score verdict passed total createdAt')
    .sort({ createdAt: 1 })
    .lean();
  const out = {}; // userId -> slug -> { score, attempts, solved, verdict, lastAt }
  for (const s of subs) {
    const u = (out[s.user.toString()] ??= {});
    const cell = (u[s.problemSlug] ??= { score: 0, attempts: 0, solved: false, verdict: null, passed: 0, total: 0, lastAt: null });
    cell.attempts++;
    cell.lastAt = s.createdAt;
    if ((s.score ?? 0) >= cell.score) {
      cell.score = s.score ?? 0;
      cell.verdict = s.verdict;
      cell.passed = s.passed;
      cell.total = s.total;
    }
    if (s.verdict === 'AC') cell.solved = true;
  }
  return out;
}

// ------------------------------------------------------------------ recruiter
export async function create(req, res) {
  const b = req.valid.body;
  await checkProblems(b.problems, req.user.id);
  if (b.closesAt && b.closesAt.getTime() < Date.now()) throw badRequest('The deadline is in the past');
  const a = await Assessment.create({ ...b, owner: req.user.id, token: newToken() });
  res.status(201).json({ assessment: recruiterView(a) });
}

export async function mine(req, res) {
  const list = await Assessment.find({ owner: req.user.id }).sort({ createdAt: -1 });
  res.json({ assessments: list.map(recruiterView) });
}

export async function get(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  const docs = await Problem.find({ slug: { $in: a.problems.map((p) => p.slug) } }).select('slug title difficulty');
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  res.json({
    assessment: {
      ...recruiterView(a),
      problems: a.problems.map((p) => ({ ...p.toObject?.() ?? p, title: bySlug[p.slug]?.title ?? '(deleted)', difficulty: bySlug[p.slug]?.difficulty })),
    },
  });
}

export async function update(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  const b = req.valid.body;
  const started = a.candidates.length > 0;
  // Once someone has started, the test itself must not change under them (fairness between candidates)
  if (started && (b.problems || b.durationMinutes || b.proctored !== undefined || b.maxWarnings !== undefined)) {
    throw conflict('Candidates have already started. Only the title, description and deadline can change.');
  }
  if (b.problems) await checkProblems(b.problems, req.user.id);
  for (const k of ['title', 'description', 'problems', 'durationMinutes', 'proctored', 'maxWarnings']) if (b[k] !== undefined) a[k] = b[k];
  if (b.closesAt !== undefined) a.closesAt = b.closesAt;
  await a.save();
  res.json({ assessment: recruiterView(a) });
}

export async function remove(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  if (a.candidates.length) throw conflict('Candidates have taken this assessment. It can no longer be deleted.');
  await a.deleteOne();
  res.status(204).end();
}

export async function rotateLink(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  a.token = newToken(); // old link stops working; people who already started keep going via their session
  await a.save();
  res.json({ assessment: recruiterView(a) });
}

/** Results table for the recruiter */
export async function results(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  const ids = a.candidates.map((c) => c.user);
  const [users, scores] = await Promise.all([User.find({ _id: { $in: ids } }).select('username email rating'), scoresFor(a, ids)]);
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  const now = Date.now();
  const total = totalPoints(a);
  const rows = a.candidates.map((c) => {
    const uid = c.user.toString();
    const per = scores[uid] ?? {};
    const score = Math.round(a.problems.reduce((n, p) => n + (per[p.slug]?.score ?? 0), 0) * 100) / 100;
    const end = c.finishedAt ?? (now < c.endsAt.getTime() ? new Date(now) : c.endsAt);
    return {
      user: { id: uid, username: byId[uid]?.username ?? '(deleted)', email: byId[uid]?.email ?? null, rating: byId[uid]?.rating },
      status: candidateStatus(c, now),
      score,
      percent: total ? Math.round((score / total) * 100) : 0,
      solved: a.problems.filter((p) => per[p.slug]?.solved).length,
      problems: per,
      startedAt: c.startedAt,
      finishedAt: c.finishedAt,
      endsAt: c.endsAt,
      timeUsedMs: Math.max(0, end - c.startedAt),
      warnings: c.warnings,
      disqualified: c.disqualified,
    };
  });
  rows.sort((x, y) => y.score - x.score || x.timeUsedMs - y.timeUsedMs);
  res.json({ problems: a.problems, totalPoints: total, rows });
}

/** One candidate's full report: every submission (with code) + the proctoring log */
export async function candidateReport(req, res) {
  const a = await loadOwned(req.params.id, req.user.id);
  const c = a.candidate(req.params.userId);
  if (!c) throw notFound('That person has not taken this assessment');
  const [user, subs, probs] = await Promise.all([
    User.findById(c.user).select('username email rating'),
    Submission.find({ assessmentId: a._id, user: c.user }).sort({ createdAt: 1 }),
    Problem.find({ slug: { $in: a.problems.map((p) => p.slug) } }).select('slug title difficulty'),
  ]);
  const titles = Object.fromEntries(probs.map((p) => [p.slug, p]));
  res.json({
    candidate: {
      user: { id: user?.id, username: user?.username, email: user?.email, rating: user?.rating },
      status: candidateStatus(c),
      startedAt: c.startedAt,
      endsAt: c.endsAt,
      finishedAt: c.finishedAt,
      warnings: c.warnings,
      disqualified: c.disqualified,
      events: c.events,
    },
    problems: a.problems.map((p) => ({ ...p.toObject?.() ?? p, title: titles[p.slug]?.title ?? p.slug, difficulty: titles[p.slug]?.difficulty })),
    submissions: subs.map((s) => ({ ...s.toPublic(), code: s.code, offsetMs: s.createdAt - c.startedAt })),
  });
}

// ------------------------------------------------------------------ candidate (via invite token)
export async function invite(req, res) {
  const a = await loadByToken(req.params.token);
  const uid = req.user?.id;
  const c = a.candidate(uid);
  const status = candidateStatus(c);
  let problems = null;
  if (a.isOwner(uid) || status === 'in_progress') {
    const docs = await Problem.find({ slug: { $in: a.problems.map((p) => p.slug) } }).select('slug title difficulty');
    const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
    const mine = c ? (await scoresFor(a, [c.user]))[uid] ?? {} : {};
    problems = a.problems.map((p, i) => ({
      index: i,
      slug: p.slug,
      title: bySlug[p.slug]?.title ?? '(deleted)',
      difficulty: bySlug[p.slug]?.difficulty,
      points: p.points,
      my: mine[p.slug] ?? null,
    }));
  }
  res.json({
    assessment: {
      title: a.title,
      description: a.description,
      recruiter: a.owner?.username,
      problemCount: a.problems.length,
      totalPoints: totalPoints(a),
      durationMinutes: a.durationMinutes,
      closesAt: a.closesAt,
      open: a.isOpen(),
      proctored: a.proctored,
      maxWarnings: a.maxWarnings,
      isOwner: a.isOwner(uid),
      problems, // only while you're taking it (or to the recruiter)
      me: c
        ? { status, startedAt: c.startedAt, endsAt: c.endsAt, finishedAt: c.finishedAt, warnings: c.warnings, disqualified: c.disqualified }
        : { status: 'not_started' },
      serverNow: Date.now(),
    },
  });
}

export async function start(req, res) {
  const a = await loadByToken(req.params.token);
  const uid = req.user.id;
  if (a.isOwner(uid)) throw badRequest("You created this assessment. Share the link with candidates; you can't take it yourself.");
  if (a.candidate(uid)) return invite(req, res); // already started: never restart the clock
  if (!a.isOpen()) throw badRequest('This assessment is closed');
  const now = Date.now();
  const endsAt = new Date(Math.min(now + a.durationMinutes * 60_000, a.closesAt ? a.closesAt.getTime() : Infinity));
  // atomic "start once": a double click can't create two entries
  await Assessment.updateOne(
    { _id: a._id, 'candidates.user': { $ne: uid } },
    { $push: { candidates: { user: uid, startedAt: new Date(now), endsAt } } },
  );
  return invite(req, res);
}

export async function finish(req, res) {
  const a = await loadByToken(req.params.token);
  const uid = req.user.id;
  const c = a.candidate(uid);
  if (!c) throw badRequest('You have not started this assessment');
  if (!c.finishedAt) {
    await Assessment.updateOne(
      { _id: a._id, candidates: { $elemMatch: { user: uid, finishedAt: null } } },
      { $set: { 'candidates.$.finishedAt': new Date(Math.min(Date.now(), c.endsAt.getTime())) } },
    );
  }
  return invite(req, res);
}

export async function problem(req, res) {
  const a = await loadByToken(req.params.token);
  const uid = req.user.id;
  const entry = a.problems.find((p) => p.slug === req.params.slug);
  if (!entry) throw notFound('Problem not in this assessment');
  const c = a.candidate(uid);
  if (!a.isOwner(uid) && candidateStatus(c) !== 'in_progress') throw forbidden('This assessment is not in progress for you');
  const p = await Problem.findOne({ slug: entry.slug });
  if (!p) throw notFound('This problem was deleted');
  const mine = c ? (await scoresFor(a, [c.user]))[uid]?.[entry.slug] ?? null : null;
  res.json({ problem: p.toPublic(), points: entry.points, my: mine });
}

export async function violation(req, res) {
  const a = await loadByToken(req.params.token);
  const uid = req.user.id;
  if (!a.proctored) throw badRequest('This assessment is not proctored');
  const c = a.candidate(uid);
  if (!c) throw forbidden('Not a candidate');
  const state = async (extra = {}) => {
    const fresh = (await Assessment.findById(a._id).select('candidates')).candidate(uid);
    return { warnings: fresh.warnings ?? 0, maxWarnings: a.maxWarnings, disqualified: !!fresh.disqualified, ...extra };
  };
  if (candidateStatus(c) !== 'in_progress') return res.json(await state({ ignored: true }));
  const { counted } = await applyViolation(Assessment, a._id, 'candidates', uid, req.valid.body.type, a.maxWarnings);
  res.json(await state({ counted }));
}

/** Used by POST /submissions: throws unless this user may submit this problem to this assessment right now */
export async function assertCanSubmit(token, userId, problemSlug) {
  const a = await Assessment.findOne({ token: String(token) });
  if (!a) throw notFound('Assessment not found');
  const entry = a.problems.find((p) => p.slug === problemSlug);
  if (!entry) throw badRequest('That problem is not part of this assessment');
  const c = a.candidate(userId);
  if (!c) throw forbidden('Start the assessment first');
  if (c.disqualified) throw forbidden('You were removed from this assessment after too many proctoring warnings');
  if (c.finishedAt) throw badRequest('You already submitted this assessment');
  if (Date.now() > c.endsAt.getTime() + GRACE_MS) throw badRequest("Time's up for this assessment");
  return { assessment: a, points: entry.points };
}
