/**
 * Day 6: user-created contests.
 * Lifecycle: upcoming (owner edits everything) → running (owner may fix wording or extend) → ended (read-only).
 */
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Contest } from '../models/Contest.js';
import { Problem } from '../models/Problem.js';
import { User } from '../models/User.js';
import { computeLeaderboard, myScores } from '../services/contestScore.js';
import { pendingInContest } from '../services/submissionQueue.js';
import { makeSlug } from '../utils/slug.js';
import { notifyContestUpdate } from '../services/realtime.js';
import { applyViolation, AWAY_TYPES, VIOLATIONS } from '../services/proctoring.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/HttpError.js';
import { parseContestRef, ImportError } from '../services/importer.js';
import { planRemix, remixContests, RemixError } from '../services/remix.js';
import { Submission } from '../models/Submission.js';
import { DryRunAttempt } from '../models/DryRunAttempt.js';
import {
  DRY_RUN_DEFAULTS, SMALL_INPUT, SMALL_OUTPUT, DryRunError, assertEnoughInputs, attemptView, inputsNeeded,
  outputsMatch, pickInputs, poolInfo, resolveHostInputs, shareFor,
} from '../services/dryRun.js';

const MIN_DURATION = 10 * 60_000;
const MAX_DURATION = 14 * 24 * 3600_000;

const problemsSchema = z
  .array(z.object({ slug: z.string().min(1), points: z.coerce.number().int().min(1).max(1000).default(100) }))
  .min(1, 'Pick at least one problem')
  .max(10, 'At most 10 problems')
  .refine((ps) => new Set(ps.map((p) => p.slug)).size === ps.length, 'A problem is listed twice');

// Dry Run (contests only): settings are locked once the contest starts
const dryRunSchema = z.object({
  enabled: z.boolean().default(false),
  codeShare: z.coerce.number().int().min(50, 'Code share is 50–90%').max(90, 'Code share is 50–90%').default(80),
  // 0 = no timer (the Dry Run can last until the contest ends)
  timerSec: z.coerce.number().int().refine((v) => v === 0 || (v >= 30 && v <= 600), 'Timer is 30–600 seconds, or no timer').default(90),
  wrongRule: z.enum(['one_attempt', 'retry', 'unlimited']).default('one_attempt'),
});
const trimEnd = (s) => s.replace(/\s+$/, '');
const dryRunInputsSchema = z
  .array(
    z.object({
      slug: z.string().min(1),
      input: z.string().transform(trimEnd).pipe(z.string().min(1, 'An input is empty').max(SMALL_INPUT, `Inputs are at most ${SMALL_INPUT} characters`)),
      output: z.string().transform(trimEnd).pipe(z.string().max(SMALL_OUTPUT, `Outputs are at most ${SMALL_OUTPUT} characters`)).optional(),
    }),
  )
  .max(60, 'At most 60 Dry Run inputs');

// seconds away from the contest tab before removal: 0 = off, else 5–600
const awaySchema = z.coerce.number().int().refine((v) => v === 0 || (v >= 5 && v <= 600), 'Away limit is 5–600 seconds, or 0 for off');

// moderators are given by username; at most 10
const moderatorsSchema = z.array(z.string().trim().min(1).max(20)).max(10, 'At most 10 moderators');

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
    maxAwaySec: awaySchema.default(0),
    dryRun: dryRunSchema.optional(),
    dryRunInputs: dryRunInputsSchema.default([]),
    moderators: moderatorsSchema.optional(),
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
  maxAwaySec: awaySchema.optional(),
  dryRun: dryRunSchema.optional(),
  dryRunInputs: dryRunInputsSchema.optional(),
  moderators: moderatorsSchema.optional(),
});
export const dryRunCountsSchema = z.object({
  slugs: z.string().max(2000).transform((s) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))].slice(0, 10)),
});
export const dryRunAnswerSchema = z.object({ slot: z.coerce.number().int().min(0).max(1), answer: z.string().max(2000) });

