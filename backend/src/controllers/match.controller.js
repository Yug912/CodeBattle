import mongoose from 'mongoose';
import { z } from 'zod';
import { Match } from '../models/Match.js';
import { User } from '../models/User.js';
import { notFound, badRequest } from '../utils/HttpError.js';
import { eloDeltas } from '../services/elo.js';

const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');

export const recordSchema = z.object({
  roomId: z.string().min(1),
  problemSlug: z.string().min(1),
  players: z.array(objectId).min(1).max(2),
  winnerId: objectId.nullable(),
  reason: z.enum(['solved', 'timeout', 'forfeit']),
  startedAt: z.number(),
  endedAt: z.number(),
  progress: z.record(z.string(), z.any()).optional(),
  // CPU opponent (unranked): players = [the human], winnerId = the human or null, botWon = the bot solved/won
  bot: z.object({ username: z.string().trim().min(1).max(40), rating: z.number().int().min(0).max(5000) }).optional(),
  botWon: z.boolean().optional(),
});

/** POST /internal/matches. Called by realtime when a battle ends. Idempotent per roomId. */
export async function recordMatch(req, res) {
  const b = req.valid.body;
  if (b.winnerId && !b.players.includes(b.winnerId)) throw badRequest('Winner is not a player');
  if (b.bot && b.players.length !== 1) throw badRequest('A bot match has exactly one human player');
  if (!b.bot && b.botWon) throw badRequest('botWon needs a bot');
  if (b.botWon && b.winnerId) throw badRequest('Only one side can win');

  const result = await Match.updateOne(
    { roomId: b.roomId },
    {
      $setOnInsert: {
        roomId: b.roomId,
        problemSlug: b.problemSlug,
        players: b.players,
        winner: b.winnerId,
        reason: b.reason,
        progress: b.progress,
        startedAt: new Date(b.startedAt),
        endedAt: new Date(b.endedAt),
        bot: b.bot ?? null,
        botWon: !!b.botWon,
      },
    },
    { upsert: true },
  );

  // Only rate the first time (retries are no-ops). Rated only for real 1v1 games: bot matches are unranked.
  if (result.upsertedCount === 1 && !b.bot && b.players.length === 2 && b.players[0] !== b.players[1]) {
    await applyRatings(b);
  }
  const match = await Match.findOne({ roomId: b.roomId });
  res.status(result.upsertedCount ? 201 : 200).json({ match: match.toPublic() });
}

/** Elo + W/L/D for both players, stored on the match so the UI can show "+16 / -16". */
async function applyRatings({ roomId, players, winnerId }) {
  const [a, b] = await Promise.all(players.map((id) => User.findById(id)));
  if (!a || !b) return;
  const scoreA = winnerId == null ? 0.5 : winnerId === a.id ? 1 : 0;
  const d = eloDeltas(a.rating, b.rating, scoreA);
  const outcome = (score) => (score === 1 ? 'wins' : score === 0 ? 'losses' : 'draws');
  await Promise.all([
    User.updateOne({ _id: a._id }, { $inc: { rating: d.a, [outcome(scoreA)]: 1 } }),
    User.updateOne({ _id: b._id }, { $inc: { rating: d.b, [outcome(1 - scoreA)]: 1 } }),
  ]);
  const ratingChanges = {
    [a.id]: { before: a.rating, after: a.rating + d.a, delta: d.a },
    [b.id]: { before: b.rating, after: b.rating + d.b, delta: d.b },
  };
  await Match.updateOne({ roomId }, { $set: { ratingChanges } });
}

export async function getMatch(req, res) {
  if (!mongoose.isValidObjectId(req.params.id)) throw notFound('Match not found');
  const match = await Match.findById(req.params.id).populate('players', 'username').populate('winner', 'username');
  if (!match) throw notFound('Match not found');
  res.json({ match: match.toPublic() });
}

export async function myMatches(req, res) {
  const matches = await Match.find({ players: req.user.id })
    .sort({ endedAt: -1 })
    .limit(20)
    .populate('players', 'username');
  res.json({ matches: matches.map((m) => m.toPublic()) });
}
