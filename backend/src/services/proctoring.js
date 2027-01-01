/**
 * Proctoring rules shared by contests and recruiter assessments.
 * Each step is a single atomic update with an $elemMatch on the person's entry, so reports that arrive
 * together (Esc fires fullscreenchange + blur + visibilitychange) can't lose or double-count a warning.
 */
export const VIOLATIONS = ['fullscreen_exit', 'tab_hidden', 'window_blur', 'left_page', 'page_unload', 'copy_paste'];
/** Events that mean the person is no longer looking at the contest tab (starts the away clock) */
export const AWAY_TYPES = new Set(['tab_hidden', 'window_blur', 'left_page', 'page_unload']);
export const NOT_COUNTED = new Set(['copy_paste']); // blocked in the browser; logged for the host, not a warning

/**
 * @param Model     mongoose model (Contest | Assessment)
 * @param docId     the document's _id
 * @param field     the array holding people ('participants' | 'candidates')
 * @param userId    who reported
 * @param type      one of VIOLATIONS
 * @param max       warnings before disqualification
 * @returns {{ counted: boolean, disqualifiedNow: boolean }}
 */
export async function applyViolation(Model, docId, field, userId, type, max) {
  const now = new Date();
  const dedupeMs = Number(process.env.PROCTOR_DEDUPE_MS ?? 1000);
  let counted = false;
  if (!NOT_COUNTED.has(type)) {
    const r = await Model.updateOne(
      {
        _id: docId,
        [field]: {
          $elemMatch: {
            user: userId,
            disqualified: { $ne: true },
            $or: [{ lastViolationAt: null }, { lastViolationAt: { $lte: new Date(now - dedupeMs) } }],
          },
        },
      },
      { $inc: { [`${field}.$.warnings`]: 1 }, $set: { [`${field}.$.lastViolationAt`]: now } },
    );
    counted = r.modifiedCount === 1;
  }
  await Model.updateOne(
    { _id: docId, [`${field}.user`]: userId },
    { $push: { [`${field}.$.events`]: { $each: [{ type, at: now, counted }], $slice: -50 } } },
  );
  let disqualifiedNow = false;
  if (counted) {
    const dq = await Model.updateOne(
      { _id: docId, [field]: { $elemMatch: { user: userId, disqualified: { $ne: true }, warnings: { $gte: max } } } },
      { $set: { [`${field}.$.disqualified`]: true, [`${field}.$.disqualifiedAt`]: now, [`${field}.$.removedFor`]: 'warnings' } },
    );
    disqualifiedNow = dq.modifiedCount === 1;
  }
  return { counted, disqualifiedNow };
}

/** Mongoose sub-schema fields every proctored person carries */
export const proctorFields = {
  warnings: { type: Number, default: 0 },
  disqualified: { type: Boolean, default: false },
  disqualifiedAt: Date,
  lastViolationAt: Date,
  removedFor: String,
  events: [{ type: { type: String }, at: Date, counted: Boolean, _id: false }],
};

/**
 * Away-time rule (contests with maxAwaySec): anyone whose away clock started more than maxAwaySec ago and who
 * hasn't come back is removed. Runs every few seconds on the server, so closing the tab can't dodge it.
 * GRACE_MS covers the "I'm back" report still being on its way.
 */
const GRACE_MS = 3000;
export async function sweepAway(Contest, onRemoved = () => {}, now = new Date()) {
  const running = await Contest.find({
    proctored: true,
    maxAwaySec: { $gt: 0 },
    startsAt: { $lte: now },
    endsAt: { $gt: now },
    participants: { $elemMatch: { awaySince: { $ne: null }, disqualified: { $ne: true } } },
  }).select('slug maxAwaySec participants.user participants.awaySince participants.disqualified participants.finishedAt');
  for (const c of running) {
    const cutoff = new Date(now.getTime() - c.maxAwaySec * 1000 - GRACE_MS);
    let removed = 0;
    for (const p of c.participants) {
      if (p.disqualified || p.finishedAt || !p.awaySince || p.awaySince > cutoff) continue;
      const r = await Contest.updateOne(
        { _id: c._id, participants: { $elemMatch: { user: p.user, disqualified: { $ne: true }, awaySince: { $lte: cutoff } } } },
        { $set: { 'participants.$.disqualified': true, 'participants.$.disqualifiedAt': now, 'participants.$.removedFor': 'away', 'participants.$.awaySince': null } },
      );
      removed += r.modifiedCount;
    }
    if (removed) onRemoved(c.slug);
  }
}

export function startAwaySweep(Contest, onRemoved) {
  const id = setInterval(() => sweepAway(Contest, onRemoved).catch(() => {}), 5000);
  id.unref?.();
  return id;
}
