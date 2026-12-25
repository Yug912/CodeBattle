import { z } from 'zod';
import { User } from '../models/User.js';
import { signToken } from '../middleware/auth.js';
import { conflict, unauthorized, notFound } from '../utils/HttpError.js';

export const registerSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9_]{3,20}$/, 'Username must be 3-20 letters, numbers or _'),
  email: z.email('Invalid email').transform((e) => e.toLowerCase()),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  email: z.email('Invalid email').transform((e) => e.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

export async function register(req, res) {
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

export async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw notFound('User not found');
  res.json({ user: user.toPublic() });
}
