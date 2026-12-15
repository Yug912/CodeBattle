import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { api } from '../lib/api';
import { formatClock } from '../lib/format';
import WeeklyContestCard, { useNextWeekly } from '../components/WeeklyContestCard';
import DailyProblemCard from '../components/DailyProblemCard';

const DIFFS = ['any', 'easy', 'medium', 'hard'];

export default function Lobby() {
  const { user } = useAuth();
  const { emit, status, online, currentRoomId, setCurrentRoomId } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState('any');
  const [queuedAt, setQueuedAt] = useState(null);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState([]);
  const [problems, setProblems] = useState(null);
  const weekly = useNextWeekly();
  const now = useNow(1000, !!queuedAt);
  const connected = status === 'connected';

  useEffect(() => {
    api.myMatches().then(({ matches }) => setMatches(matches)).catch(() => {});
    api.problems().then(({ problems }) => setProblems(problems)).catch(() => {});
  }, []);

  // Leave the queue when navigating away (match:found navigates for us)
  useEffect(
    () => () => {
      if (queuedAt) emit('queue:leave').catch(() => {});
    },
    [queuedAt, emit],
  );

  const guard = (fn) => async (...args) => {
    setBusy(true);
    try {
      await fn(...args);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const joinQueue = guard(async () => {
    const res = await emit('queue:join', { difficulty });
    if (!res.matched) setQueuedAt(Date.now());
  });
  const leaveQueue = guard(async () => {
    await emit('queue:leave');
    setQueuedAt(null);
  });
  const createRoom = guard(async () => {
    const { room } = await emit('room:create', { difficulty: difficulty === 'any' ? 'easy' : difficulty });
    setCurrentRoomId(room.id);
    navigate(`/room/${room.id}`);
  });
  const joinRoom = guard(async (e) => {
    e.preventDefault();
    const code = joinCode.trim().toUpperCase();
    if (!code) return;
    const { room } = await emit('room:join', { roomId: code });
    setCurrentRoomId(room.id);
    navigate(`/room/${room.id}`);
  });

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Ready to battle, {user.username}?</h1>
          <p className="mt-1 text-zinc-400">Same problem, two coders, one winner. First to pass every hidden test wins.</p>
        </div>

        {currentRoomId && (
          <div className="card flex items-center justify-between border-emerald-500/40">
            <span className="text-sm">You're in room <b className="font-mono">{currentRoomId}</b>.</span>
            <Link to={`/room/${currentRoomId}`} className="btn-primary py-1.5">Back to room</Link>
          </div>
        )}

        <div className="card space-y-4">
          <div>
            <div className="label">Difficulty</div>
            <div className="flex flex-wrap gap-2">
              {DIFFS.map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  disabled={!!queuedAt}
                  className={`rounded-lg border px-3 py-1.5 text-sm capitalize ${difficulty === d ? 'border-emerald-500 bg-emerald-500/10 text-emerald-300' : 'border-zinc-700 text-zinc-300 hover:border-zinc-500'}`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {queuedAt ? (
            <div className="flex items-center justify-between rounded-lg bg-zinc-800/60 p-4">
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 animate-ping rounded-full bg-emerald-400" />
                <span>Searching for an opponent… <span className="font-mono text-zinc-400">{formatClock(now - queuedAt)}</span></span>
              </div>
              <button className="btn-secondary" onClick={leaveQueue} disabled={busy}>Cancel</button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              <button className="btn-primary flex-1 whitespace-nowrap px-4 py-3 text-base sm:flex-none sm:px-6" onClick={joinQueue} disabled={!connected || busy || !!currentRoomId}>
                ⚡ Quick match
              </button>
              <button className="btn-secondary flex-1 whitespace-nowrap px-4 py-3 text-base sm:flex-none sm:px-6" onClick={createRoom} disabled={!connected || busy || !!currentRoomId}>
                Private room
              </button>
            </div>
          )}

          <form onSubmit={joinRoom} className="flex gap-2 border-t border-zinc-800 pt-4">
            <input
              className="input max-w-48 font-mono uppercase"
              placeholder="ROOM CODE"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
            />
            <button className="btn-secondary" disabled={!connected || busy || !joinCode.trim()}>Join</button>
          </form>
          {!connected && <p className="text-xs text-amber-400">Connecting to the realtime server…</p>}
        </div>

        <div className="card">
          <h2 className="mb-3 font-semibold">Recent battles</h2>
          {matches.length === 0 ? (
            <p className="text-sm text-zinc-500">No battles yet. Your history will show up here.</p>
          ) : (
            <ul className="divide-y divide-zinc-800 text-sm">
              {matches.map((m) => {
                const opp = m.players.find((p) => p.id !== user.id);
                const res = m.winnerId == null ? 'Draw' : m.winnerId === user.id ? 'Win' : 'Loss';
                return (
                  <li key={m.id} className="flex items-center justify-between py-2">
                    <span>vs <b>{opp?.username ?? '—'}</b> · <span className="text-zinc-400">{m.problemSlug}</span></span>
                    <span className={res === 'Win' ? 'text-emerald-400' : res === 'Loss' ? 'text-rose-400' : 'text-zinc-400'}>
                      {res} <span className="text-zinc-500">({m.reason})</span>
                      {m.ratingChanges?.[user.id] && (
                        <span className="ml-2 font-mono">
                          {m.ratingChanges[user.id].delta > 0 ? '+' : ''}{m.ratingChanges[user.id].delta}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
        {weekly && <WeeklyContestCard contest={weekly} />}
        <DailyProblemCard problems={problems} />
        <div className="card">
          <h2 className="mb-3 flex items-center justify-between font-semibold">
            Online now <span className="rounded-full bg-zinc-800 px-2 text-xs font-normal text-zinc-400">{online.length}</span>
          </h2>
          {online.filter((u) => u.userId !== user.id).length === 0 ? (
            <p className="text-sm text-zinc-500">
              Nobody else is online. Create a private room and send the code to a friend.
            </p>
          ) : (
            <ul className="max-h-64 space-y-2 overflow-y-auto text-sm">
              {online.map((u) => (
                <li key={u.userId} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <Link to={`/u/${u.username}`} className="hover:text-emerald-300">{u.username}</Link>
                  {u.userId === user.id && <span className="text-zinc-500">(you)</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
