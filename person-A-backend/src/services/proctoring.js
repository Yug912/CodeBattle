/**
 * Proctoring rules shared by contests and recruiter assessments.
 * Each step is a single atomic update with an $elemMatch on the person's entry, so reports that arrive
 * together (Esc fires fullscreenchange + blur + visibilitychange) can't lose or double-count a warning.
 */
export const VIOLATIONS = ['fullscreen_exit', 'tab_hidden', 'window_blur', 'left_page', 'page_unload', 'copy_paste'];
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
  const dedupeMs = Number(process.env.PROCTOR_DEDUPE_MS ?? 2000);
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
      { $set: { [`${field}.$.disqualified`]: true, [`${field}.$.disqualifiedAt`]: now } },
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
  events: [{ type: { type: String }, at: Date, counted: Boolean, _id: false }],
};
