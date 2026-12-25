/**
 * Saved contest remixes ("remix sessions") and the Contest Assistant.
 *
 * - The question pool, each question's state, the story themes and the chat are saved in MongoDB (RemixSession).
 * - Problems are built in the background, one at a time, with progress per problem. Only one build per session runs at
 *   a time. A server restart marks unfinished work "interrupted"; the host can retry it.
 * - The assistant's AI only turns a message into ONE action (ActionSchema). The server runs it, and every count,
 *   "No" and availability message is written here from the database, never by the AI.
 */
import { RemixSession } from '../models/RemixSession.js';
import { Contest } from '../models/Contest.js';
import { Problem } from '../models/Problem.js';
import { planRemix, buildProblem, writeRestyle, interpretMessage, RemixError } from './remix.js';
import { fetchContestQuestions, questionKey } from './importer.js';
import { HttpError, badRequest, conflict, notFound } from '../utils/HttpError.js';
import { logger } from '../utils/logger.js';

/** Story themes: each problem gets one; a theme used or turned down in a session never comes back in it */
export const THEMES = [
  'trains and railways', 'farming', 'music and concerts', 'space exploration', 'cooking and restaurants', 'ocean and sailing',
  'mountain climbing', 'libraries and books', 'gardening', 'chess clubs', 'weather stations', 'bakeries', 'bird watching',
  'city traffic', 'museums', 'robots in a factory', 'school sports day', 'post offices and parcels', 'beekeeping', 'film studios',
  'camping trips', 'board-game cafés', 'rivers and bridges', 'fashion shows', 'theme parks', 'volcano research', 'chocolate factories',
  'airports', 'painting and art galleries', 'medieval castles', 'desert caravans', 'ice skating rinks', 'coffee roasters', 'lighthouses',
  'tea plantations', 'puppet theatres',
];

const ORDER = { easy: 0, medium: 1, hard: 2 };
const DIFFS = ['easy', 'medium', 'hard'];
const ACTIVE = ['queued', 'building'];

// injectable for tests (no AI, no network)
let deps = { buildOpts: {}, restyle: writeRestyle, interpret: interpretMessage, fetchContest: fetchContestQuestions, rng: Math.random };
export const _setDeps = (d) => {
  deps = { ...deps, ...d };
};
/** Running background jobs by session id, so tests (and shutdown) can wait for them */
const jobs = new Map();
export const waitForJob = (id) => jobs.get(String(id)) ?? Promise.resolve();

