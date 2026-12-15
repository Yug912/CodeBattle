import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    problemSlug: { type: String, required: true, index: true },
    language: { type: String, required: true },
    code: { type: String, required: true },
    verdict: { type: String, enum: ['AC', 'WA', 'TLE', 'RE', 'CE', 'MLE'], required: true },
    passed: Number,
    total: Number,
    timeMs: Number,
    firstFailed: mongoose.Schema.Types.Mixed,
    compileError: String,
    roomId: { type: String, index: true },
    // Day 6: contest submissions. score = points × passed / total (HackerRank-style partial credit)
    contestSlug: { type: String, index: true },
    assessmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Assessment', index: true }, // recruiter assessments
    score: Number,
  },
  { timestamps: true },
);

submissionSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    problemSlug: this.problemSlug,
    language: this.language,
    verdict: this.verdict,
    passed: this.passed,
    total: this.total,
    timeMs: this.timeMs,
    firstFailed: this.firstFailed ?? undefined,
    compileError: this.compileError ?? undefined,
    roomId: this.roomId ?? undefined,
    contestSlug: this.contestSlug ?? undefined,
    score: this.score ?? undefined,
    createdAt: this.createdAt,
  };
};

export const Submission = mongoose.model('Submission', submissionSchema);
