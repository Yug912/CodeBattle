import mongoose from 'mongoose';
import { proctorFields } from '../services/proctoring.js';

/**
 * Recruiter assessment (hiring test).
 * A recruiter picks a few problems (typically 2) and shares an invite link. Each candidate has a PERSONAL timer
 * that starts when they press Start: endsAt = min(startedAt + duration, closesAt).
 */
const assessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String, default: '' }, // role, instructions, company…
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    token: { type: String, required: true, unique: true }, // invite link secret: /a/<token>
    problems: [{ slug: { type: String, required: true }, points: { type: Number, required: true }, _id: false }],
    durationMinutes: { type: Number, required: true },
    closesAt: { type: Date, default: null }, // optional deadline to start/finish by
    proctored: { type: Boolean, default: true },
    maxWarnings: { type: Number, default: 3 },
    candidates: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        startedAt: { type: Date, required: true },
        endsAt: { type: Date, required: true },
        finishedAt: { type: Date, default: null },
        ...proctorFields,
        _id: false,
      },
    ],
  },
  { timestamps: true },
);
assessmentSchema.index({ 'problems.slug': 1 });
assessmentSchema.index({ 'candidates.user': 1 });

assessmentSchema.methods.isOwner = function (userId) {
  return !!userId && (this.owner?._id ?? this.owner).toString() === userId;
};
assessmentSchema.methods.candidate = function (userId) {
  return userId ? this.candidates.find((c) => (c.user?._id ?? c.user).toString() === userId) : undefined;
};
assessmentSchema.methods.isOpen = function (now = Date.now()) {
  return !this.closesAt || now < this.closesAt.getTime();
};

/** not_started | in_progress | finished (submitted, timed out, or disqualified) */
export function candidateStatus(c, now = Date.now()) {
  if (!c) return 'not_started';
  if (c.finishedAt || c.disqualified || now >= c.endsAt.getTime()) return 'finished';
  return 'in_progress';
}

export const Assessment = mongoose.model('Assessment', assessmentSchema);