// ---------------------------------------------------------------- helpers
const usable = (it) => !it.needsStatement || String(it.statement ?? '').trim().length >= 40;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const listJoin = (word) => (parts) => (parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} ${word} ${parts.at(-1)}`);
const listAnd = listJoin('and');
const listOr = listJoin('or');
const asQuestion = (it) => ({ site: it.site, ref: it.ref, title: it.title, difficulty: it.difficulty, url: it.url, contest: it.contest, statement: it.statement, examples: it.examples, needsStatement: it.needsStatement, titleSlug: it.ref?.titleSlug });

/** Owner-only: another user gets the same 404 as a missing session */
export async function loadSession(id, userId) {
  const s = /^[a-f0-9]{24}$/i.test(String(id)) ? await RemixSession.findById(id) : null;
  if (!s || s.owner.toString() !== String(userId)) throw notFound('Remix session not found');
  return s;
}

/** True once the linked contest has started: its problems are locked */
async function isLocked(s) {
  if (!s.contestSlug) return false;
  const c = await Contest.findOne({ slug: s.contestSlug }).select('startsAt');
  return !!c && c.startsAt <= new Date();
}
const LOCKED = 'No. The contest has started, so its problems are locked.';
async function assertUnlocked(s) {
  if (await isLocked(s)) throw conflict(LOCKED);
}

export function sessionView(s) {
  const o = s.toObject();
  return {
    id: String(s._id),
    contestSlug: o.contestSlug ?? null,
    contests: o.contests.map(({ label, site, key }) => ({ label, site, key })),
    count: o.count,
    pool: o.pool.map((it, index) => ({ index, ...it })),
    themes: o.themes,
    chat: o.chat,
    build: o.build,
    left: counts(s),
  };
}

/** sessionView plus each built problem's current title, difficulty, test count, checks and host check (host-only) */
export async function sessionViewFull(s) {
  const v = sessionView(s);
  const slugs = v.pool.map((it) => it.problemSlug).filter(Boolean);
  const docs = slugs.length ? await Problem.find({ slug: { $in: slugs } }).select('slug title difficulty +aiChecks +hostCheck +hiddenTests') : [];
  v.built = Object.fromEntries(
    docs.map((d) => [d.slug, { title: d.title, difficulty: d.difficulty, tests: d.hiddenTests?.length ?? 0, checks: d.aiChecks ?? null, hostChecked: !!d.hostCheck?.at }]),
  );
  return v;
}

/** The real numbers behind every availability reply, per difficulty */
export function counts(s) {
  const out = {};
  for (const d of DIFFS) {
    const all = s.pool.filter((it) => it.difficulty === d);
    out[d] = {
      total: all.length,
      ready: all.filter((it) => it.state === 'unused' && usable(it)).length,
      needStatement: all.filter((it) => it.state === 'unused' && !usable(it)).length,
      rejected: all.filter((it) => it.state === 'rejected' && it.problemSlug).length,
    };
    out[d].seen = all.length - out[d].ready - out[d].needStatement;
  }
  return out;
}

function pickTheme(s) {
  const taken = new Set([...(s.themes?.used ?? []), ...(s.themes?.rejected ?? [])]);
  const free = THEMES.filter((t) => !taken.has(t));
  return free.length ? free[Math.floor(deps.rng() * free.length)] : null;
}
const NO_THEMES = `No. All ${THEMES.length} story themes have been used or turned down in this remix, so I can't give it a fresh story.`;

const say = (s, text, kind = 'info', item) => {
  s.chat.push({ role: 'assistant', text, kind, ...(item != null ? { item } : {}) });
  return { text, kind };
};
const pushChat = (id, msg) => RemixSession.updateOne({ _id: id }, { $push: { chat: { role: 'assistant', at: new Date(), kind: 'info', ...msg } } });

// ---------------------------------------------------------------- create, statements, more contests
export async function createSession({ owner, contests, count, contestSlug }) {
  const { picks } = await planRemix({ contests, count }, { fetchContest: deps.fetchContest, rng: deps.rng });
  const s = await RemixSession.create({
    owner,
    contestSlug: contestSlug || undefined,
    contests: contests.map((c) => (typeof c === 'string' ? { key: c, id: c, label: c } : { key: c.key, site: c.site, id: c.id, label: c.label ?? c.id })),
    count,
    pool: picks.map(toPoolItem),
    themes: { used: [], rejected: [] },
    chat: [],
  });
  return s;
}

const toPoolItem = (q) => ({
  key: q.ref ? questionKey(q) : q.titleSlug,
  site: q.site ?? 'leetcode',
  ref: q.ref ?? { titleSlug: q.titleSlug },
  title: q.title,
  difficulty: q.difficulty ?? (q.credit ? (q.credit <= 3 ? 'easy' : q.credit <= 5 ? 'medium' : 'hard') : 'medium'),
  url: q.url ?? (q.titleSlug ? `https://leetcode.com/problems/${q.titleSlug}/` : undefined),
  contest: q.contest,
  tags: q.tags?.length ? q.tags : undefined,
  needsStatement: !!q.needsStatement,
  state: 'unused',
});

/** Paste a Codeforces statement (and its examples) into the pool */
export async function setStatement(s, index, { statement, examples }) {
  const it = s.pool[index];
  if (!it || !it.needsStatement) throw badRequest('That question doesn’t need a pasted statement');
  if (it.state !== 'unused' && it.state !== 'failed') throw conflict('That question is already being used');
  it.statement = statement;
  it.examples = (examples ?? []).filter((e) => e.input.trim() && e.output.trim());
  if (it.state === 'failed') it.state = 'unused';
  await s.save();
  return s;
}

