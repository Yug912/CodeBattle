import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';
import { Submission } from '../models/Submission.js';
import { Contest } from '../models/Contest.js';
import { Problem } from '../models/Problem.js';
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

  const [rankAbove, solved, matches, hosting] = await Promise.all([
    User.countDocuments({ rating: { $gt: user.rating } }),
    Submission.distinct('problemSlug', { user: user._id, verdict: 'AC' }),
    Match.find({ players: user._id }).sort({ endedAt: -1 }).limit(30).populate('players', 'username'),
    hostRecord(user._id, req.user?.id),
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
    hosting,
  });
}

const contestStatus = (c, now) => (now < c.startsAt ? 'upcoming' : now < c.endsAt ? 'running' : 'ended');

/**
 * A user's host record for their profile: contests they created, plus other people's contests that used a problem
 * they wrote ("contributed"). Counts include private contests; private ones are listed only for their owner.
 */
export async function hostRecord(userId, viewerId) {
  const isSelf = viewerId === userId.toString();
  const authored = await Problem.distinct('slug', { author: userId });
  const project = {
    slug: 1, title: 1, startsAt: 1, endsAt: 1, visibility: 1, owner: 1, weeklyNumber: 1,
    problems: { $size: '$problems' },
    participants: { $size: '$participants' },
    problemsUsed: { $size: { $filter: { input: '$problems', cond: { $in: ['$$this.slug', authored] } } } },
  };
  const [hosted, contributed] = await Promise.all([
    Contest.aggregate([{ $match: { owner: userId } }, { $project: project }, { $sort: { startsAt: -1 } }]),
    authored.length
      ? Contest.aggregate([
          { $match: { owner: { $ne: userId }, 'problems.slug': { $in: authored } } },
          { $project: project },
          { $sort: { startsAt: -1 } },
        ])
      : [],
  ]);
  const hostIds = [...new Set(contributed.map((c) => c.owner.toString()))];
  const hosts = new Map((await User.find({ _id: { $in: hostIds } }).select('username')).map((u) => [u.id, u.username]));

  const now = new Date();
  const toItem = (role) => (c) => ({
    slug: c.slug,
    title: c.title,
    role,
    host: role === 'host' ? undefined : (hosts.get(c.owner.toString()) ?? null),
    status: contestStatus(c, now),
    visibility: c.visibility,
    startsAt: c.startsAt,
    endsAt: c.endsAt,
    problems: c.problems,
    problemsUsed: role === 'host' ? undefined : c.problemsUsed,
    participants: c.participants,
  });
  const visible = (c) => isSelf || c.visibility === 'public';
  const contests = [...hosted.map(toItem('host')), ...contributed.map(toItem('contributor'))]
    .filter(visible)
    .sort((a, b) => new Date(b.startsAt) - new Date(a.startsAt))
    .slice(0, 50);

  return {
    hosted: hosted.length,
    contributed: contributed.length,
    completed: hosted.filter((c) => c.endsAt <= now).length,
    participants: hosted.reduce((n, c) => n + c.participants, 0), // people reached across contests you hosted
    problemsSet: hosted.reduce((n, c) => n + c.problems, 0),
    problemsAuthored: authored.length,
    contests,
  };
}

/** GET /internal/users/:id/rating: the player's current rating, for fair matchmaking (realtime service only) */
export async function internalRating(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw badRequest('Invalid user id');
  const user = await User.findById(req.params.id).select('rating');
  if (!user) throw notFound('User not found');
  res.json({ rating: user.rating });
}