// Proctoring (Day 6): shared rules live in services/proctoring.js
// 'back': the participant is looking at the contest tab again (stops the away clock)
export const violationSchema = z.object({ type: z.enum([...VIOLATIONS, 'back']) });

export const listSchema = z.object({ status: z.enum(['running', 'upcoming', 'ended', 'mine']).default('running') });
export const joinSchema = z.object({ code: z.string().max(32).optional() });

const newJoinCode = () => randomBytes(4).toString('hex').toUpperCase();

/** A contest's Dry Run settings with defaults (older contests have none) */
export const dryRunOf = (c) => ({ ...DRY_RUN_DEFAULTS, ...(c.dryRun?.toObject?.() ?? c.dryRun ?? {}) });

/**
 * Checks and prepares the host's Dry Run inputs: only for problems in the contest, expected outputs worked out on the
 * server, and enough inputs per problem. When Dry Run is off, the inputs are kept as typed (nothing to check).
 */
async function prepareDryRun(problems, dryRun, hostInputs) {
  const slugs = new Set(problems.map((p) => p.slug));
  const mine = hostInputs.filter((h) => slugs.has(h.slug));
  if (!dryRun.enabled) return mine;
  try {
    const resolved = await resolveHostInputs(mine);
    await assertEnoughInputs(problems, resolved, dryRun.wrongRule);
    return resolved;
  } catch (e) {
    if (e instanceof DryRunError) throw badRequest(e.message);
    throw e;
  }
}

/**
 * Contests may use public problems and unlisted challenges written by the owner or by whoever is editing
 * (a moderator), plus anything already in the contest.
 */
async function checkProblems(problems, userId, { ownerId, existing = [] } = {}) {
  const docs = await Problem.find({ slug: { $in: problems.map((p) => p.slug) } }).select('slug visibility author');
  const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
  for (const p of problems) {
    const d = bySlug[p.slug];
    if (!d) throw badRequest(`Unknown problem "${p.slug}"`);
    const author = d.author?.toString();
    const mine = author === userId || (ownerId && author === ownerId) || existing.includes(d.slug);
    if (d.visibility === 'unlisted' && !mine) throw forbidden(`"${p.slug}" is someone else's unlisted challenge`);
  }
}

async function load(slug, { withCode = false } = {}) {
  const q = Contest.findOne({ slug }).populate('owner', 'username').populate('moderators', 'username');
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
    maxAwaySec: c.maxAwaySec ?? 0,
    problemCount: c.problems.length,
    participantCount: c.participants.length,
    joined: c.hasJoined(userId),
    isOwner: c.isOwner(userId),
    isModerator: c.isModerator(userId),
    canManage: c.canManage(userId),
    // the host team sees who the moderators are
    moderators: c.canManage(userId) ? (c.moderators ?? []).map((m) => ({ id: (m._id ?? m).toString(), username: m.username ?? null })) : undefined,
  };
}

/** Usernames → user ids for the moderator list (not the owner, not anyone taking part) */
async function resolveModerators(usernames, c, ownerId) {
  const unique = [...new Map(usernames.map((u) => [u.toLowerCase(), u])).values()];
  const users = await User.find({ username: { $in: unique } }).collation({ locale: 'en', strength: 2 }).select('username');
  const byName = new Map(users.map((u) => [u.username.toLowerCase(), u]));
  const missing = unique.filter((u) => !byName.has(u.toLowerCase()));
  if (missing.length) throw badRequest(`No user called ${missing.map((m) => `"${m}"`).join(', ')}`);
  const ids = [];
  for (const u of byName.values()) {
    if (u.id === ownerId) throw badRequest("You're the host already, so you can't be a moderator too");
    if (c?.hasJoined(u.id)) throw badRequest(`${u.username} has joined this contest as a participant, so they can't moderate it`);
    ids.push(u._id);
  }
  return ids;
}

