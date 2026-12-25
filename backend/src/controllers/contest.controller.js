/**
 * Day 6: user-created contests.
 * Lifecycle: upcoming (owner edits everything) → running (owner may fix wording or extend) → ended (read-only).
 */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Contest } from '../models/Contest.js';
import { Problem } from '../models/Problem.js';
import { User } from '../models/User.js';
import { computeLeaderboard, myScores } from '../services/contestScore.js';
import { makeSlug } from '../utils/slug.js';
import { notifyContestUpdate } from '../services/realtime.js';
import { applyViolation, VIOLATIONS } from '../services/proctoring.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/HttpError.js';
import { parseContestRef, ImportError } from '../services/importer.js';
import { planRemix, remixContests, RemixError } from '../services/remix.js';

const MIN_DURATION = 10 * 60_000;
const MAX_DURATION = 14 * 24 * 3600_000;

const problemsSchema = z
  .array(z.object({ slug: z.string().min(1), points: z.coerce.number().int().min(1).max(1000).default(100) }))
  .min(1, 'Pick at least one problem')
  .max(10, 'At most 10 problems')
  .refine((ps) => new Set(ps.map((p) => p.slug)).size === ps.length, 'A problem is listed twice');

export const contestSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    description: z.string().trim().max(5000).default(''),
    startsAt: z.coerce.date(),
    durationMinutes: z.coerce.number().int().min(10, 'At least 10 minutes').max(14 * 24 * 60, 'At most 14 days'),
    visibility: z.enum(['public', 'private']).default('public'),
    problems: problemsSchema,
    proctored: z.boolean().default(true),
    maxWarnings: z.coerce.number().int().min(1).max(10).default(3),
  })
  .refine((c) => c.startsAt.getTime() > Date.now() - 2 * 60_000, { message: 'Start time is in the past', path: ['startsAt'] });

export const contestUpdateSchema = z.object({
  title: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().max(5000).optional(),
  startsAt: z.coerce.date().optional(),
  durationMinutes: z.coerce.number().int().min(10).max(14 * 24 * 60).optional(),
  visibility: z.enum(['public', 'private']).optional(),
  problems: problemsSchema.optional(),
  proctored: z.boolean().optional(),
  maxWarnings: z.coerce.number().int().min(1).max(10).optional(),
});

// Proctoring (Day 6): shared rules live in services/proctoring.js
export const violationSchema = z.object({ type: z.enum(VIOLATIONS) });

export const listSchema = z.object({ status: z.enum(['running', 'upcoming', 'ended', 'mine']).default('running') });
export const joinSchema = z.object({ code: z.string().max(32).optional() });

const newJoinCode = () => randomBytes(4).toString('hex').toUpperCase();

/** Owner may use public problems and their own (incl. unlisted) challenges. */
async function checkProblems(problems, userId) {
  const docs = await Problem.find({ slug: { $in: problems.map((p) => p.slug) } }).select('slug visibility author');
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  for (const p of problems) {
    const d = bySlug[p.slug];
    if (!d) throw badRequest(`Unknown problem "${p.slug}"`);
    const mine = d.author?.toString() === userId;
    if (d.visibility === 'unlisted' && !mine) throw forbidden(`"${p.slug}" is someone else's unlisted challenge`);
  }
}

async function load(slug, { withCode = false } = {}) {
  const q = Contest.findOne({ slug }).populate('owner', 'username');
  if (withCode) q.select('+joinCode');
  const c = await q;
  if (!c) throw notFound('Contest not found');
  return c;
}

function summary(c, userId) {
  return {
    slug: c.slug,
    title: c.title,
    owner: c.owner?.username ? { id: c.owner._id.toString(), username: c.owner.username } : null,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    status: c.status(),
    visibility: c.visibility,
    proctored: !!c.proctored,
    maxWarnings: c.maxWarnings ?? 3,
    problemCount: c.problems.length,
    participantCount: c.participants.length,
    joined: c.hasJoined(userId),
    isOwner: c.isOwner(userId),
  };
}

