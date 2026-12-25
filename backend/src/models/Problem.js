import mongoose from 'mongoose';

const testCaseSchema = new mongoose.Schema(
  { input: { type: String, required: true }, output: { type: String, required: true } },
  { _id: false },
);

const problemSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    difficulty: { type: String, enum: ['easy', 'medium', 'hard'], required: true, index: true },
    tags: [String],
    description: { type: String, required: true },
    inputFormat: String,
    outputFormat: String,
    constraints: String,
    samples: [{ input: String, output: String, explanation: String, _id: false }],
    hiddenTests: { type: [testCaseSchema], select: false },
    timeLimitMs: { type: Number, default: 2000 },
    memoryLimitMb: { type: Number, default: 256 },
    starterCode: { python: String, javascript: String, cpp: String, java: String },
    // Day 6: community challenges. author null = official problem (seeded; the only ones used in battles)
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    // public = listed in Practice · unlisted = only reachable through a contest (and by its author)
    visibility: { type: String, enum: ['public', 'unlisted'], default: 'public', index: true },
    // Weekly-contest reserve: official problems held back (unlisted) until a Weekly Contest uses them, then released
    pool: { type: String, enum: ['weekly', null], default: null, index: true },
    releasedAt: { type: Date, default: null },
    referenceSolution: { type: { language: String, code: String, _id: false }, select: false },
    // LeetCode contest remix: where a reworded problem came from. Host-only (never shown to solvers)
    remixedFrom: { type: { site: String, url: String, title: String, contest: String, _id: false }, select: false },
    // author's test generator (prints one random input for test number i), kept so tests can be regenerated
    generator: { type: { language: String, code: String, _id: false }, select: false },
    // where an imported problem came from (attribution): { site, url, title }
    source: { type: { site: String, url: String, title: String, _id: false }, default: undefined },
  },
  { timestamps: true },
);

problemSchema.methods.toSummary = function () {
  const author = this.author?.username ? { id: this.author._id.toString(), username: this.author.username } : null;
  return {
    id: this._id.toString(),
    slug: this.slug,
    title: this.title,
    difficulty: this.difficulty,
    tags: this.tags,
    official: !this.author,
    source: this.source?.url ? { site: this.source.site, url: this.source.url, title: this.source.title } : undefined,
    author,
    visibility: this.visibility ?? 'public',
  };
};
problemSchema.methods.toPublic = function () {
  return {
    ...this.toSummary(),
    description: this.description,
    inputFormat: this.inputFormat,
    outputFormat: this.outputFormat,
    constraints: this.constraints,
    samples: this.samples,
    timeLimitMs: this.timeLimitMs,
    memoryLimitMb: this.memoryLimitMb,
    starterCode: this.starterCode,
  };
};

export const Problem = mongoose.model('Problem', problemSchema);
