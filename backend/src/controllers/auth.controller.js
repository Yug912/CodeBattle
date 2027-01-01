import crypto from 'node:crypto';
import { z } from 'zod';
import { User } from '../models/User.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { signToken } from '../middleware/auth.js';
import { MailLimitError, mailDayFull, mailLimitReached, sendMail } from '../services/mailer.js';
import { verifyGoogleIdToken, GoogleTokenError, googleEnabled } from '../services/googleAuth.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { badRequest, conflict, unauthorized, notFound, HttpError } from '../utils/HttpError.js';

const usernameField = z.string().trim().regex(/^[a-zA-Z0-9_]{3,20}$/, 'Username must be 3-20 letters, numbers or _');

export const registerSchema = z.object({
  username: usernameField,
  email: z.email('Invalid email').transform((e) => e.toLowerCase()),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  email: z.email('Invalid email').transform((e) => e.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

/**
 * Can new accounts sign up with the email form? With Google sign-in set up, new accounts sign up with
 * Google (a real, verified email) unless EMAIL_SIGNUP=on; without Google the form stays open.
 */
export const emailSignupOpen = () => env.emailSignup === 'on' || (env.emailSignup !== 'off' && !googleEnabled());

const passwordField = z.string().min(6, 'Password must be at least 6 characters').max(128);

export async function register(req, res) {
  if (!emailSignupOpen()) {
    throw new HttpError(403, 'New accounts sign up with Google, so every email is real. You can set a password after signing up.');
  }
  const { username, email, password } = req.valid.body;
  const existing = await User.findOne({ $or: [{ email }, { username }] }).collation({ locale: 'en', strength: 2 });
  if (existing) throw conflict(existing.email === email ? 'Email already in use' : 'Username already taken');
  const user = new User({ username, email });
  await user.setPassword(password);
  await user.save();
  res.status(201).json({ token: signToken(user), user: user.toPublic() });
}

export async function login(req, res) {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await user.checkPassword(password))) throw unauthorized('Invalid email or password');
  res.json({ token: signToken(user), user: user.toPublic() });
}

/** Which sign-in options this server offers (the Google button needs the client ID) */
export function providers(_req, res) {
  res.json({ google: googleEnabled() ? { clientId: env.googleClientId } : null, emailSignup: emailSignupOpen() });
}

// a new Google user picks a username: the first call returns needsUsername, the second sends the same credential + username
export const googleSchema = z.object({
  credential: z.string().min(20).max(4096),
  username: usernameField.optional(),
  password: passwordField.optional(), // optional: lets a new Google user also log in with email + password
});

/** A free username from a Google name or email, e.g. "Priya Sharma" -> "priya_sharma", "priya_sharma2" */
async function freeUsername(name, email) {
  let base = (name || email.split('@')[0]).normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase().slice(0, 16);
  if (base.length < 3) base = `user_${base}`.slice(0, 16);
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base}${i + 1}`.slice(0, 20);
    if (!(await User.exists({ username: candidate }).collation({ locale: 'en', strength: 2 }))) return candidate;
  }
  return `${base.slice(0, 12)}_${crypto.randomBytes(3).toString('hex')}`;
}

/**
 * Continue with Google: log in, link Google to the account that already uses that email
 * (Google has verified the email), or, for someone new, create an account once they've chosen a
 * username (no password). Without a username, a new user gets { needsUsername, suggestedUsername }.
 */
export async function google(req, res) {
  if (!googleEnabled()) throw new HttpError(503, "Google sign-in isn't set up on this server");
  let g;
  try {
    g = await verifyGoogleIdToken(req.valid.body.credential);
  } catch (e) {
    if (e instanceof GoogleTokenError) throw unauthorized(e.message);
    logger.error({ err: e.message }, 'Google sign-in check failed');
    throw new HttpError(503, "Couldn't reach Google to check your sign-in. Try again, or log in with your password.");
  }
  let user = await User.findOne({ googleId: g.sub });
  let created = false;
  if (!user) {
    user = await User.findOne({ email: g.email }).select('+googleId');
    if (user) {
      if (user.googleId && user.googleId !== g.sub) throw conflict('This email is linked to a different Google account');
      user.googleId = g.sub;
      await user.save();
    } else {
      const { username } = req.valid.body;
      if (!username) {
        return res.json({ needsUsername: true, suggestedUsername: await freeUsername(g.name, g.email), email: g.email, name: g.name });
      }
      if (await User.exists({ username }).collation({ locale: 'en', strength: 2 })) throw conflict('Username already taken');
      user = new User({ username, email: g.email, googleId: g.sub });
      if (req.valid.body.password) await user.setPassword(req.valid.body.password);
      try {
        await user.save();
      } catch (e) {
        if (e?.code === 11000) throw conflict(e.keyPattern?.username ? 'Username already taken' : 'This Google account already has an account');
        throw e;
      }
      created = true;
    }
  }
  res.status(created ? 201 : 200).json({ token: signToken(user), user: user.toPublic(), created });
}

/** Your own account: the public fields plus how you sign in (only ever sent to you) */
const account = (user) => ({ ...user.toPublic(), google: !!user.googleId, hasPassword: !!user.passwordHash });

export async function me(req, res) {
  const user = await User.findById(req.user.id).select('+googleId +passwordHash');
  if (!user) throw notFound('User not found');
  res.json({ user: account(user) });
}

export const updateMeSchema = z
  .object({
    username: usernameField.optional(),
    newPassword: passwordField.optional(),
    currentPassword: z.string().max(128).optional(),
  })
  .refine((b) => b.username !== undefined || b.newPassword !== undefined, { message: 'Nothing to change' });

/**
 * Change your username and/or set your password. Setting a first password (a Google account) needs
 * nothing else; changing an existing one needs the current password. Returns a fresh token.
 */
export async function updateMe(req, res) {
  const { username, newPassword, currentPassword } = req.valid.body;
  const user = await User.findById(req.user.id).select('+googleId +passwordHash');
  if (!user) throw notFound('User not found');
  if (newPassword !== undefined) {
    if (user.passwordHash && !(await user.checkPassword(currentPassword ?? ''))) {
      throw new HttpError(400, 'Your current password is wrong');
    }
    await user.setPassword(newPassword);
    if (username === undefined || username === user.username) await user.save();
  }
  if (username !== undefined && username !== user.username) {
    const clash = await User.findOne({ username, _id: { $ne: user._id } }).collation({ locale: 'en', strength: 2 }).select('_id');
    if (clash) throw conflict('Username already taken');
    user.username = username; // a change of capitals only (amy → Amy) is fine too
    try {
      await user.save();
    } catch (e) {
      if (e?.code === 11000) throw conflict('Username already taken');
      throw e;
    }
  }
  res.json({ token: signToken(user), user: account(user) });
}

// ---------------------------------------------------------------- forgot password (6-digit code by email)
const CODE_TTL_MS = 10 * 60_000; // a code works for 10 minutes
const RESEND_MS = 60_000; // a new code at most once a minute
const MAX_ATTEMPTS = 5; // wrong guesses before the code stops working
const email = z.email('Invalid email').transform((e) => e.toLowerCase());

export const forgotSchema = z.object({ email });
export const resetSchema = z.object({
  email,
  code: z.string().trim().regex(/^\d{6}$/, 'The code is 6 digits'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

// keyed with the server secret, so a leaked database doesn't reveal codes
const hashCode = (userId, code) => crypto.createHmac('sha256', env.jwtSecret).update(`${userId}:${code}`).digest('hex');
const SENT = 'If an account uses that email, we sent it a 6-digit code. It works for 10 minutes.';
const MAIL_LIMIT = () =>
  new HttpError(
    503,
    googleEnabled()
      ? "We've sent too many emails today, so we can't send a code right now. Log in with Continue with Google instead (use the Google account with this email), or try again tomorrow."
      : "We've sent too many emails today, so we can't send a code right now. Try again tomorrow, or ask the organiser for help.",
    [{ code: 'mail_limit', google: googleEnabled() }],
  );

/** POST /auth/forgot-password: always the same answer, so it doesn't reveal which emails have accounts */
export async function forgotPassword(req, res) {
  // checked before the lookup, so the answer is the same whether or not the email has an account
  if (await mailDayFull()) {
    mailLimitReached(); // tells the admin, once a day
    throw MAIL_LIMIT();
  }
  const user = await User.findOne({ email: req.valid.body.email });
  if (!user) return res.json({ message: SENT });
  const now = Date.now();
  const existing = await PasswordReset.findOne({ user: user._id });
  if (existing && now - existing.sentAt.getTime() < RESEND_MS) {
    const wait = Math.ceil((RESEND_MS - (now - existing.sentAt.getTime())) / 1000);
    throw new HttpError(429, `Wait ${wait} seconds before asking for a new code`);
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await PasswordReset.findOneAndUpdate(
    { user: user._id },
    { codeHash: hashCode(user._id, code), attempts: 0, sentAt: new Date(now), expiresAt: new Date(now + CODE_TTL_MS) },
    { upsert: true },
  );
  try {
    await sendMail({
      to: user.email,
      subject: `Your CodeBattle code: ${code}`,
      text: `Hi ${user.username},\n\nYour code to reset your CodeBattle password is ${code}. It works for 10 minutes.\n\nIf you didn't ask for this, ignore this email: your password stays the same.`,
      html: `<p>Hi ${user.username},</p><p>Your code to reset your CodeBattle password is</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>It works for 10 minutes. If you didn't ask for this, ignore this email: your password stays the same.</p>`,
    });
  } catch (e) {
    await PasswordReset.deleteOne({ user: user._id });
    if (e instanceof MailLimitError) throw MAIL_LIMIT();
    logger.error({ err: e.message }, 'password reset email failed');
    throw new HttpError(503, "We couldn't send the email right now. Try again in a few minutes.");
  }
  res.json({ message: SENT });
}

/** POST /auth/reset-password: check the code, set the new password and log in */
export async function resetPassword(req, res) {
  const { email: addr, code, password } = req.valid.body;
  const wrong = badRequest('That code is wrong or has expired. Ask for a new one.');
  const user = await User.findOne({ email: addr }).select('+passwordHash');
  if (!user) throw wrong;
  // count the guess first (atomic), so parallel guesses can't get past the limit
  const reset = await PasswordReset.findOneAndUpdate(
    { user: user._id, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true },
  );
  if (!reset) throw wrong;
  const a = Buffer.from(reset.codeHash, 'hex');
  const b = Buffer.from(hashCode(user._id, code), 'hex');
  if (!crypto.timingSafeEqual(a, b)) {
    const left = MAX_ATTEMPTS - reset.attempts;
    throw badRequest(left > 0 ? `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'That code is wrong. Ask for a new one.');
  }
  // one use only: whoever deletes it first gets to reset
  const used = await PasswordReset.deleteOne({ _id: reset._id });
  if (!used.deletedCount) throw wrong;
  await user.setPassword(password);
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
}
