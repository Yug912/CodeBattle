import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket, useSocketEvent } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { api } from '../lib/api';
import { formatClock, plural } from '../lib/format';
import { ArrowRight, CheckCircle2, DoorOpen, Gauge, History, Radio, Swords, Target, Users, Zap } from 'lucide-react';
import Avatar, { TierBadge } from '../components/Avatar';
import EmptyState from '../components/EmptyState';
import BotBadge from '../components/BotBadge';
import { usePageTitle } from '../hooks/usePageTitle';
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
  const [range, setRange] = useState(null); // { rating, min, max } from the server while searching
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [matches, setMatches] = useState([]);
  const [problems, setProblems] = useState(null);
  const weekly = useNextWeekly();
  const now = useNow(1000, !!queuedAt);
  const connected = status === 'connected';
  const waited = queuedAt ? Math.max(0, now - queuedAt) : 0; // the clock can lag the join by up to a second
  usePageTitle('Lobby');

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

  // Fair matchmaking: the server sends the current rating range, which widens while we wait
  useSocketEvent('queue:status', (s) => setRange(s));

  const joinQueue = guard(async () => {
    const res = await emit('queue:join', { difficulty });
    if (res.matched || res.queued === false) return;
    setQueuedAt(Date.now());
    if (res.min != null) setRange({ rating: res.rating, min: res.min, max: res.max, botWaitSec: res.botWaitSec });
  });
  const leaveQueue = guard(async () => {
    await emit('queue:leave');
    setQueuedAt(null);
    setRange(null);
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

  const games = user.wins + user.losses + user.draws;
  const solved = problems?.filter((p) => p.status === 'solved').length;
  const others = online.filter((u) => u.userId !== user.id);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      {/* Greeting + stats strip */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar name={user.username} size="lg" />
          <div>
            <p className="text-sm text-zinc-400">Welcome back</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Ready to battle, {user.username}?</h1>
          </div>
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={Gauge} label="Rating" value={user.rating} extra={<TierBadge rating={user.rating} />} />
        <Stat icon={Swords} label="Record" value={`${user.wins}-${user.losses}-${user.draws}`} extra={<span className="text-xs text-zinc-400">W-L-D</span>} />
        <Stat icon={Target} label="Win rate" value={games ? `${Math.round((user.wins / games) * 100)}%` : '—'} extra={<span className="text-xs text-zinc-400">{plural(games, 'battle')}</span>} />
        <Stat icon={CheckCircle2} label="Solved" value={solved ?? '—'} extra={problems && <span className="text-xs text-zinc-400">of {problems.length}</span>} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {currentRoomId && (
            <div className="card flex items-center justify-between border-emerald-500/40 bg-emerald-500/[0.04]">
              <span className="flex items-center gap-2 text-sm"><DoorOpen size={16} className="text-emerald-400" /> You're in room <b className="font-mono">{currentRoomId}</b>.</span>
              <Link to={`/room/${currentRoomId}`} className="btn-primary py-1.5">Back to room</Link>
            </div>
          )}

          <div className="card relative space-y-5 overflow-hidden">
            <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />
            <div>
              <h2 className="flex items-center gap-2 text-lg font-semibold"><Swords size={18} className="text-emerald-400" /> Find a match</h2>
              <p className="mt-1 text-sm text-zinc-400">Same problem, two coders, one winner. First to pass every hidden test wins.</p>
            </div>
            <div>
              <div className="label">Difficulty</div>
              <div className="inline-flex rounded-lg border border-line bg-surface-0/60 p-1" role="radiogroup" aria-label="Difficulty">
                {DIFFS.map((d) => (
                  <button
                    key={d}
                    role="radio"
                    aria-checked={difficulty === d}
                    onClick={() => setDifficulty(d)}
                    disabled={!!queuedAt}
                    className={`focus-ring rounded-md px-3.5 py-1.5 text-sm capitalize transition ${difficulty === d ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-400 hover:text-white'}`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            {queuedAt ? (
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-4">
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-400" />
                  </span>
                  <span data-testid="queue-status">
                    {range ? <>Searching <span className="font-mono tabular">{range.min}–{range.max}</span></> : 'Searching for an opponent…'}{' '}
                    <span className="font-mono text-zinc-400 tabular">· {formatClock(waited)}</span>
                    {range?.botWaitSec > 0 && range.botWaitSec * 1000 > waited && (
                      <span className="block text-xs text-zinc-500" data-testid="bot-hint">
                        No one around? A CPU opponent <BotBadge /> joins in {formatClock(range.botWaitSec * 1000 - waited)} (unranked)
                      </span>
                    )}
                  </span>
                </div>
                <button className="btn-secondary" onClick={leaveQueue} disabled={busy}>Cancel</button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button className="btn-primary flex-1 whitespace-nowrap px-5 py-3 text-base sm:flex-none sm:px-7" onClick={joinQueue} disabled={!connected || busy || !!currentRoomId}>
                  <Zap size={18} /> Quick match
                </button>
                <button className="btn-secondary flex-1 whitespace-nowrap px-5 py-3 text-base sm:flex-none sm:px-6" onClick={createRoom} disabled={!connected || busy || !!currentRoomId}>
                  <Users size={18} /> Private room
                </button>
              </div>
            )}

            <form onSubmit={joinRoom} className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
              <span className="mr-1 text-sm text-zinc-400">Have a code?</span>
              <input
                className="input max-w-40 font-mono uppercase tracking-widest"
                placeholder="ABC123"
                aria-label="Room code"
                maxLength={6}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
              />
              <button className="btn-secondary" disabled={!connected || busy || !joinCode.trim()}>Join <ArrowRight size={15} /></button>
            </form>
            {!connected && <p className="text-xs text-amber-400">Connecting to the realtime server…</p>}
          </div>

          <div className="card p-0">
            <h2 className="flex items-center gap-2 border-b border-line px-5 py-4 font-semibold"><History size={17} className="text-zinc-400" /> Recent battles</h2>
            {matches.length === 0 ? (
              <div className="p-5">
                <EmptyState icon={Swords} title="No battles yet" action={<button className="btn-primary" onClick={joinQueue} disabled={!connected || busy || !!currentRoomId || !!queuedAt}><Zap size={16} /> Start your first battle</button>}>
                  Your wins, losses and rating changes will show up here.
                </EmptyState>
              </div>
            ) : (
              <ul className="divide-y divide-line text-sm">
                {matches.map((m) => {
                  const opp = m.bot ? { username: m.bot.username } : m.players.find((p) => p.id !== user.id);
                  // a CPU win is a loss, not a draw
                  const res = m.winnerId === user.id ? 'Win' : m.botWon ? 'Loss' : m.winnerId == null ? 'Draw' : 'Loss';
                  const delta = m.ratingChanges?.[user.id]?.delta;
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                      <span className={`w-12 rounded-md py-0.5 text-center text-xs font-semibold ${res === 'Win' ? 'bg-emerald-500/10 text-emerald-300' : res === 'Loss' ? 'bg-rose-500/10 text-rose-300' : 'bg-zinc-500/10 text-zinc-300'}`}>
                        {res}
                      </span>
                      <Avatar name={opp?.username ?? '?'} size="xs" />
                      <span className="min-w-0 truncate">
                        vs <b className="font-medium">{opp?.username ?? '—'}</b> {m.bot && <BotBadge />} <span className="text-zinc-400">· {m.problemSlug}</span>
                      </span>
                      <span className="ml-auto shrink-0 text-xs text-zinc-400">{m.unranked ? `${m.reason} · unranked` : m.reason}</span>
                      {delta != null && (
                        <span className={`w-10 shrink-0 text-right font-mono text-xs tabular ${delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-zinc-400'}`}>
                          {delta > 0 ? '+' : ''}{delta}
                        </span>
                      )}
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
              <span className="flex items-center gap-2"><Radio size={16} className="text-emerald-400" /> Online now</span>
              <span className="rounded-full bg-zinc-800 px-2 text-xs font-normal text-zinc-400 tabular">{online.length}</span>
            </h2>
            {others.length === 0 ? (
              <p className="text-sm text-zinc-400">
                Nobody else is online. Create a private room and send the code to a friend.
              </p>
            ) : (
              <ul className="-mx-2 max-h-64 space-y-0.5 overflow-y-auto text-sm">
                {online.map((u) => (
                  <li key={u.userId}>
                    <Link to={`/u/${u.username}`} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white/[0.04]">
                      <Avatar name={u.username} size="xs" online />
                      <span className="truncate">{u.username}</span>
                      {u.userId === user.id && <span className="text-xs text-zinc-500">you</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, extra }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400"><Icon size={14} /> {label}</div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tracking-tight tabular">{value}</span>
        {extra}
      </div>
    </div>
  );
}
