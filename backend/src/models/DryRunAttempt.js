import mongoose from 'mongoose';

/**
 * One Dry Run per user per problem per contest (unique index). The chosen inputs and their expected outputs are
 * copied in when it starts, so later edits to the contest or problem never change it.
 *
 * Each of the 2 slots: pending → correct | wrong, or (wrong answer rule "retry") pending → retry → correct | wrong.
 * With the "unlimited" rule a wrong answer keeps the slot pending on the same input (wrongTries counts them).
 */
const slotSchema = new mongoose.Schema(
  {
    input: String,
    expected: String,
    retryInput: String, // only with the "retry" rule, revealed after a wrong first answer
    retryExpected: String,
    state: { type: String, enum: ['pending', 'correct', 'wrong', 'retry', 'retry_correct', 'retry_wrong'], default: 'pending' },
    answer: String,
    retryAnswer: String,
    answeredAt: Date,
    wrongTries: { type: Number, default: 0 },
  },
  { _id: false },
);

const dryRunAttemptSchema = new mongoose.Schema(
  {
    contestSlug: { type: String, required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    problemSlug: { type: String, required: true },
    // settings copied from the contest when it started
    codeShare: { type: Number, required: true },
    wrongRule: { type: String, enum: ['one_attempt', 'retry', 'unlimited'], required: true },
    noTimer: { type: Boolean, default: false }, // the deadline is the contest's end
    startedAt: { type: Date, required: true },
    deadline: { type: Date, required: true },
    slots: { type: [slotSchema], required: true },
    earnedPct: { type: Number, default: 0 }, // percent of the problem's points from correct answers
    lastCorrectAt: Date, // a score improvement, for tie-breaks
    finishedAt: Date, // both inputs done, or skipped (a passed deadline also ends it)
    finishReason: { type: String, enum: ['answered', 'skipped', 'expired'] },
  },
  { timestamps: true },
);
dryRunAttemptSchema.index({ contestSlug: 1, user: 1, problemSlug: 1 }, { unique: true });
dryRunAttemptSchema.index({ user: 1, finishedAt: 1, deadline: 1 }); // "is this user in a dry run right now?"

/** Still running: not finished and before the deadline */
dryRunAttemptSchema.methods.isRunning = function (now = Date.now()) {
  return !this.finishedAt && this.deadline.getTime() > now;
};

export const DryRunAttempt = mongoose.model('DryRunAttempt', dryRunAttemptSchema);