/** Add another contest's questions to the pool (new ones only) */
export async function addContest(s, contest) {
  await assertUnlocked(s);
  if (s.contests.some((c) => c.key === contest.key)) throw badRequest('That contest is already in this remix');
  if (s.contests.length >= 8) throw badRequest('A remix can use at most 8 contests');
  const qs = (await deps.fetchContest(contest)).map((q) => ({ contest: contest.label ?? contest.id, ...q }));
  const have = new Set(s.pool.map((it) => it.key));
  const fresh = qs.map(toPoolItem).filter((it) => !have.has(it.key) && have.add(it.key));
  s.contests.push({ key: contest.key, site: contest.site, id: contest.id, label: contest.label ?? contest.id });
  s.pool.push(...fresh);
  const per = DIFFS.map((d) => [d, fresh.filter((it) => it.difficulty === d).length]).filter(([, n]) => n).map(([d, n]) => `${n} ${d}`);
  say(s, fresh.length ? `Added ${contest.label ?? contest.id}: ${plural(fresh.length, 'new question')} (${listAnd(per)}).` : `${contest.label ?? contest.id} has no questions that aren't already in this remix.`);
  await s.save();
  return s;
}

/** Link the session to its saved contest (so the lock applies once the contest starts) */
export async function linkContest(s, contestSlug, userId) {
  const c = await Contest.findOne({ slug: contestSlug }).select('owner');
  if (!c || !c.isOwner(userId)) throw notFound('Contest not found');
  s.contestSlug = contestSlug;
  await s.save();
  return s;
}

// ---------------------------------------------------------------- background jobs
/**
 * Take the session's single job slot (atomic) and apply `set`. Returns run(), which starts `work` in the background;
 * callers that also save chat messages call it after saving, so the job's own messages can't be overwritten.
 * Throws 409 if a job is already running for this session.
 */
async function takeJob(s, { set = {}, mode }, work) {
  const taken = await RemixSession.findOneAndUpdate(
    { _id: s._id, 'build.status': { $ne: 'running' } },
    { $set: { 'build.status': 'running', 'build.startedAt': new Date(), 'build.finishedAt': null, ...set } },
    { new: true },
  );
  if (!taken) throw conflict('This remix is already working on something. Wait for it to finish.');
  const id = String(s._id);
  const run = () => {
  const p = (async () => {
    try {
      await work(id);
    } catch (e) {
      logger.error({ err: e.message, session: id, mode }, 'remix job crashed');
      await pushChat(id, { text: `Something went wrong: ${e.message}`, kind: 'error' });
    } finally {
      await RemixSession.updateOne({ _id: id, 'build.status': 'running' }, { $set: { 'build.status': 'idle', 'build.finishedAt': new Date() } });
      jobs.delete(id);
    }
  })();
  jobs.set(id, p);
  };
  return { session: taken, run };
}

async function startJob(s, opts, work) {
  const { session, run } = await takeJob(s, opts, work);
  run();
  return session;
}

/** The next backup question for a failed build: same difficulty first, then any, never one already seen */
function nextBackup(s, difficulty) {
  const free = s.pool.map((it, i) => ({ it, i })).filter(({ it }) => it.state === 'unused' && usable(it));
  return (free.find(({ it }) => it.difficulty === difficulty) ?? free[0])?.i ?? -1;
}

/**
 * Build queued items one at a time. mode 'initial': built problems go into the contest (in_use), and a failed one is
 * replaced by a backup until `want` problems are built. mode 'replace': the built problem is offered as a preview.
 */
