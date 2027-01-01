import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 20 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Google-only accounts have no password until they set one with "Forgot password"
    passwordHash: { type: String, required: function () { return !this.googleId; }, select: false },
    googleId: { type: String, unique: true, sparse: true, select: false },
    rating: { type: Number, default: 1200 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    draws: { type: Number, default: 0 },
  },
  { timestamps: true },
);
userSchema.index({ rating: -1, wins: -1 }); // leaderboard (Day 4)

userSchema.methods.setPassword = async function (password) {
  this.passwordHash = await bcrypt.hash(password, 10);
};
userSchema.methods.checkPassword = function (password) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(password, this.passwordHash);
};
userSchema.methods.toPublic = function () {
  return {
    id: this._id.toString(),
    username: this.username,
    email: this.email,
    rating: this.rating,
    wins: this.wins,
    losses: this.losses,
    draws: this.draws,
    createdAt: this.createdAt,
  };
};
/** Public profile: no email */
userSchema.methods.toProfile = function () {
  const { email, ...rest } = this.toPublic(); // eslint-disable-line no-unused-vars
  return rest;
};

export const User = mongoose.model('User', userSchema);
