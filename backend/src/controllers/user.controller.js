import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';
import { Submission } from '../models/Submission.js';
import { badRequest, notFound } from '../utils/HttpError.js';

export const leaderboardQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

/** GET /leaderboard: top players by rating, then wins (Day 4) */
export async function leaderboard(req, res) {
  const { limit } = req.valid.query;
  const users = await User.find().sort({ rating: -1, wins: -1, createdAt: 1 }).limit(limit);
  res.json({
    players: users.map((u, i) => ({ rank: i + 1, ...u.toProfile() })),
  });
}

/** GET /users/:username: public profile, stats, recent matches, rating history (Day 4) */
export async function profile(req, res) {
  const user = await User.findOne({ username: req.params.username }).collation({ locale: 'en', strength: 2 });
  if (!user) throw notFound('User not found');

  const [rankAbove, solved, matches] = await Promise.all([
    User.countDocuments({ rating: { $gt: user.rating } }),
    Submission.distinct('problemSlug', { user: user._id, verdict: 'AC' }),
    Match.find({ players: user._id }).sort({ endedAt: -1 }).limit(30).populate('players', 'username'),
  ]);

  const id = user.id;
  const total = user.wins + user.losses + user.draws;
  const recentMatches = matches.map((m) => {
    const pub = m.toPublic();
    const opponent = pub.bot ? { username: pub.bot.username, rating: pub.bot.rating, bot: true } : (pub.players.find((p) => p.id !== id) ?? null);
    return {
      id: pub.id,
      problemSlug: pub.problemSlug,
      opponent,
      unranked: pub.unranked,
      result: pub.winnerId === id ? 'win' : pub.botWon ? 'loss' : pub.winnerId == null ? 'draw' : 'loss',
      reason: pub.reason,
      ratingDelta: pub.ratingChanges?.[id]?.delta ?? null,
      ratingAfter: pub.ratingChanges?.[id]?.after ?? null,
      endedAt: pub.endedAt,
    };
  });

  // Oldest → newest for charting, starting from the first known "before"
  const ratingHistory = [...matches]
    .reverse()
    .filter((m) => m.ratingChanges?.[id])
    .map((m) => ({ at: m.endedAt, rating: m.ratingChanges[id].after }));
  const firstBefore = matches.at(-1)?.ratingChanges?.[id]?.before;
  if (ratingHistory.length && firstBefore != null) {
    ratingHistory.unshift({ at: matches.at(-1).startedAt, rating: firstBefore });
  }

  res.json({
    user: user.toProfile(),
    stats: {
      rank: rankAbove + 1,
      matches: total,
      winRate: total ? Math.round((user.wins / total) * 100) : 0,
      solved: solved.length,
    },
    recentMatches: recentMatches.slice(0, 20),
    ratingHistory,
  });
}

/** GET /internal/users/:id/rating: the player's current rating, for fair matchmaking (realtime service only) */
export async function internalRating(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw badRequest('Invalid user id');
  const user = await User.findById(req.params.id).select('rating');
  if (!user) throw notFound('User not found');
  res.json({ rating: user.rating });
}