export async function createContest(req, res) {
  const b = req.valid.body;
  await checkProblems(b.problems, req.user.id);
  const moderators = b.moderators?.length ? await resolveModerators(b.moderators, null, req.user.id) : [];
  const dryRun = { ...DRY_RUN_DEFAULTS, ...b.dryRun };
  const dryRunInputs = await prepareDryRun(b.problems, dryRun, b.dryRunInputs);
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
    maxAwaySec: b.maxAwaySec,
    dryRun,
    dryRunInputs,
    moderators,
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
    filter = { $or: [{ owner: uid }, { moderators: uid }, { 'participants.user': uid }] };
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
  const contests = await Contest.find(filter).sort(sort).limit(50).populate('owner', 'username').populate('moderators', 'username');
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
      joinCode: c.canManage(uid) ? c.joinCode ?? null : undefined,
      dryRun: dryRunOf(c),
      // the host's own Dry Run inputs: only ever sent to the host
      dryRunInputs: c.canManage(uid)
        ? ((await Contest.findById(c._id).select('+dryRunInputs')).dryRunInputs ?? []).map(({ slug, input, output }) => ({ slug, input, output }))
        : undefined,
      me: c.hasJoined(uid)
        ? (({ warnings = 0, disqualified = false, removedFor = null, finishedAt = null, reinstatedAt = null }) => ({ warnings, disqualified, removedFor, finishedAt, reinstatedAt }))(c.participant(uid))
        : null,
      serverNow: Date.now(), // lets the client correct clock skew in countdowns
    },
  });
}