export async function createContest(req, res) {
  const b = req.valid.body;
  await checkProblems(b.problems, req.user.id);
  const contest = await Contest.create({
    slug: makeSlug(b.title),
    title: b.title,
    description: b.description,
    owner: req.user.id,
    startsAt: b.startsAt,
    endsAt: new Date(b.startsAt.getTime() + b.durationMinutes * 60_000),
    visibility: b.visibility,
    joinCode: b.visibility === 'private' ? newJoinCode() : undefined,
    problems: b.problems,
    proctored: b.proctored,
    maxWarnings: b.maxWarnings,
  });
  const c = await load(contest.slug, { withCode: true });
  res.status(201).json({ contest: { ...summary(c, req.user.id), joinCode: c.joinCode ?? null } });
}

export async function listContests(req, res) {
  const { status } = req.valid.query;
  const now = new Date();
  const uid = req.user?.id;
  let filter;
  let sort;
  if (status === 'mine') {
    if (!uid) return res.json({ contests: [] });
    filter = { $or: [{ owner: uid }, { 'participants.user': uid }] };
    sort = { startsAt: -1 };
  } else {
    filter = {
      visibility: 'public',
      ...(status === 'running' && { startsAt: { $lte: now }, endsAt: { $gt: now } }),
      ...(status === 'upcoming' && { startsAt: { $gt: now } }),
      ...(status === 'ended' && { endsAt: { $lte: now } }),
    };
    sort = status === 'upcoming' ? { startsAt: 1 } : status === 'running' ? { endsAt: 1 } : { endsAt: -1 };
  }
  const contests = await Contest.find(filter).sort(sort).limit(50).populate('owner', 'username');
  res.json({ contests: contests.map((c) => summary(c, uid)) });
}

export async function getContest(req, res) {
  const uid = req.user?.id;
  const c = await load(req.params.slug, { withCode: true });
  const visible = c.canSeeProblems(uid);
  let problems = null;
  if (visible) {
    const docs = await Problem.find({ slug: { $in: c.problems.map((p) => p.slug) } }).select('slug title difficulty');
    const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
    const mine = uid && c.hasJoined(uid) ? await myScores(c, uid) : {};
    problems = c.problems.map((p, i) => ({
      index: i,
      slug: p.slug,
      title: bySlug[p.slug]?.title ?? '(deleted)',
      difficulty: bySlug[p.slug]?.difficulty ?? null,
      points: p.points,
      my: mine[p.slug] ?? null,
    }));
  }
  res.json({
    contest: {
      ...summary(c, uid),
      description: c.description,
      problems, // null until revealed
      totalPoints: c.problems.reduce((n, p) => n + p.points, 0),
      joinCode: c.isOwner(uid) ? c.joinCode ?? null : undefined,
      me: c.hasJoined(uid)
        ? (({ warnings = 0, disqualified = false }) => ({ warnings, disqualified }))(c.participant(uid))
        : null,
      serverNow: Date.now(), // lets the client correct clock skew in countdowns
    },
  });
}

export async function updateContest(req, res) {
  const c = await load(req.params.slug);
  if (!c.isOwner(req.user.id)) throw forbidden('Only the owner can edit this contest');
  const b = req.valid.body;
  const status = c.status();
  if (status === 'ended') throw conflict('This contest has ended');

  if (status === 'running') {
    // Mid-contest: only wording changes and extending the end time are fair
    if (b.problems || b.startsAt || b.visibility || b.proctored !== undefined || b.maxWarnings !== undefined) {
      throw conflict('The contest is running. Only the title, description and end time can change.');
    }
    if (b.durationMinutes) {
      const newEnd = c.startsAt.getTime() + b.durationMinutes * 60_000;
      if (newEnd < c.endsAt.getTime()) throw conflict('A running contest can be extended, not shortened');
      c.endsAt = new Date(newEnd);
    }
  } else {
    if (b.problems) {
      await checkProblems(b.problems, req.user.id);
      c.problems = b.problems;
    }
    const startsAt = b.startsAt ?? c.startsAt;
    if (b.startsAt && b.startsAt.getTime() < Date.now() - 2 * 60_000) throw badRequest('Start time is in the past');
    const duration = b.durationMinutes ? b.durationMinutes * 60_000 : c.endsAt - c.startsAt;
    c.startsAt = startsAt;
    c.endsAt = new Date(startsAt.getTime() + duration);
    if (b.proctored !== undefined) c.proctored = b.proctored;
    if (b.maxWarnings !== undefined) c.maxWarnings = b.maxWarnings;
    if (b.visibility && b.visibility !== c.visibility) {
      c.visibility = b.visibility;
      c.joinCode = b.visibility === 'private' ? newJoinCode() : undefined;
    }
  }
  if (b.title) c.title = b.title;
  if (b.description !== undefined) c.description = b.description;
  const dur = c.endsAt - c.startsAt;
  if (dur < MIN_DURATION || dur > MAX_DURATION) throw badRequest('Duration must be between 10 minutes and 14 days');
  await c.save();
  const fresh = await load(c.slug, { withCode: true });
  res.json({ contest: { ...summary(fresh, req.user.id), joinCode: fresh.joinCode ?? null } });
}

