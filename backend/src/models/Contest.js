import mongoose from 'mongoose';

/** Day 6: user-created contests (HackerRank-style). */
const contestSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    startsAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    visibility: { type: String, enum: ['public', 'private'], default: 'public' },
    weeklyNumber: { type: Number, default: undefined }, // set for auto-created "Weekly Contest #N" (unique, see index)
    joinCode: { type: String, select: false }, // private contests only
    problems: [{ slug: { type: String, required: true }, points: { type: Number, required: true }, _id: false }],
    // Proctoring (Day 6): fullscreen required, copy/paste blocked, removal after maxWarnings
    proctored: { type: Boolean, default: false },
    maxWarnings: { type: Number, default: 3, min: 1, max: 10 },
    // Dry Run (contests only): passing all tests gives codeShare % of the points; the rest comes from working out the
    // output of 2 small inputs by hand. Locked once the contest starts.
    dryRun: {
      enabled: { type: Boolean, default: false },
      codeShare: { type: Number, default: 70, min: 50, max: 90 },
      timerSec: { type: Number, default: 90, min: 30, max: 600 },
      wrongRule: { type: String, enum: ['one_attempt', 'retry'], default: 'one_attempt' },
    },
    // the host's own small inputs, with server-computed expected outputs. Never sent to participants.
    dryRunInputs: { type: [{ slug: String, input: String, output: String, _id: false }], default: [], select: false },
    participants: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        joinedAt: { type: Date, default: Date.now },
        warnings: { type: Number, default: 0 },
        disqualified: { type: Boolean, default: false },
        disqualifiedAt: Date,
        lastViolationAt: Date,
        // audit trail for the host (capped)
        events: [{ type: { type: String }, at: Date, counted: Boolean, _id: false }],
        _id: false,
      },
    ],
  },
  { timestamps: true },
);
contestSchema.index({ 'problems.slug': 1 });
contestSchema.index({ weeklyNumber: 1 }, { unique: true, partialFilterExpression: { weeklyNumber: { $type: 'number' } } });
contestSchema.index({ 'participants.user': 1 });

contestSchema.methods.status = function (now = Date.now()) {
  if (now < this.startsAt.getTime()) return 'upcoming';
  if (now < this.endsAt.getTime()) return 'running';
  return 'ended';
};
contestSchema.methods.isOwner = function (userId) {
  return !!userId && (this.owner?._id ?? this.owner).toString() === userId;
};
contestSchema.methods.participant = function (userId) {
  return userId ? this.participants.find((p) => (p.user?._id ?? p.user).toString() === userId) : undefined;
};
contestSchema.methods.isDisqualified = function (userId) {
  return !!this.participant(userId)?.disqualified;
};
contestSchema.methods.hasJoined = function (userId) {
  return !!userId && this.participants.some((p) => (p.user?._id ?? p.user).toString() === userId);
};
/** Problems are revealed to the owner always, to participants once it starts, and to everyone once it ends. */
contestSchema.methods.canSeeProblems = function (userId) {
  const st = this.status();
  return this.isOwner(userId) || st === 'ended' || (st === 'running' && this.hasJoined(userId));
};

export const Contest = mongoose.model('Contest', contestSchema);