async function buildQueued(id, mode) {
  await loop(id, mode);
  if (mode === 'initial') {
    const s = await RemixSession.findById(id);
    const built = s.pool.filter((q) => q.state === 'in_use').length;
    const failed = s.pool.filter((q) => q.state === 'failed').length;
    await pushChat(id, { text: `Built ${built} of ${s.build.want} problems${failed ? ` (${plural(failed, 'question')} couldn't be built correctly and ${failed === 1 ? 'was' : 'were'} skipped)` : ''}. Check each one before the contest starts.` });
  }
}

async function loop(id, mode) {
  for (;;) {
    const s = await RemixSession.findById(id);
    if (!s) return;
    const i = s.pool.findIndex((it) => it.state === 'queued');
    if (i < 0) break;
    const it = s.pool[i];
    const theme = pickTheme(s);
    if (!theme) {
      await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.state`]: 'unused', [`pool.${i}.step`]: null } });
      await pushChat(id, { text: NO_THEMES, kind: 'no' });
      continue;
    }
    await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.state`]: 'building', [`pool.${i}.step`]: 'starting', [`pool.${i}.theme`]: theme }, $addToSet: { 'themes.used': theme } });
    try {
      const built = await buildProblem(asQuestion(it), {
        userId: s.owner.toString(),
        theme,
        onStep: (step) => RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.step`]: step } }),
        ...deps.buildOpts,
      });
      const state = mode === 'replace' ? 'offered' : 'in_use';
      await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.state`]: state, [`pool.${i}.step`]: null, [`pool.${i}.problemSlug`]: built.slug } });
      if (mode === 'replace') {
        const target = it.replaces ? await Problem.findOne({ slug: it.replaces }).select('title') : null;
        await pushChat(id, {
          text: `Here's ${target ? `a replacement for “${target.title}”` : 'the new problem'}: “${built.title}” (${built.difficulty}), made from “${it.title}”. Use it, try another, or keep the old one.`,
          kind: 'preview',
          item: i,
        });
      }
    } catch (e) {
      const reason = e.message;
      await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.state`]: 'failed', [`pool.${i}.step`]: null, [`pool.${i}.reason`]: reason } });
      if (e instanceof RemixError || e instanceof HttpError) {
        // the AI or judge is unusable right now: every other question would fail the same way
        await RemixSession.updateOne({ _id: id }, { $set: { 'pool.$[q].state': 'unused', 'pool.$[q].step': null } }, { arrayFilters: [{ 'q.state': 'queued' }] });
        await pushChat(id, { text: `I stopped building: ${reason}`, kind: 'error' });
        break;
      }
      if (mode === 'replace') {
        await pushChat(id, { text: `I couldn't build a correct version of “${it.title}”, so I won't add it. (${reason})`, kind: 'no', item: i });
      } else {
        const fresh = await RemixSession.findById(id);
        const live = fresh.pool.filter((q) => ['in_use', 'offered', ...ACTIVE].includes(q.state)).length;
        const b = live < (fresh.build.want ?? 0) ? nextBackup(fresh, it.difficulty) : -1;
        if (b >= 0) await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${b}.state`]: 'queued', [`pool.${b}.step`]: 'waiting' } });
      }
    }
  }
}

/** Build the first `count` usable picks (Codeforces ones need a pasted statement); failures take backups */
export async function startInitialBuild(s) {
  await assertUnlocked(s);
  if (s.pool.some((it) => it.state !== 'unused' && it.state !== 'failed')) throw conflict('This remix has already been built. Use the assistant to change its problems.');
  const picks = s.pool.slice(0, s.count).map((it, i) => ({ it, i })).filter(({ it }) => usable(it));
  // picked Codeforces questions without a statement are replaced by backups
  const extra = s.pool.map((it, i) => ({ it, i })).slice(s.count).filter(({ it }) => usable(it));
  const queue = [...picks, ...extra].slice(0, s.count).map(({ i }) => i);
  if (!queue.length) throw badRequest("Paste the statement of at least one picked Codeforces problem (Codeforces doesn't let servers download statements).");
  const set = { 'build.want': s.count };
  for (const i of queue) Object.assign(set, { [`pool.${i}.state`]: 'queued', [`pool.${i}.step`]: 'waiting' });
  return startJob(s, { set, mode: 'initial' }, (id) => buildQueued(id, 'initial'));
}

