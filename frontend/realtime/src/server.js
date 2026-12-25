import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { Server } from 'socket.io';
import { config } from './config.js';
import { socketAuth } from './auth.js';
import { registerHandlers } from './handlers.js';
import { Presence } from './state/presence.js';
import { RoomStore } from './state/rooms.js';
import { MatchQueue } from './state/queue.js';

/**
 * Build the realtime server without listening (Day 5), so tests can start it in-process.
 * overrides: patch config (short timers, fake API URL…).
 */
export function createRealtimeServer(overrides = {}) {
  Object.assign(config, overrides);

  function json(res, status, body) {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  function checkInternalKey(req) {
    const given = Buffer.from(String(req.headers['x-internal-key'] ?? ''));
    const expected = Buffer.from(config.internalKey);
    return expected.length > 0 && given.length === expected.length && timingSafeEqual(given, expected);
  }

  function readBody(req, limit = 16 * 1024) {
    return new Promise((resolve, reject) => {
      let data = '';
      req.on('data', (c) => {
        data += c;
        if (data.length > limit) reject(new Error('too large'));
      });
      req.on('end', () => {
        try {
          resolve(data ? JSON.parse(data) : {});
        } catch (e) {
          reject(e);
        }
      });
    });
  }

  const queue = new MatchQueue({
    rangeStart: config.queueRangeStart,
    rangeStep: config.queueRangeStep,
    rangeEveryMs: config.queueRangeEverySec * 1000,
  });
  const state = { presence: new Presence(), rooms: new RoomStore(), queue };

  // Coalesce bursts: at most one contest:update per contest every 500 ms
  const pendingContest = new Map();
  function scheduleContestUpdate(slug) {
    if (pendingContest.has(slug)) return;
    pendingContest.set(
      slug,
      setTimeout(() => {
        pendingContest.delete(slug);
        io.to(`contest:${slug}`).emit('contest:update', { slug, at: Date.now() });
      }, 500),
    );
  }

  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');

    if (url.pathname === '/health') {
      return json(res, 200, {
        ok: true,
        online: state.presence.list().length,
        rooms: state.rooms.rooms.size,
        queued: state.queue.entries.length,
      });
    }

    // ---- internal endpoints (called by the API only) ----
    if (url.pathname.startsWith('/internal/')) {
      if (!checkInternalKey(req)) return json(res, 401, { ok: false, error: 'bad internal key' });

      // GET /internal/rooms/:id → the API uses this to check a battle submission
      const roomMatch = url.pathname.match(/^\/internal\/rooms\/([A-Za-z0-9]+)$/);
      if (req.method === 'GET' && roomMatch) {
        const room = state.rooms.get(roomMatch[1]);
        if (!room) return json(res, 404, { ok: false, error: 'Room not found' });
        return json(res, 200, { ok: true, room: state.rooms.toState(room) });
      }

      // POST /internal/contest-update → a contest submission was judged (Day 6). Throttled per contest.
      if (req.method === 'POST' && url.pathname === '/internal/contest-update') {
        try {
          const { slug } = await readBody(req);
          if (!/^[a-z0-9-]{3,80}$/.test(String(slug))) return json(res, 400, { ok: false, error: 'bad slug' });
          scheduleContestUpdate(slug);
          return json(res, 200, { ok: true });
        } catch {
          return json(res, 400, { ok: false, error: 'bad body' });
        }
      }

      // POST /internal/submission → a battle submission was judged
      if (req.method === 'POST' && url.pathname === '/internal/submission') {
        try {
          const body = await readBody(req);
          const result = state.battle.onSubmission(body);
          return json(res, result.ok ? 200 : 409, result);
        } catch {
          return json(res, 400, { ok: false, error: 'bad body' });
        }
      }
    }

    json(res, 404, { ok: false, error: 'not found' });
  });

  const io = new Server(httpServer, {
    cors: { origin: config.clientOrigin, credentials: true },
    // Day 3: built-in recovery replays missed events after a brief network blip (< 2 min)
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false },
  });
  io.use(socketAuth);
  const handlers = registerHandlers(io, state);

  return {
    httpServer,
    io,
    state,
    listen: (port = config.port) => new Promise((r) => httpServer.listen(port, () => r(httpServer.address().port))),
    close: () =>
      new Promise((r) => {
        handlers.stop(); // matchmaking timer
        io.close(() => r());
      }),
  };
}
