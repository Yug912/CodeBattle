import mongoose from 'mongoose';

/**
 * A host's contest remix, saved so the work can run in the background and the host can leave and come back.
 *
 * pool: every question of the given contests, in picking order. state:
 *   unused      not used yet (can be picked)
 *   queued      waiting for the background builder
 *   building    being rewritten / checked right now (step says which part)
 *   offered     built and shown as a preview, waiting for the host ("Use this" / "Keep the old one")
 *   in_use      built and in the contest
 *   rejected    the host turned it down (never picked again unless the host asks to bring it back)
 *   failed      couldn't be built correctly (reason says why); never offered
 *   interrupted the server restarted while it was queued or building; the host can retry it
 */
const POOL_STATES = ['unused', 'queued', 'building', 'offered', 'in_use', 'rejected', 'failed', 'interrupted'];

const poolItemSchema = new mongoose.Schema(
  {
    key: String,
    site: String,
    ref: mongoose.Schema.Types.Mixed,
    title: String,
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'] },
    url: String,
    contest: String,
    tags: { type: [String], default: undefined }, // only when the source site gives topic tags (Codeforces)
    needsStatement: Boolean,
    statement: String,
    examples: { type: [{ input: String, output: String, _id: false }], default: undefined },
    state: { type: String, enum: POOL_STATES, default: 'unused' },
    step: String,
    reason: String,
    theme: String,
    problemSlug: String,
    replaces: String, // the contest problem this one would replace, while it's offered
    // a story-only change waiting for the host: same task, tests and solution
    restyle: { type: { theme: String, title: String, description: String, sampleExplanation: String, _id: false }, default: undefined },
  },
  { _id: false },
);

const chatSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ['host', 'assistant'] },
    text: String,
    kind: { type: String, enum: ['info', 'no', 'question', 'preview', 'error'], default: 'info' },
    item: Number, // the pool item a preview is about
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const remixSessionSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    contestSlug: String, // set once the contest is saved
    dismissed: { type: Boolean, default: false }, // the host chose "Start a new remix": don't reopen it on a new contest page
    contests: [{ key: String, site: String, id: String, label: String, _id: false }],
    count: Number,
    pool: [poolItemSchema],
    themes: { used: [String], rejected: [String] },
    chat: [chatSchema],
    build: {
      status: { type: String, enum: ['idle', 'running', 'interrupted'], default: 'idle' },
      want: Number, // problems this build should end with (in use or offered)
      startedAt: Date,
      finishedAt: Date,
    },
  },
  { timestamps: true },
);

export const RemixSession = mongoose.model('RemixSession', remixSessionSchema);
export { POOL_STATES };