export async function updateContest(req, res) {
  const c = await load(req.params.slug);
  if (!c.canManage(req.user.id)) throw forbidden('Only the host and moderators can edit this contest');
  const b = req.valid.body;
  const status = c.status();
  if (status === 'ended') throw conflict('This contest has ended');
  const ownerId = (c.owner?._id ?? c.owner).toString();
  if (b.moderators) {
    if (!c.isOwner(req.user.id)) throw forbidden('Only the host can change the moderators');
    c.moderators = await resolveModerators(b.moderators, c, ownerId);
  }

  if (status === 'running') {
    // Mid-contest: only wording changes and extending the end time are fair
    if (b.dryRun || b.dryRunInputs) throw conflict('Dry Run settings are locked once the contest starts');
    if (b.problems || b.startsAt || b.visibility || b.proctored !== undefined || b.maxWarnings !== undefined || b.maxAwaySec !== undefined) {
      throw conflict('The contest is running. Only the title, description and end time can change.');
    }
    if (b.durationMinutes) {
      const newEnd = c.startsAt.getTime() + b.durationMinutes * 60_000;
      if (newEnd < c.endsAt.getTime()) throw conflict('A running contest can be extended, not shortened');
      c.endsAt = new Date(newEnd);
    }
  } else {
    if (b.problems) {
      await checkProblems(b.problems, req.user.id, { ownerId, existing: c.problems.map((p) => p.slug) });
      c.problems = b.problems;
    }
    const startsAt = b.startsAt ?? c.startsAt;
    if (b.startsAt && b.startsAt.getTime() < Date.now() - 2 * 60_000) throw badRequest('Start time is in the past');
    const duration = b.durationMinutes ? b.durationMinutes * 60_000 : c.endsAt - c.startsAt;
    c.startsAt = startsAt;
    c.endsAt = new Date(startsAt.getTime() + duration);
    if (b.proctored !== undefined) c.proctored = b.proctored;
    if (b.maxWarnings !== undefined) c.maxWarnings = b.maxWarnings;
    if (b.maxAwaySec !== undefined) c.maxAwaySec = b.maxAwaySec;
    if (b.problems || b.dryRun || b.dryRunInputs) {
      const dryRun = { ...dryRunOf(c), ...b.dryRun };
      const current = (await Contest.findById(c._id).select('+dryRunInputs')).dryRunInputs ?? [];
      c.dryRunInputs = await prepareDryRun(c.problems, dryRun, b.dryRunInputs ?? current.map((h) => h.toObject?.() ?? h));
      c.dryRun = dryRun;
    }
    if (b.visibility && b.visibility !== c.visibility) {
      c.visibility = b.visibility;
      c.joinCode = b.visibility === 'private' ? newJoinCode() : undefined;
    }
  }
  if (b.title) c.title = b.title;
  if (b.description !== undefined) c.description = b.description;
  const dur = c.endsAt - c.startsAt;
  if (dur < MIN_DURATION || dur > MAX_DURATION) throw badRequest('Duration must be between 10 minutes and 14 days');
  const timesChanged = c.isModified('endsAt') || c.isModified('startsAt');
  await c.save();
  if (timesChanged) notifyContestUpdate(c.slug); // open contest pages pick up the new end time right away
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
  if (c.isModerator(uid)) throw badRequest("You're a moderator of this contest, so you can't take part in it.");
  if (c.status() === 'ended') throw badRequest('This contest has ended');
  if (c.isDisqualified(uid)) throw forbidden(removedMessage(c, uid));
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
  if (c.status() === 'upcoming' && !c.canManage(uid)) return res.json({ rows: [], problems: [] });
  const [rows, judging] = await Promise.all([computeLeaderboard(c), pendingInContest(c.slug)]);
  const isOwner = c.canManage(uid); // host view: the owner and moderators
  const byUser = Object.fromEntries(c.participants.map((p) => [p.user.toString(), p]));
  const users = await User.find({ _id: { $in: rows.map((r) => r.userId) } }).select('username rating');
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  res.json({
    status: c.status(),
    judging, // submissions still waiting to be judged; after the end, results are final when this is 0
    problems: c.canSeeProblems(uid) ? c.problems.map((p) => ({ slug: p.slug, points: p.points })) : [],
    rows: rows.map((r) => ({
      rank: r.disqualified ? null : r.rank,
      disqualified: !!r.disqualified,
      // the host sees how many warnings each participant got
      warnings: isOwner ? byUser[r.userId]?.warnings ?? 0 : undefined,
      removedFor: isOwner ? byUser[r.userId]?.removedFor ?? null : undefined,
      finished: !!byUser[r.userId]?.finishedAt,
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
  const awayLimit = (c.maxAwaySec ?? 0) * 1000;

  const readState = async (extra = {}) => {
    const fresh = await Contest.findById(c._id).select('participants');
    const p = fresh.participant(uid);
    return { warnings: p.warnings ?? 0, maxWarnings: max, disqualified: !!p.disqualified, removedFor: p.removedFor ?? null, ...extra };
  };
  const p = c.participant(uid);
  if (c.status() !== 'running' || c.isDisqualified(uid) || p.finishedAt) return res.json(await readState({ ignored: true }));
  const now = new Date();

  if (type === 'back') {
    // stop the away clock; away longer than the host's limit removes them
    if (!awayLimit || !p.awaySince) return res.json(await readState({ counted: false }));
    const awayMs = now - p.awaySince;
    const tooLong = awayMs > awayLimit;
    const r = await Contest.updateOne(
      { _id: c._id, participants: { $elemMatch: { user: uid, awaySince: p.awaySince, disqualified: { $ne: true } } } },
      {
        $set: {
          'participants.$.awaySince': null,
          ...(tooLong && { 'participants.$.disqualified': true, 'participants.$.disqualifiedAt': now, 'participants.$.removedFor': 'away' }),
        },
      },
    );
    if (tooLong && r.modifiedCount) notifyContestUpdate(c.slug);
    return res.json(await readState({ counted: false, awayMs }));
  }

  const { counted, disqualifiedNow } = await applyViolation(Contest, c._id, 'participants', uid, type, max);
  // start the away clock (only if it isn't already running)
  if (awayLimit && AWAY_TYPES.has(type) && !disqualifiedNow) {
    await Contest.updateOne(
      { _id: c._id, participants: { $elemMatch: { user: uid, awaySince: null, disqualified: { $ne: true } } } },
      { $set: { 'participants.$.awaySince': now } },
    );
  }
  if (disqualifiedNow) notifyContestUpdate(c.slug);
  res.json(await readState({ counted }));
}

/** POST /contests/:slug/finish: "Submit and leave". The score so far is final; no more submissions or Dry Runs. */
export async function finishContest(req, res) {
  const uid = req.user.id;
  const c = await load(req.params.slug);
  if (c.canManage(uid)) throw badRequest("You're on the host team: there's nothing to submit");
  if (!c.hasJoined(uid)) throw forbidden('Join the contest first');
  if (c.status() !== 'running') throw badRequest(c.status() === 'upcoming' ? 'The contest has not started yet' : 'The contest has ended');
  if (c.isDisqualified(uid)) throw forbidden(removedMessage(c, uid));
  const now = new Date();
  await Contest.updateOne(
    { _id: c._id, participants: { $elemMatch: { user: uid, finishedAt: null } } },
    { $set: { 'participants.$.finishedAt': now, 'participants.$.awaySince': null } },
  );
  // a Dry Run still open ends now, keeping what was earned
  await DryRunAttempt.updateMany({ contestSlug: c.slug, user: uid, finishedAt: null }, { $set: { finishedAt: now, finishReason: 'skipped' } });
  notifyContestUpdate(c.slug);
  const fresh = await load(c.slug);
  const my = await myScores(fresh, uid);
  res.json({ finishedAt: fresh.participant(uid).finishedAt, score: Object.values(my).reduce((n, s) => n + (s?.score ?? 0), 0) });
}

export const reinstateSchema = z.object({ warnings: z.coerce.number().int().min(0) });

/**
 * POST /contests/:slug/participants/:userId/reinstate { warnings } (host only): let a removed participant back in,
 * with as many warnings as the host chooses (fewer than the limit, so they aren't removed again at once).
 */
export async function reinstateParticipant(req, res) {
  const c = await load(req.params.slug);
  if (!c.canManage(req.user.id)) throw forbidden('Only the host and moderators can let participants back in');
  if (c.status() === 'ended') throw badRequest('The contest has ended');
  const uid = req.params.userId;
  const p = mongoose.isValidObjectId(uid) ? c.participant(uid) : null;
  if (!p) throw notFound('That person is not in this contest');
  if (!p.disqualified) throw conflict("That participant isn't removed");
  const max = c.maxWarnings ?? 3;
  const { warnings } = req.valid.body;
  if (warnings >= max) throw badRequest(`Choose fewer than ${max} warnings, or they'd be removed again straight away`);
  const now = new Date();
  await Contest.updateOne(
    { _id: c._id, participants: { $elemMatch: { user: uid, disqualified: true } } },
    {
      $set: {
        'participants.$.disqualified': false,
        'participants.$.disqualifiedAt': null,
        'participants.$.removedFor': null,
        'participants.$.awaySince': null,
        'participants.$.lastViolationAt': null,
        'participants.$.warnings': warnings,
        'participants.$.reinstatedAt': now,
      },
      $push: { 'participants.$.events': { $each: [{ type: 'reinstated', at: now, counted: false }], $slice: -50 } },
    },
  );
  notifyContestUpdate(c.slug);
  res.json({ reinstated: true, warnings, maxWarnings: max });
}

/** Why someone can't take part any more */
export function removedMessage(c, uid) {
  return c.participant(uid)?.removedFor === 'away'
    ? `You were removed from this contest for leaving its tab for more than ${c.maxAwaySec} seconds`
    : 'You were removed from this contest after too many proctoring warnings';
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
  res.json({ problem: problem.toPublic(), points: entry.points, my: mine, dryRun: dryRunOf(c) });
}

// ---------------------------------------------------------------- Dry Run
/** GET /contests/dry-run/counts?slugs=a,b: small hidden tests per problem (for the contest editor) */
export async function dryRunCounts(req, res) {
  const info = await poolInfo(req.valid.query.slugs);
  res.json({ counts: info, limits: { input: SMALL_INPUT, output: SMALL_OUTPUT } });
}

/** The contest, problem entry and whether this user may take part in its Dry Run right now */
async function dryRunContext(req, { forStart = false } = {}) {
  const uid = req.user.id;
  const c = await load(req.params.slug);
  const entry = c.problems.find((p) => p.slug === req.params.problemSlug);
  if (!entry) throw notFound('Problem not in this contest');
  const settings = dryRunOf(c);
  if (!settings.enabled) throw badRequest('This contest has no Dry Run');
  if (forStart) {
    if (c.canManage(uid)) throw forbidden('The host team cannot take part');
    if (c.status() !== 'running') throw badRequest(c.status() === 'upcoming' ? 'The contest has not started yet' : 'The contest has ended');
    if (!c.hasJoined(uid)) throw forbidden('Join the contest first');
    if (c.isDisqualified(uid)) throw forbidden(removedMessage(c, uid));
    if (c.participant(uid)?.finishedAt) throw forbidden('You finished this contest. Your score is final.');
  }
  return { c, entry, settings, uid };
}

const hasPassedAll = (c, uid, problemSlug) =>
  Submission.exists({ contestSlug: c.slug, user: uid, problemSlug, verdict: 'AC', createdAt: { $gte: c.startsAt, $lte: c.endsAt } });

const view = (c, a) => attemptView(a, { revealExpected: c.status() === 'ended' });

/** GET /contests/:slug/problems/:problemSlug/dry-run: settings, whether it is unlocked, and the attempt (no answers) */
export async function getDryRun(req, res) {
  const { c, settings, uid } = await dryRunContext(req);
  const attempt = await DryRunAttempt.findOne({ contestSlug: c.slug, user: uid, problemSlug: req.params.problemSlug });
  res.json({
    settings,
    unlocked: !!(await hasPassedAll(c, uid, req.params.problemSlug)),
    attempt: view(c, attempt),
    serverNow: Date.now(),
  });
}

/** POST .../dry-run/start: picks the inputs and starts the timer on the server. Calling it again returns the same attempt. */
export async function startDryRun(req, res) {
  const { c, settings, uid } = await dryRunContext(req, { forStart: true });
  const problemSlug = req.params.problemSlug;
  const key = { contestSlug: c.slug, user: uid, problemSlug };
  const existing = await DryRunAttempt.findOne(key);
  if (existing) return res.json({ attempt: view(c, existing), serverNow: Date.now() });
  if (!(await hasPassedAll(c, uid, problemSlug))) throw badRequest('Pass all the tests first to unlock the Dry Run');

  const problem = await Problem.findOne({ slug: problemSlug }).select('+hiddenTests +dryRunPool samples');
  if (!problem) throw notFound('This problem was deleted');
  const hostInputs = ((await Contest.findById(c._id).select('+dryRunInputs')).dryRunInputs ?? []).filter((h) => h.slug === problemSlug);
  const picked = pickInputs({ hostInputs, problem, count: inputsNeeded(settings.wrongRule) });
  if (picked.length < 2) throw conflict('This problem has no Dry Run inputs. Ask the host.');
  const now = Date.now();
  try {
    const attempt = await DryRunAttempt.create({
      ...key,
      codeShare: settings.codeShare,
      wrongRule: settings.wrongRule,
      noTimer: !settings.timerSec,
      startedAt: new Date(now),
      deadline: new Date(settings.timerSec ? Math.min(now + settings.timerSec * 1000, c.endsAt.getTime()) : c.endsAt.getTime()),
      slots: [0, 1].map((i) => ({
        input: picked[i].input,
        expected: picked[i].expected,
        retryInput: settings.wrongRule === 'retry' ? picked[2 + i]?.input : undefined,
        retryExpected: settings.wrongRule === 'retry' ? picked[2 + i]?.expected : undefined,
      })),
    });
    res.status(201).json({ attempt: view(c, attempt), serverNow: Date.now() });
  } catch (e) {
    if (e.code !== 11000) throw e;
    // a second tab started it at the same moment: everyone gets the same attempt
    res.json({ attempt: view(c, await DryRunAttempt.findOne(key)), serverNow: Date.now() });
  }
}

const DONE = new Set(['correct', 'wrong', 'retry_correct', 'retry_wrong']);

/** POST .../dry-run/answer { slot, answer }: checked on the server; each answer is recorded once (atomic update) */
export async function answerDryRun(req, res) {
  const { c, uid } = await dryRunContext(req, { forStart: true });
  const { slot, answer } = req.valid.body;
  const key = { contestSlug: c.slug, user: uid, problemSlug: req.params.problemSlug };
  const attempt = await DryRunAttempt.findOne(key);
  if (!attempt) throw notFound('Start the Dry Run first');
  const now = new Date();
  if (!attempt.isRunning(now.getTime())) throw conflict(attempt.finishedAt ? 'This Dry Run is finished' : 'Time is up');
  const s = attempt.slots[slot];
  let next;
  let gain = 0;
  let correct;
  const set = {};
  if (s.state === 'pending') {
    correct = outputsMatch(answer, s.expected);
    // unlimited rule: a wrong answer leaves the slot pending on the same input, for another try
    next = correct ? 'correct' : attempt.wrongRule === 'unlimited' ? 'pending' : attempt.wrongRule === 'retry' && s.retryInput ? 'retry' : 'wrong';
    if (correct) gain = shareFor(attempt.codeShare, false);
    set[`slots.${slot}.answer`] = answer;
  } else if (s.state === 'retry') {
    correct = outputsMatch(answer, s.retryExpected);
    next = correct ? 'retry_correct' : 'retry_wrong';
    if (correct) gain = shareFor(attempt.codeShare, true);
    set[`slots.${slot}.retryAnswer`] = answer;
  } else {
    throw conflict('That input is already answered');
  }
  Object.assign(set, { [`slots.${slot}.state`]: next }, next !== 'pending' && { [`slots.${slot}.answeredAt`]: now }, gain && { lastCorrectAt: now });
  // the state filter makes a double click (or a second tab) a no-op: points can never be given twice
  const updated = await DryRunAttempt.findOneAndUpdate(
    { _id: attempt._id, [`slots.${slot}.state`]: s.state, finishedAt: null, deadline: { $gt: now } },
    { $set: set, $inc: { earnedPct: gain, ...(next === 'pending' && { [`slots.${slot}.wrongTries`]: 1 }) } },
    { new: true },
  );
  if (!updated) throw conflict('That answer was already recorded');
  let final = updated;
  if (updated.slots.every((x) => DONE.has(x.state))) {
    final = (await DryRunAttempt.findOneAndUpdate({ _id: updated._id, finishedAt: null }, { $set: { finishedAt: now, finishReason: 'answered' } }, { new: true })) ?? updated;
  }
  if (gain) notifyContestUpdate(c.slug);
  res.json({ correct, retry: next === 'retry', tryAgain: next === 'pending', attempt: view(c, final), serverNow: Date.now() });
}

/** POST .../dry-run/skip: stop now and keep what was earned */
export async function skipDryRun(req, res) {
  const { c, uid } = await dryRunContext(req, { forStart: true });
  const key = { contestSlug: c.slug, user: uid, problemSlug: req.params.problemSlug };
  const now = new Date();
  await DryRunAttempt.updateOne({ ...key, finishedAt: null, deadline: { $gt: now } }, { $set: { finishedAt: now, finishReason: 'skipped' } });
  const attempt = await DryRunAttempt.findOne(key);
  if (!attempt) throw notFound('Start the Dry Run first');
  res.json({ attempt: view(c, attempt), serverNow: Date.now() });
}

/** Middleware: while a user's Dry Run timer runs, Run and Submit are locked for them (everywhere) */
export async function blockDuringDryRun(req, res, next) {
  const running = await DryRunAttempt.exists({ user: req.user.id, finishedAt: null, deadline: { $gt: new Date() } });
  if (running) throw conflict('Dry Run in progress: Run and Submit are locked until you finish or stop it, or its time runs out');
  next();
}

// ---------------------------------------------------------------- remix LeetCode contests
export const contestList = z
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
    // the original's examples, pasted by the host: their answers are what the AI's solution is checked against
    examples: z.array(z.object({ input: z.string().max(5000), output: z.string().max(5000) })).max(5).optional(),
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
