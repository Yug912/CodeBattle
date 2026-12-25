import mongoose from 'mongoose';

const matchSchema = new mongoose.Schema(
  {
    roomId: { type: String, required: true, unique: true }, // unique → recording is idempotent
    problemSlug: { type: String, required: true },
    players: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }],
    winner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // null = draw
    reason: { type: String, enum: ['solved', 'timeout', 'forfeit'], required: true },
    progress: mongoose.Schema.Types.Mixed, // { userId: { passed, total, verdict, attempts } }
    ratingChanges: mongoose.Schema.Types.Mixed, // { userId: { before, after, delta } } (Day 4)
    startedAt: Date,
    endedAt: Date,
  },
  { timestamps: true },
);
matchSchema.index({ players: 1, endedAt: -1 });

matchSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    roomId: this.roomId,
    problemSlug: this.problemSlug,
    players: this.players.map((p) => (p.username ? { id: p._id.toString(), username: p.username } : p.toString())),
    winnerId: this.winner?._id?.toString() ?? this.winner?.toString() ?? null,
    reason: this.reason,
    progress: this.progress,
    ratingChanges: this.ratingChanges ?? null,
    startedAt: this.startedAt,
    endedAt: this.endedAt,
  };
};

export const Match = mongoose.model('Match', matchSchema);
