import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket, useSocketEvent } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import ProblemView from '../components/ProblemView';
import Workspace from '../components/Workspace';
import Chat from '../components/Chat';
import BattleHeader from '../components/BattleHeader';
import ResultModal from '../components/ResultModal';
import BotBadge from '../components/BotBadge';
import Spinner from '../components/Spinner';
import DifficultyBadge from '../components/DifficultyBadge';
import { play } from '../lib/sound';
import { CheckCircle2, FileText, Hourglass, MessagesSquare } from 'lucide-react';
import Panel from '../components/Panel';
import Avatar from '../components/Avatar';
import IconBadge from '../components/IconBadge';
import { usePageTitle } from '../hooks/usePageTitle';

export default function Room() {
  usePageTitle('Battle');
  const { roomId: rawId } = useParams();
  const roomId = rawId.toUpperCase();
  const { user, refreshUser } = useAuth();
  const { emit, status, connectCount, setCurrentRoomId } = useSocket();
  const toast = useToast();
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  const [error, setError] = useState(null);
  const [countdown, setCountdown] = useState(null);
  const [messages, setMessages] = useState([]);
  const [problem, setProblem] = useState(null);
  const [result, setResult] = useState(null);
  const [showResult, setShowResult] = useState(false);
  const [ratingChanges, setRatingChanges] = useState(null);
  const [mobileTab, setMobileTab] = useState('problem'); // Day 4: small screens show one panel at a time
  // Monaco measures itself when it mounts, so on phones we mount it the first time the Code tab is opened
  const [editorMounted, setEditorMounted] = useState(() => window.matchMedia?.('(min-width: 1024px)').matches ?? true);
  useEffect(() => {
    if (mobileTab === 'code') setEditorMounted(true);
  }, [mobileTab]);

  // (Re)join on mount and after every reconnect (Day 3: restores state after a refresh or network drop)
  useEffect(() => {
    if (status !== 'connected') return;
    let cancelled = false;
    emit('room:join', { roomId })
      .then(({ room }) => {
        if (cancelled) return;
        setRoom(room);
        setError(null);
        if (room.status !== 'finished') setCurrentRoomId(room.id);
        if (room.status === 'finished' && room.endReason) {
          setResult({ winnerId: room.winnerId ?? null, reason: room.endReason });
          if (room.ratingChanges) setRatingChanges(room.ratingChanges);
        }
      })
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, connectCount, status === 'connected']);

  // Load the problem once the battle has one
  useEffect(() => {
    if (!room?.problemSlug || problem?.slug === room.problemSlug) return;
    api.problem(room.problemSlug).then(({ problem }) => setProblem(problem)).catch((e) => toast.error(e.message));
  }, [room?.problemSlug, problem?.slug, toast]);

  useSocketEvent('room:state', (state) => state.id === roomId && setRoom(state));
  useSocketEvent('room:countdown', ({ seconds }) => {
    setCountdown(seconds);
    play('tick');
  });
  useSocketEvent('room:chat', (m) => setMessages((prev) => [...prev.slice(-199), m]));
  useSocketEvent('battle:start', () => {
    setCountdown(null);
    setMobileTab('problem');
    play('start');
    toast.info('Battle started. Good luck!');
  });
  useSocketEvent('battle:progress', ({ userId, verdict, passed, total }) => {
    if (userId === user.id) return;
    const opp = room?.players.find((p) => p.userId === userId)?.username ?? 'Opponent';
    toast.push(`${opp}: ${verdict} (${passed}/${total})`, verdict === 'AC' ? 'warning' : 'info', 2500);
  });
  useSocketEvent('battle:rated', (payload) => {
    if (payload.roomId !== roomId) return;
    setRatingChanges(payload.ratingChanges);
    refreshUser().catch(() => {});
  });
  useSocketEvent('battle:end', (payload) => {
    if (payload.roomId !== roomId) return;
    setResult(payload);
    setShowResult(true);
    setCurrentRoomId(null);
    refreshUser().catch(() => {});
  });

  // The countdown overlay only shows during the countdown status
  useEffect(() => {
    if (room && room.status !== 'countdown') setCountdown(null);
  }, [room?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  // Warn before closing the tab mid-battle
  useEffect(() => {
    if (room?.status !== 'in_progress') return;
    const h = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [room?.status]);

  const leave = useCallback(async () => {
    if (room?.status === 'in_progress' && !confirm('Leaving now counts as a forfeit. Leave anyway?')) return;
    try {
      await emit('room:leave', { roomId });
    } catch {
      /* already gone */
    }
    setCurrentRoomId(null);
    navigate('/');
  }, [room?.status, emit, roomId, navigate, setCurrentRoomId]);

  const toggleReady = async () => {
    const me = room.players.find((p) => p.userId === user.id);
    try {
      await emit('room:ready', { roomId, ready: !me?.ready });
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (error) {
    return (
      <div className="mx-auto mt-20 max-w-md px-4 text-center">
        <p className="text-lg text-rose-400">{error}</p>
        <button className="btn-secondary mt-4" onClick={() => navigate('/')}>Back to lobby</button>
      </div>
    );
  }
  if (!room) return <Spinner full label="Joining room…" />;

  // ---------- Battle view ----------
  if (room.status === 'in_progress' || room.status === 'finished') {
    const finished = room.status === 'finished';
    return (
      <div className="flex h-[calc(100vh-3rem)] flex-col">
        <BattleHeader room={room} meId={user.id} onLeave={finished ? () => navigate('/') : leave} />
        {finished && !showResult && result && (
          <button onClick={() => setShowResult(true)} className="bg-zinc-800 py-1 text-sm text-zinc-300 hover:bg-zinc-700">
            Battle over. Show result.
          </button>
        )}
        {!problem ? (
          <Spinner full label="Loading problem…" />
        ) : (
          <>
            {/* Mobile: one panel at a time. Everything stays mounted, so the editor keeps its state. */}
            <div className="flex border-b border-zinc-800 text-sm lg:hidden" role="tablist">
              {[
                ['problem', 'Problem'],
                ['code', 'Code'],
                ['chat', `Chat${messages.length ? ` (${messages.length})` : ''}`],
              ].map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mobileTab === id}
                  onClick={() => setMobileTab(id)}
                  className={`flex-1 py-2 ${mobileTab === id ? 'border-b-2 border-zinc-100 text-white' : 'text-zinc-500'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 bg-workspace p-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <div className={`${mobileTab === 'code' ? 'hidden' : 'flex'} min-h-0 flex-col gap-2 lg:flex`}>
                <Panel
                  className={`${mobileTab === 'problem' ? 'flex' : 'hidden'} flex-1 lg:flex`}
                  tabs={[['description', 'Description', FileText]]}
                  bodyClassName="overflow-y-auto"
                >
                  <ProblemView problem={problem} />
                </Panel>
                <Panel
                  className={`${mobileTab === 'chat' ? 'flex flex-1' : 'hidden'} lg:flex lg:h-52 lg:flex-none lg:shrink-0`}
                  tabs={[['chat', `Chat${messages.length ? ` (${messages.length})` : ''}`, MessagesSquare]]}
                >
                  <Chat roomId={roomId} messages={messages} meId={user.id} />
                </Panel>
              </div>
              <div className={`${mobileTab === 'code' ? 'block' : 'hidden'} min-h-0 lg:block`}>
                {editorMounted && (
                  <Workspace problem={problem} scope={roomId} roomId={finished ? undefined : roomId} disabled={finished} />
                )}
              </div>
            </div>
          </>
        )}
        <ResultModal
          result={showResult ? result : null}
          meId={user.id}
          players={room.players}
          ratingChanges={ratingChanges}
          unranked={!!room.unranked}
          onClose={() => setShowResult(false)}
          onLobby={() => navigate('/')}
        />
      </div>
    );
  }

  // ---------- Waiting room ----------
  const me = room.players.find((p) => p.userId === user.id);
  const slots = [...room.players, ...Array(Math.max(0, 2 - room.players.length)).fill(null)];

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Room <span className="font-mono text-emerald-400">{room.id}</span></h1>
        <DifficultyBadge difficulty={room.difficulty} />
        <button
          className="text-xs text-zinc-400 hover:text-white"
          onClick={() => navigator.clipboard?.writeText(room.id).then(() => toast.success('Room code copied'))}
        >
          Copy code
        </button>
        <button className="btn-secondary ml-auto" onClick={leave}>Leave</button>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {slots.map((p, i) =>
              p ? (
                <div key={p.userId} className={`card flex flex-col items-center text-center transition ${p.ready ? 'border-emerald-500/50 bg-emerald-500/[0.04]' : ''}`}>
                  <Avatar name={p.username} size="lg" online={p.connected} />
                  <div className="mt-3 font-semibold">
                    {p.username} {p.isBot && <BotBadge />} {p.userId === user.id && <span className="text-zinc-500">(you)</span>}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">{p.isBot ? `CPU opponent · rated ${p.rating}` : p.userId === room.hostId ? 'Host' : 'Challenger'}</div>
                  <div className={`mt-3 text-sm font-medium ${!p.connected ? 'text-amber-400' : p.ready ? 'text-emerald-400' : 'text-zinc-400'}`}>
                    {!p.connected ? 'Disconnected…' : p.ready ? <span className="inline-flex items-center gap-1"><CheckCircle2 size={15} /> Ready</span> : 'Not ready'}
                  </div>
                </div>
              ) : (
                <div key={`empty-${i}`} className="card flex flex-col items-center justify-center border-dashed text-center text-zinc-500">
                  <IconBadge icon={Hourglass} tone="muted" size="md" className="animate-pulse" />
                  <div className="mt-3 text-sm">Waiting for an opponent</div>
                  <div className="mt-1 text-xs">Share the code <b className="font-mono">{room.id}</b></div>
                </div>
              ),
            )}
          </div>
          <button
            className={`${me?.ready ? 'btn-secondary' : 'btn-primary'} w-full py-3 text-base`}
            onClick={toggleReady}
            disabled={status !== 'connected'}
          >
            {me?.ready ? 'Cancel ready' : "I'm ready"}
          </button>
          <p className="text-center text-xs text-zinc-500">
            {room.unranked ? 'No one else was around, so a CPU opponent joined. It is always ready. Unranked practice match: your rating and record won\'t change.' : 'The battle starts when both players are ready.'}
          </p>
        </div>
        <div className="card h-80 p-0"><Chat roomId={roomId} messages={messages} meId={user.id} /></div>
      </div>

      {countdown != null && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div key={countdown} className="animate-ping text-9xl font-black text-emerald-400 [animation-iteration-count:1]">
            {countdown}
          </div>
        </div>
      )}
    </div>
  );
}
