import { z } from 'zod';
import { parseContestRef, ImportError } from '../services/importer.js';
import { RemixError } from '../services/remix.js';
import * as svc from '../services/remixSession.js';
import { badRequest } from '../utils/HttpError.js';
import { contestList } from './contest.controller.js';

const examples = z.array(z.object({ input: z.string().max(5000), output: z.string().max(5000) })).max(5).optional();
const slugish = z.string().regex(/^[a-z0-9-]{1,120}$/);

export const createSchema = z.object({
  contests: contestList,
  count: z.coerce.number().int().min(2).max(8).default(4),
  contestSlug: slugish.optional(),
});
export const statementSchema = z.object({ index: z.coerce.number().int().min(0), statement: z.string().trim().min(40).max(20_000), examples });
export const addContestSchema = z.object({
  contest: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .transform((s, ctx) => parseContestRef(s) ?? (ctx.addIssue({ code: 'custom', message: `"${s}" is not a contest we know` }), z.NEVER)),
});
export const linkSchema = z.object({ contestSlug: slugish });
export const chatSchema = z.object({ message: z.string().trim().min(1).max(1000), problems: z.array(slugish).max(10).default([]) });
export const itemSchema = z.object({ index: z.coerce.number().int().min(0) });

const wrap = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ImportError || e instanceof RemixError) throw badRequest(e.message);
    throw e;
  }
};
const view = svc.sessionViewFull;

/** POST /remix-sessions: pool the contests' questions and save the session (nothing is built yet) */
export async function createSession(req, res) {
  const { contests, count, contestSlug } = req.valid.body;
  const s = await wrap(() => svc.createSession({ owner: req.user.id, contests, count, contestSlug }));
  res.status(201).json({ session: await view(s) });
}

/** GET /remix-sessions?contest=slug: the caller's latest session for a contest (or their latest unlinked one) */
const UNFINISHED_DAYS = 7;

/**
 * GET /remix-sessions?contest=slug: the caller's latest session for that contest.
 * GET /remix-sessions?unlinked=1: their latest remix not yet saved into a contest (last 7 days, not dismissed),
 * so a new contest page reopens it in any browser.
 */
export async function findSession(req, res) {
  const { RemixSession } = await import('../models/RemixSession.js');
  const contest = typeof req.query.contest === 'string' ? req.query.contest : null;
  const filter = { owner: req.user.id };
  if (contest) filter.contestSlug = contest;
  else if (req.query.unlinked) Object.assign(filter, { contestSlug: null, dismissed: { $ne: true }, updatedAt: { $gte: new Date(Date.now() - UNFINISHED_DAYS * 86_400_000) } });
  const s = await RemixSession.findOne(filter).sort({ updatedAt: -1 });
  res.json({ session: s ? await view(s) : null });
}

/** POST /remix-sessions/:id/dismiss: "Start a new remix" (the session stays saved, it just isn't reopened) */
export async function dismiss(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  s.dismissed = true;
  await s.save();
  res.status(204).end();
}

export async function getSession(req, res) {
  res.json({ session: await view(await svc.loadSession(req.params.id, req.user.id)) });
}

export async function setStatement(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  const { index, statement, examples: ex } = req.valid.body;
  res.json({ session: await view(await svc.setStatement(s, index, { statement, examples: ex })) });
}

export async function addContest(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  res.json({ session: await view(await wrap(() => svc.addContest(s, req.valid.body.contest))) });
}

export async function linkContest(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  res.json({ session: await view(await svc.linkContest(s, req.valid.body.contestSlug, req.user.id)) });
}

/** POST /remix-sessions/:id/build: start building in the background (202); poll GET for progress */
export async function build(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  res.status(202).json({ session: await view(await svc.startInitialBuild(s)) });
}

export async function retry(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  res.status(202).json({ session: await view(await svc.retryInterrupted(s)) });
}

export async function chat(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  const out = await svc.chat(s, req.valid.body);
  res.json({ reply: out.reply, session: await view(out.session) });
}

export async function useItem(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  const out = await svc.useItem(s, req.valid.body.index);
  res.json({ ...out, session: await view(await svc.loadSession(req.params.id, req.user.id)) });
}

export async function keepOld(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  await svc.keepOld(s, req.valid.body.index);
  res.json({ session: await view(await svc.loadSession(req.params.id, req.user.id)) });
}

export async function tryAnother(req, res) {
  const s = await svc.loadSession(req.params.id, req.user.id);
  const out = await svc.tryAnother(s, req.valid.body.index);
  res.json({ reply: out.reply, session: await view(out.session) });
}