/** Requeue work that a server restart interrupted */
export async function retryInterrupted(s) {
  await assertUnlocked(s);
  const idx = s.pool.map((it, i) => (it.state === 'interrupted' ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) throw badRequest('Nothing was interrupted');
  const mode = idx.some((i) => s.pool[i].replaces) ? 'replace' : 'initial';
  const set = {};
  for (const i of idx) Object.assign(set, { [`pool.${i}.state`]: 'queued', [`pool.${i}.step`]: 'waiting' });
  return startJob(s, { set, mode }, (id) => buildQueued(id, mode));
}

/** On API start: anything that was queued or building when the server stopped is now "interrupted" */
export async function markInterrupted() {
  const running = await RemixSession.find({ 'build.status': 'running' }).select('_id');
  if (!running.length) return 0;
  await RemixSession.updateMany(
    { 'build.status': 'running' },
    { $set: { 'build.status': 'interrupted', 'pool.$[q].state': 'interrupted', 'pool.$[q].step': null } },
    { arrayFilters: [{ 'q.state': { $in: ACTIVE } }] },
  );
  await RemixSession.updateMany(
    { _id: { $in: running.map((r) => r._id) } },
    { $set: { 'pool.$[r].step': null } },
    { arrayFilters: [{ 'r.step': 'restyling' }] },
  );
  await RemixSession.updateMany(
    { _id: { $in: running.map((r) => r._id) } },
    { $push: { chat: { role: 'assistant', kind: 'error', at: new Date(), text: 'The server restarted while I was working, so that work stopped. Press Retry to continue it.' } } },
  );
  return running.length;
}

// ---------------------------------------------------------------- the assistant's actions (all replies written here)
function statusText(s) {
  const c = counts(s);
  const ready = DIFFS.map((d) => `${c[d].ready} ${d}`);
  const parts = [`Left to use: ${listAnd(ready)}.`];
  const paste = DIFFS.filter((d) => c[d].needStatement).map((d) => `${c[d].needStatement} ${d}`);
  if (paste.length) parts.push(`Codeforces questions that need their statement pasted first: ${listAnd(paste)}.`);
  const rejected = DIFFS.reduce((n, d) => n + c[d].rejected, 0);
  if (rejected) parts.push(`${plural(rejected, 'rejected problem')} can be brought back.`);
  for (const d of DIFFS) if (c[d].ready === 1) parts.push(`Only 1 ${d} problem is left.`);
  return parts.join(' ');
}

/** "No" when nothing is left at a difficulty, with the real numbers and what the host can do instead */
function noneLeftText(s, d) {
  const c = counts(s)[d];
  const others = DIFFS.filter((x) => x !== d && counts(s)[x].ready).map((x) => `${counts(s)[x].ready} ${x}`);
  const rejected = DIFFS.reduce((n, x) => n + counts(s)[x].rejected, 0);
  let text = c.total === 0
    ? `No. These contests have no ${d} problems.`
    : `No. These contests had ${plural(c.total, `${d} problem`)} and you've seen ${c.seen === c.total ? `all ${c.total}` : c.seen}.`;
  if (c.needStatement) text += ` ${c.needStatement} more ${c.needStatement === 1 ? 'is a Codeforces problem that needs' : 'are Codeforces problems that need'} its statement pasted first.`;
  const opts = ['add another contest link'];
  if (others.length) opts.push(`choose another difficulty (${listAnd(others)} left)`);
  if (rejected) opts.push(`bring back a rejected one (${rejected} rejected)`);
  return `${text} You can ${listOr(opts)}. I won't make up a new problem.`;
}

const words = (t) => String(t ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
const tagMatches = (tags, topic) => {
  const want = words(topic).map((w) => w.replace(/s$/, ''));
  return (tags ?? []).some((t) => want.some((w) => t.includes(w)));
};

/** Pick and start building a replacement for contest problem `target` */
async function replace(s, { target, difficulty, topic }) {
  const d = difficulty ?? target.difficulty;
  let cands = s.pool.map((it, i) => ({ it, i })).filter(({ it }) => it.state === 'unused' && it.difficulty === d && usable(it));
  if (!cands.length) return say(s, noneLeftText(s, d), 'no');
  let note = '';
  if (topic) {
    const tagged = cands.filter(({ it }) => it.tags?.length);
    const untagged = cands.length - tagged.length;
    const match = tagged.filter(({ it }) => tagMatches(it.tags, topic));
    const noTags = untagged ? ` ${untagged} of the ${d} problems left ${untagged === 1 ? 'has' : 'have'} no topic tags from ${untagged === 1 ? 'its' : 'their'} source site (LeetCode and CodeChef don't give them), so I can't tell ${untagged === 1 ? 'its' : 'their'} topic.` : '';
    if (!match.length) {
      return say(s, `No. None of the ${plural(cands.length, `${d} problem`)} left ${cands.length === 1 ? 'is' : 'are'} tagged “${topic}” by the source site.${noTags} Ask without a topic, or choose another difficulty.`, 'no');
    }
    cands = match;
    note = noTags ? ` I only looked at tagged ones:${noTags}` : '';
  }
  const pick = cands[Math.floor(deps.rng() * cands.length)];
  const leftAfter = counts(s)[d].ready - 1;
  const set = { [`pool.${pick.i}.state`]: 'queued', [`pool.${pick.i}.step`]: 'waiting', [`pool.${pick.i}.replaces`]: target.slug };
  const job = await takeJob(s, { set, mode: 'replace' }, (id) => buildQueued(id, 'replace'));
  s._run = job.run;
  s.pool[pick.i].state = 'queued';
  const left = leftAfter === 0 ? `That was the last ${d} problem.` : leftAfter === 1 ? `Only 1 ${d} problem is left after this one.` : `${leftAfter} ${d} problems are left after this one.`;
  return say(s, `Building a ${d} replacement for “${target.title}” from “${pick.it.title}” (${pick.it.contest}). This takes a few minutes; “${target.title}” stays until you choose “Use this”. ${left}${note}`);
}

async function restyle(s, target) {
  const i = s.pool.findIndex((it) => it.problemSlug === target.slug && it.state === 'in_use');
  if (i < 0) return say(s, `No. I can only change the story of problems this remix made, and “${target.title}” isn't one of them.`, 'no');
  if (s.pool[i].restyle?.title) return say(s, `“${target.title}” already has a new story waiting for you. Use it or keep the old one first.`, 'no');
  const theme = pickTheme(s);
  if (!theme) return say(s, NO_THEMES, 'no');
  const job = await takeJob(s, { set: { [`pool.${i}.step`]: 'restyling' }, mode: 'restyle' }, async (id) => {
    await RemixSession.updateOne({ _id: id }, { $addToSet: { 'themes.used': theme } });
    const p = await Problem.findOne({ slug: target.slug });
    try {
      const r = await deps.restyle(p, theme);
      await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.restyle`]: { theme, title: r.title.slice(0, 80), description: r.description.slice(0, 10_000), sampleExplanation: r.sampleExplanation.slice(0, 1000) }, [`pool.${i}.step`]: null } });
      await pushChat(id, { text: `New story for “${p.title}” (theme: ${theme}): “${r.title.slice(0, 80)}”. The task, input format, solution and tests stay exactly the same. Use it, try another, or keep the old one.`, kind: 'preview', item: i });
    } catch (e) {
      await RemixSession.updateOne({ _id: id }, { $set: { [`pool.${i}.step`]: null } });
      await pushChat(id, { text: `I couldn't write a new story for “${p.title}”: ${e.message}`, kind: 'error' });
    }
  });
  s._run = job.run;
  return say(s, `Writing a new story for “${target.title}” in the theme “${theme}”. The task and tests won't change.`);
}

async function restore(s, rejectedList, n, target) {
  const r = rejectedList[n - 1];
  if (!r) return say(s, rejectedList.length ? 'Which rejected problem should I bring back?' : 'No. There are no rejected problems to bring back.', rejectedList.length ? 'question' : 'no');
  const it = s.pool[r.index];
  it.state = 'offered';
  it.replaces = target?.slug;
  s._restored = r.index;
  return say(s, `“${r.title}” is back as a preview${target ? ` to replace “${target.title}”` : ''}. Use it or keep the old one.`, 'preview', r.index);
}

const CLARIFY = 'Which problem do you mean (P1, P2, …), and what should change?';
const DECLINE = "No. I can only help with this contest's problems: replace one, give one a new story, bring back a rejected one, or tell you what's left.";

/**
 * One host message → one action. `problems` is the editor's current problem list, in order (slugs).
 * Returns { reply: { text, kind }, session }.
 */
export async function chat(s, { message, problems: slugs }) {
  const before = s.chat.length;
  s.chat.push({ role: 'host', text: message, kind: 'info' });
  let reply;
  if (await isLocked(s)) {
    reply = say(s, LOCKED, 'no');
  } else if (s.build.status === 'running') {
    reply = say(s, "I'm still working on the last request. Wait until it's done, then ask again.", 'no');
  } else {
    const docs = await Problem.find({ slug: { $in: slugs } }).select('slug title difficulty');
    const bySlug = Object.fromEntries(docs.map((d) => [d.slug, d]));
    const problems = slugs.map((slug) => bySlug[slug]).filter(Boolean).map((d) => ({ slug: d.slug, title: d.title, difficulty: d.difficulty, remixed: s.pool.some((it) => it.problemSlug === d.slug) }));
    const rejected = s.pool.map((it, index) => ({ ...it.toObject(), index })).filter((it) => it.state === 'rejected' && it.problemSlug);
    let act;
    try {
      act = await deps.interpret({ message, problems, rejected });
    } catch (e) {
      act = null;
      reply = say(s, `I couldn't understand that right now: ${e.message}`, 'error');
    }
    if (act) {
      const target = act.problem ? problems[act.problem - 1] : null;
      switch (act.action) {
        case 'status':
          reply = say(s, statusText(s));
          break;
        case 'replace':
          reply = target ? await replace(s, { target, difficulty: act.difficulty, topic: act.topic }) : say(s, 'Which problem should I replace (P1, P2, …)?', 'question');
          break;
        case 'restyle':
          reply = target ? await restyle(s, target) : say(s, 'Which problem should get a new story (P1, P2, …)?', 'question');
          break;
        case 'restore':
          reply = await restore(s, rejected, act.rejected, target);
          break;
        case 'clarify': {
          // the AI may phrase the question, but never with numbers in it
          const q = String(act.question ?? '').trim();
          reply = say(s, q && q.length <= 200 && !/\d/.test(q) ? q : CLARIFY, 'question');
          break;
        }
        default:
          reply = say(s, DECLINE, 'no');
      }
    }
  }
  // append only this exchange (a running job may be adding its own messages); the only pool change made here is a restore
  const update = { $push: { chat: { $each: s.chat.slice(before).map((m) => (m.toObject ? m.toObject() : m)) } } };
  if (s._restored != null) {
    const it = s.pool[s._restored];
    update.$set = { [`pool.${s._restored}.state`]: 'offered', [`pool.${s._restored}.replaces`]: it.replaces ?? null };
  }
  await RemixSession.updateOne({ _id: s._id }, update);
  s._run?.();
  return { reply, session: await RemixSession.findById(s._id) };
}

// ---------------------------------------------------------------- preview buttons
const summary = async (slug) => {
  const p = await Problem.findOne({ slug }).select('slug title difficulty');
  return p && { slug: p.slug, title: p.title, difficulty: p.difficulty };
};

/** [Use this]: an offered problem goes into the contest (replacing the old one), or a new story is applied. Atomic. */
export async function useItem(s, i) {
  await assertUnlocked(s);
  const it = s.pool[i];
  if (!it) throw notFound('No such question in this remix');
  if (it.restyle?.title) {
    const r = it.restyle;
    const done = await RemixSession.findOneAndUpdate({ _id: s._id, [`pool.${i}.restyle.title`]: r.title }, { $set: { [`pool.${i}.restyle`]: null, [`pool.${i}.theme`]: r.theme } });
    if (!done) throw conflict('That new story was already used or dismissed.');
    await Problem.updateOne({ slug: it.problemSlug }, { $set: { title: r.title, description: r.description, 'samples.0.explanation': r.sampleExplanation }, $unset: { hostCheck: 1 } });
    await pushChat(s._id, { text: `Done: “${r.title}” now has the new story. Its tests didn't change.` });
    return { updated: await summary(it.problemSlug) };
  }
  const done = await RemixSession.findOneAndUpdate({ _id: s._id, [`pool.${i}.state`]: 'offered' }, { $set: { [`pool.${i}.state`]: 'in_use', [`pool.${i}.replaces`]: null } });
  if (!done) throw conflict('That preview was already used or dismissed.');
  const old = it.replaces;
  if (old) {
    const j = done.pool.findIndex((q) => q.problemSlug === old && q.state === 'in_use');
    if (j >= 0) await RemixSession.updateOne({ _id: s._id }, { $set: { [`pool.${j}.state`]: 'rejected' }, $addToSet: { 'themes.rejected': done.pool[j].theme } });
  }
  const add = await summary(it.problemSlug);
  await pushChat(s._id, { text: old ? `Done: “${add.title}” replaced the old problem. The old one is rejected; you can bring it back.` : `Done: “${add.title}” is in the contest.` });
  return { add, remove: old ?? null };
}

/** [Keep the old one]: drop the preview (its question and theme are rejected) */
export async function keepOld(s, i) {
  const it = s.pool[i];
  if (!it) throw notFound('No such question in this remix');
  if (it.restyle?.title) {
    const done = await RemixSession.findOneAndUpdate({ _id: s._id, [`pool.${i}.restyle.title`]: it.restyle.title }, { $set: { [`pool.${i}.restyle`]: null }, $addToSet: { 'themes.rejected': it.restyle.theme } });
    if (!done) throw conflict('That new story was already used or dismissed.');
    await pushChat(s._id, { text: `Kept the old story. I won't use the theme “${it.restyle.theme}” again.` });
    return { target: it.problemSlug, kind: 'restyle' };
  }
  const done = await RemixSession.findOneAndUpdate({ _id: s._id, [`pool.${i}.state`]: 'offered' }, { $set: { [`pool.${i}.state`]: 'rejected' }, $addToSet: { 'themes.rejected': it.theme } });
  if (!done) throw conflict('That preview was already used or dismissed.');
  await pushChat(s._id, { text: `Kept the old problem. “${it.title}” is rejected and won't be offered again unless you ask for it back.` });
  return { target: it.replaces, kind: 'replace', difficulty: it.difficulty };
}

/** [Try another]: reject the preview, then the same request again */
export async function tryAnother(s, i) {
  await assertUnlocked(s);
  const kept = await keepOld(s, i);
  const fresh = await RemixSession.findById(s._id);
  const p = kept.target && (await Problem.findOne({ slug: kept.target }).select('slug title difficulty'));
  if (!p) throw badRequest('The problem it was for is gone');
  const target = { slug: p.slug, title: p.title, difficulty: p.difficulty };
  const reply = kept.kind === 'restyle' ? await restyle(fresh, target) : await replace(fresh, { target, difficulty: kept.difficulty });
  await RemixSession.updateOne({ _id: s._id }, { $push: { chat: fresh.chat.at(-1).toObject() } });
  fresh._run?.();
  return { reply, session: await RemixSession.findById(s._id) };
}
