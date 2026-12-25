/**
 * Battle lifecycle (Day 2 + Day 3):
 *   waiting → (both ready) → countdown 3-2-1 → in_progress → finished
 * Ends when: first AC ("solved"), the timer runs out ("timeout", most tests passed wins, tie = draw),
 * or a player leaves or stays disconnected for 30 s ("forfeit").
 */
import { config } from './config.js';
import { logger } from './logger.js';
import { createBots, isBot } from './bot.js';

const roomChannel = (id) => `room:${id}`;

export function createBattle(io, { rooms }) {
  const toRoom = (room) => io.to(roomChannel(room.id));
  const emitRoom = (room) => toRoom(room).emit('room:state', rooms.toState(room));

  async function api(path, { method = 'GET', body } = {}) {
    const res = await fetch(`${config.apiUrl}${path}`, {
      method,
      signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', 'x-internal-key': config.internalKey },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`API ${method} ${path} → ${res.status}`);
    return res.json();
  }

  const bots = createBots({ battle: { onSubmission: (...args) => onSubmission(...args) }, api });

  async function pickProblem(room) {
    const exclude = room.players.filter((p) => !isBot(p)).map((p) => p.userId).join(',');
    try {
      const { problem } = await api(`/problems/random?difficulty=${room.difficulty}&excludeSolvedBy=${exclude}`);
      return problem.slug;
    } catch (err) {
      logger.warn({ err: err.message, roomId: room.id }, 'could not fetch problem');
      return null;
    }
  }

  function cancelCountdown(room) {
    clearInterval(room.countdownTimer);
    room.countdownTimer = null;
    if (room.status === 'countdown') room.status = 'waiting';
  }

  function maybeStartCountdown(room) {
    if (room.status !== 'waiting' || !rooms.bothReady(room)) return;
    room.status = 'countdown';
    let seconds = config.countdownSec;
    emitRoom(room);
    toRoom(room).emit('room:countdown', { seconds });
    room.countdownTimer = setInterval(async () => {
      seconds -= 1;
      if (seconds > 0) return toRoom(room).emit('room:countdown', { seconds });
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
      if (room.status !== 'countdown') return;
      const slug = await pickProblem(room);
      if (room.status !== 'countdown') return; // someone unreadied while we were fetching
      if (!slug) {
        room.status = 'waiting';
        room.players.forEach((p) => (p.ready = false));
        emitRoom(room);
        return toRoom(room).emit('room:error', { error: 'Could not load a problem. Is the API running?' });
      }
      start(room, slug);
    }, 1000);
  }

  function start(room, slug) {
    room.status = 'in_progress';
    room.problemSlug = slug;
    room.startedAt = Date.now();
    room.durationSec = config.battleDurationSec;
    room.progress = Object.fromEntries(
      room.players.map((p) => [p.userId, { passed: 0, total: 0, verdict: null, attempts: 0 }]),
    );
    room.endTimer = setTimeout(() => endByTimeout(room), room.durationSec * 1000);
    logger.info({ roomId: room.id, problem: slug }, 'battle started');
    emitRoom(room);
    toRoom(room).emit('battle:start', {
      roomId: room.id,
      problemSlug: slug,
      startedAt: room.startedAt,
      durationSec: room.durationSec,
    });
    bots.onStart(room).catch((err) => logger.error({ err: err.message, roomId: room.id }, 'bot failed to start'));
  }

  function endByTimeout(room) {
    if (room.status !== 'in_progress') return;
    const [a, b] = room.players.map((p) => ({ id: p.userId, passed: room.progress[p.userId]?.passed ?? 0 }));
    const winnerId = !b ? a?.id ?? null : a.passed === b.passed ? null : a.passed > b.passed ? a.id : b.id;
    end(room, winnerId, 'timeout');
  }

  function forfeit(room, loserId) {
    if (room.status !== 'in_progress') return;
    const winner = room.players.find((p) => p.userId !== loserId);
    end(room, winner?.userId ?? null, 'forfeit');
  }

  function end(room, winnerId, reason) {
    if (room.status !== 'in_progress') return;
    room.status = 'finished';
    room.endedAt = Date.now();
    room.winnerId = winnerId;
    room.endReason = reason;
    clearTimeout(room.endTimer);
    room.players.forEach((p) => clearTimeout(p.graceTimer));
    bots.clear(room);
    rooms.finish(room, config.finishedRoomTtlMs);
    logger.info({ roomId: room.id, winnerId, reason }, 'battle ended');
    emitRoom(room);
    toRoom(room).emit('battle:end', { roomId: room.id, winnerId, reason, progress: room.progress });

    // Record the match through the API (fire and forget, retried once)
    const bot = room.players.find(isBot);
    const body = {
      roomId: room.id,
      problemSlug: room.problemSlug,
      // CPU opponent: only the human is a player (the API takes user ids); the bot and who won are stored apart
      players: room.players.filter((p) => !isBot(p)).map((p) => p.userId),
      winnerId: bot && winnerId === bot.userId ? null : winnerId,
      reason,
      startedAt: room.startedAt,
      endedAt: room.endedAt,
      progress: room.progress,
      ...(bot && { bot: { username: bot.username, rating: bot.rating }, botWon: winnerId === bot.userId }),
    };
    api('/internal/matches', { method: 'POST', body })
      .catch(() => new Promise((r) => setTimeout(r, 2000)).then(() => api('/internal/matches', { method: 'POST', body })))
      .then(({ match }) => {
        // Day 4: push the Elo result so the result modal can show "+16" (bot matches are unranked: id only)
        if (bot && match?.id) {
          room.matchId = match.id;
          return toRoom(room).emit('battle:rated', { roomId: room.id, matchId: match.id, ratingChanges: {}, unranked: true });
        }
        if (!match?.ratingChanges) return;
        room.ratingChanges = match.ratingChanges;
        room.matchId = match.id;
        toRoom(room).emit('battle:rated', { roomId: room.id, matchId: match.id, ratingChanges: match.ratingChanges });
      })
      .catch((err) => logger.error({ err: err.message, roomId: room.id }, 'failed to record match'));
  }

  /** Called by POST /internal/submission after the API has judged a battle submission */
  function onSubmission({ roomId, userId, verdict, passed, total }) {
    const room = rooms.get(roomId);
    if (!room) return { ok: false, error: 'Room not found' };
    if (room.status !== 'in_progress') return { ok: false, error: 'Battle not in progress' };
    if (!room.players.some((p) => p.userId === userId)) return { ok: false, error: 'Not a player' };
    const prev = room.progress[userId] ?? { passed: 0, attempts: 0 };
    room.progress[userId] = {
      passed: Math.max(prev.passed, passed), // best attempt so far
      total,
      verdict,
      attempts: prev.attempts + 1,
    };
    toRoom(room).emit('battle:progress', { userId, ...room.progress[userId] });
    if (verdict === 'AC') end(room, userId, 'solved');
    else emitRoom(room);
    return { ok: true };
  }

  function markDisconnected(room, userId, onGraceExpired) {
    const p = room.players.find((x) => x.userId === userId);
    if (!p) return;
    p.connected = false;
    const grace = room.status === 'in_progress' ? config.battleGraceMs : config.waitingGraceMs;
    p.disconnectDeadline = Date.now() + grace;
    if (room.status === 'countdown') cancelCountdown(room);
    clearTimeout(p.graceTimer);
    p.graceTimer = setTimeout(onGraceExpired, grace);
    emitRoom(room);
  }

  function markConnected(room, userId) {
    const p = room.players.find((x) => x.userId === userId);
    if (!p || p.connected) return;
    p.connected = true;
    p.disconnectDeadline = undefined;
    clearTimeout(p.graceTimer);
    emitRoom(room);
  }

  return { emitRoom, cancelCountdown, maybeStartCountdown, onSubmission, forfeit, markConnected, markDisconnected, end, bots };
}