export async function deleteContest(req, res) {
  const c = await load(req.params.slug);
  if (!c.isOwner(req.user.id)) throw forbidden('Only the owner can delete this contest');
  if (c.status() !== 'upcoming' && c.participants.length) throw conflict('A contest with participants can only be deleted before it starts');
  await c.deleteOne();
  res.status(204).end();
}

export async function joinContest(req, res) {
  const c = await load(req.params.slug, { withCode: true });
  const uid = req.user.id;
  if (c.isOwner(uid)) throw badRequest('You own this contest. Owners can see everything but are not ranked.');
  if (c.status() === 'ended') throw badRequest('This contest has ended');
  if (c.isDisqualified(uid)) throw forbidden('You were removed from this contest after too many proctoring warnings');
  if (c.hasJoined(uid)) return res.json({ joined: true });
  if (c.visibility === 'private' && (req.valid.body.code ?? '').trim().toUpperCase() !== c.joinCode) {
    throw forbidden('Wrong or missing join code');
  }
  await Contest.updateOne({ _id: c._id, 'participants.user': { $ne: uid } }, { $push: { participants: { user: uid } } });
  res.json({ joined: true });
}

export async function leaderboard(req, res) {
  const uid = req.user?.id;
  const c = await load(req.params.slug);
  if (c.status() === 'upcoming' && !c.isOwner(uid)) return res.json({ rows: [], problems: [] });
  const rows = await computeLeaderboard(c);
  const isOwner = c.isOwner(uid);
  const byUser = Object.fromEntries(c.participants.map((p) => [p.user.toString(), p]));
  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } }).select('username rating');
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  res.json({
    status: c.status(),
    problems: c.canSeeProblems(uid) ? c.problems.map((p) => ({ slug: p.slug, points: p.points })) : [],
    rows: rows.map((r) => ({
      rank: r.disqualified ? null : r.rank,
      disqualified: !!r.disqualified,
      // the host sees how many warnings each participant got
      warnings: isOwner ? byUser[r.userId]?.warnings ?? 0 : undefined,
      events: isOwner ? byUser[r.userId]?.events?.slice(-10) : undefined,
      user: { id: r.userId, username: byId[r.userId]?.username ?? '(deleted)', rating: byId[r.userId]?.rating },
      score: r.score,
      solved: r.solved,
      timeMs: r.lastImprovementMs,
      problems: c.canSeeProblems(uid) ? r.problems : undefined,
    })),
  });
}

/**
 * POST /contests/:slug/violations: the browser reports a proctoring event (Day 6).
 * Counted events within PROCTOR_DEDUPE_MS of the previous one are merged (Esc fires fullscreenchange + blur + visibilitychange).
 * At maxWarnings the participant is disqualified: no more submissions, no rejoin, ranked last as DQ.
 */
export async function reportViolation(req, res) {
  const uid = req.user.id;
  const { type } = req.valid.body;
  const c = await load(req.params.slug);
  if (!c.proctored) throw badRequest('This contest is not proctored');
  if (!c.participant(uid)) throw forbidden('Not a participant');
  const max = c.maxWarnings ?? 3;

  const readState = async (extra = {}) => {
    const fresh = await Contest.findById(c._id).select('participants');
    const p = fresh.participant(uid);
    return { warnings: p.warnings ?? 0, maxWarnings: max, disqualified: !!p.disqualified, ...extra };
  };
  if (c.status() !== 'running' || c.isDisqualified(uid)) return res.json(await readState({ ignored: true }));

  const { counted, disqualifiedNow } = await applyViolation(Contest, c._id, 'participants', uid, type, max);
  if (disqualifiedNow) notifyContestUpdate(c.slug);
  res.json(await readState({ counted }));
}

/** One contest problem (statement), gated by contest rules */
export async function contestProblem(req, res) {
  const uid = req.user?.id;
  const c = await load(req.params.slug);
  const entry = c.problems.find((p) => p.slug === req.params.problemSlug);
  if (!entry) throw notFound('Problem not in this contest');
  if (!c.canSeeProblems(uid)) {
    throw forbidden(c.status() === 'upcoming' ? 'Problems are revealed when the contest starts' : 'Join the contest to see its problems');
  }
  const problem = await Problem.findOne({ slug: entry.slug }).populate('author', 'username');
  if (!problem) throw notFound('This problem was deleted');
  const mine = uid && c.hasJoined(uid) ? (await myScores(c, uid))[entry.slug] ?? null : null;
  res.json({ problem: problem.toPublic(), points: entry.points, my: mine });
}

// ---------------------------------------------------------------- remix LeetCode contests
const contestList = z
  .array(z.string().trim().min(1).max(200))
  .min(2, 'Give at least 2 contests')
  .max(4, 'At most 4 contests')
  .transform((list, ctx) => {
    const refs = list.map(parseContestRef);
    const bad = list.find((_, i) => !refs[i]);
    if (bad) {
      ctx.addIssue({
        code: 'custom',
        message: `"${bad}" is not a contest we know. Use e.g. weekly-contest-400, codeforces.com/contest/2000 or START150D (or their links).`,
      });
    }
    const seen = new Set();
    return refs.filter((r) => r && !seen.has(r.key) && seen.add(r.key));
  })
  .refine((s) => s.length >= 2, 'Give at least 2 different contests');

const slugish = z.string().regex(/^[a-z0-9-]{1,120}$/);
const ccCode = z.string().regex(/^[A-Z0-9_]{1,30}$/);
// A picked question, sent back by the editor after planning (ids are validated: the server builds every URL itself)
const pick = z.discriminatedUnion('site', [
  z.object({ site: z.literal('leetcode'), ref: z.object({ titleSlug: slugish }) }),
  z.object({ site: z.literal('codechef'), ref: z.object({ contest: ccCode, code: ccCode }) }),
  z.object({
    site: z.literal('codeforces'),
    ref: z.object({ contestId: z.coerce.number().int().positive().max(99999), index: z.string().regex(/^[A-Z][0-9]?$/) }),
    statement: z.string().max(20_000).optional(),
  }),
]).and(
  z.object({
    title: z.string().trim().min(1).max(200),
    difficulty: z.enum(['easy', 'medium', 'hard']),
    contest: z.string().trim().max(100),
  }),
);
const pickUrl = (q) =>
  q.site === 'leetcode'
    ? `https://leetcode.com/problems/${q.ref.titleSlug}/`
    : q.site === 'codechef'
      ? `https://www.codechef.com/problems/${q.ref.code}`
      : `https://codeforces.com/contest/${q.ref.contestId}/problem/${q.ref.index}`;

export const remixPlanSchema = z.object({
  contests: contestList,
  count: z.coerce.number().int().min(2).max(8).default(4),
});

export const remixSchema = remixPlanSchema.extend({
  picks: z
    .array(pick)
    .min(1)
    .max(60)
    .transform((list) => list.map((q) => ({ ...q, url: pickUrl(q), needsStatement: q.site === 'codeforces' })))
    .optional(),
  poolSize: z.coerce.number().int().min(1).max(500).optional(),
});

/** POST /contests/remix/plan: the random picks (and backups) across the contests, before anything is built */
export async function planContestRemix(req, res) {
  const { contests, count } = req.valid.body;
  try {
    res.json(await planRemix({ contests, count }));
  } catch (e) {
    if (e instanceof ImportError || e instanceof RemixError) throw badRequest(e.message);
    throw e;
  }
}

/**
 * POST /contests/remix: builds new problems from random questions of 2–4 LeetCode / Codeforces / CodeChef contests
 * (renamed and reworded by AI, tests built by our judge). They're saved as the host's unlisted challenges; the editor adds them to the contest.
 */
export async function remixContest(req, res) {
  const { contests, count, picks, poolSize } = req.valid.body;
  try {
    const out = await remixContests({ contests, count, picks, poolSize, userId: req.user.id });
    if (!out.problems.length) throw badRequest(`No problem could be built. ${out.failed[0]?.reason ?? ''}`.trim());
    res.status(201).json(out);
  } catch (e) {
    if (e instanceof ImportError || e instanceof RemixError) throw badRequest(e.message);
    throw e;
  }
}
