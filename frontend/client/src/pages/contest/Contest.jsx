import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { miniMarkdown, formatDateTime, formatDuration } from '../../lib/format';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useNow } from '../../hooks/useNow';
import { useContestLive } from '../../hooks/useContestLive';
import { ContestClock, StatusBadge, liveStatus } from '../../components/ContestStatus';
import DifficultyBadge from '../../components/DifficultyBadge';
import Spinner from '../../components/Spinner';
import ContestLeaderboard from './ContestLeaderboard';
import { useContestShell } from './ContestShell';
import { Ban, Check, Download, Lock, ShieldCheck } from 'lucide-react';
import { leaderboardXlsx, exportFileName } from '../../lib/leaderboardExport';
import { downloadBlob } from '../../lib/testZip';
import { usePageTitle } from '../../hooks/usePageTitle';

/** Day 6: contest home. Overview, join, problems, live standings. */
export default function Contest() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'problems';
  const { user } = useAuth();
  const toast = useToast();
  const [extending, setExtending] = useState(false);

  // host team: give everyone more time, e.g. after a network or server problem
  async function extend(minutes) {
    if (!window.confirm(`Add ${minutes} minutes to the contest for everyone?`)) return;
    setExtending(true);
    try {
      const current = Math.round((new Date(contest.endsAt) - new Date(contest.startsAt)) / 60_000);
      const { contest: c } = await api.updateContest(slug, { durationMinutes: current + minutes });
      toast.success(`Extended by ${minutes} minutes. It now ends at ${new Date(c.endsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`);
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setExtending(false);
    }
  }
  const navigate = useNavigate();
  const { contest, board, error, refresh, skewMs } = useContestLive(slug);
  usePageTitle(contest?.title ?? 'Contest');
  const shell = useContestShell();
  const { proctor } = shell;
  const [code, setCode] = useState(params.get('code') ?? '');
  const [joining, setJoining] = useState(false);
  const now = useNow(1000) + skewMs;
  const lastStatus = useRef();

  // When the clock crosses the start/end, refetch so problems unlock right on time
  const status = contest ? liveStatus(contest, now) : null;
  useEffect(() => {
    if (status && lastStatus.current && status !== lastStatus.current) refresh();
    lastStatus.current = status;
  }, [status, refresh]);

  if (error && !contest) return <div className="mx-auto max-w-4xl px-4 py-10 text-rose-400">{error}</div>;
  if (!contest) return <Spinner full label="Loading contest…" />;

  const canJoin = !contest.canManage && !contest.joined && status !== 'ended';
  const inviteLink = `${window.location.origin}/contests/${contest.slug}${contest.joinCode ? `?code=${contest.joinCode}` : ''}`;

  async function join(e) {
    e?.preventDefault();
    setJoining(true);
    try {
      await api.joinContest(slug, code.trim() || undefined);
      toast.success(status === 'running' ? 'Joined. Good luck!' : "You're registered. See you at the start!");
      await Promise.all([refresh(), shell.refresh()]); // the shell switches proctoring on
    } catch (err) {
      toast.error(err.message);
    } finally {
      setJoining(false);
    }
  }

  async function remove() {
    if (!confirm('Delete this contest?')) return;
    try {
      await api.deleteContest(slug);
      toast.success('Contest deleted');
      navigate('/contests?tab=mine');
    } catch (err) {
      toast.error(err.message);
    }
  }

  const myRow = board?.rows.find((r) => r.user.id === user.id);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      {!proctor.active && <Link to="/contests" className="text-sm text-zinc-400 hover:text-white">← All contests</Link>}

      <div className="mt-3 flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={status} />
            {contest.visibility === 'private' && <span className="inline-flex items-center gap-1 text-xs text-zinc-400"><Lock size={12} /> Private</span>}
            {contest.proctored && <span className="inline-flex items-center gap-1 text-xs text-amber-300"><ShieldCheck size={13} /> Proctored</span>}
          </div>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{contest.title}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Hosted by <Link to={`/u/${contest.owner?.username}`} className="hover:text-zinc-300">{contest.owner?.username}</Link> ·{' '}
            {formatDateTime(contest.startsAt)} → {formatDateTime(contest.endsAt)} ({formatDuration(new Date(contest.endsAt) - new Date(contest.startsAt))})
          </p>
        </div>
        <div className="card min-w-56 p-4 text-center">
          <ContestClock contest={contest} skewMs={skewMs} big />
          <div className="mt-1 text-xs text-zinc-500">
            {contest.participantCount} participant{contest.participantCount === 1 ? '' : 's'} · {contest.totalPoints} pts total
          </div>
          {myRow && (
            <div className="mt-2 text-sm">
              You: <b className="font-mono">{myRow.score}</b> pts · {myRow.disqualified ? <b className="text-rose-400">DQ</b> : <>rank <b>#{myRow.rank}</b></>}
            </div>
          )}
          {contest.proctored && contest.me && (
            <div className={`mt-1 text-xs ${proctor.warnings ? 'text-rose-300' : 'text-zinc-500'}`}>
              Warnings {Math.max(proctor.warnings, contest.me.warnings)}/{contest.maxWarnings}
            </div>
          )}
        </div>
      </div>

      {/* Join / host panel */}
      <div className="mt-6 space-y-3">
        {canJoin && (
          <form onSubmit={join} className="card flex flex-wrap items-center gap-3 border-emerald-500/30">
            <span className="text-sm">
              {status === 'running' ? 'This contest is live.' : 'Register now and the problems unlock at the start.'}
              {!contest.proctored && (
                <span className="mt-1 block text-xs text-zinc-400">Copy, paste and right-click are disabled while the contest is live.</span>
              )}
              {contest.proctored && (
                <span className="mt-1 block text-xs text-amber-300">
                  <ShieldCheck size={13} className="inline -mt-px" /> Proctored: full screen required. Leaving it, switching tabs or switching windows gives a warning, and {contest.maxWarnings} warnings remove you. Copy & paste are disabled.
                </span>
              )}
            </span>
            {contest.visibility === 'private' && (
              <input className="input w-40 font-mono uppercase" placeholder="JOIN CODE" value={code} onChange={(e) => setCode(e.target.value)} maxLength={16} required />
            )}
            <button className="btn-primary ml-auto" disabled={joining}>{joining ? 'Joining…' : status === 'running' ? 'Join & start' : 'Register'}</button>
          </form>
        )}
        {proctor.disqualified && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm text-rose-200">
            <Ban size={15} className="mr-1.5 inline -mt-px" />
            {contest.me?.removedFor === 'away'
              ? `You were removed from this contest for being away from its tab for more than ${contest.maxAwaySec} seconds.`
              : `You were removed from this contest after ${contest.maxWarnings} proctoring warnings.`}{' '}
            Your past submissions stay, but you're not ranked.
            {status !== 'ended' && (
              <span className="mt-1 block" data-testid="contact-host">
                Think this was a mistake? Contact the host,{' '}
                <Link to={`/u/${contest.owner?.username}`} className="font-semibold underline">{contest.owner?.username}</Link>. They can let you back in.
              </span>
            )}
          </div>
        )}
        {contest.joined && status !== 'ended' && !proctor.disqualified && (
          <div className="rounded-lg bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300"><Check size={15} className="mr-1 inline -mt-px" />You're in. {status === 'upcoming' ? 'Problems unlock when the countdown hits zero.' : 'Pick a problem below.'}</div>
        )}
        {contest.canManage && (
          <div className="card flex flex-wrap items-center gap-3 border-amber-500/30 text-sm">
            <span className="text-amber-300">{contest.isOwner ? "You're hosting." : `You're a moderator${contest.owner ? ` (host: ${contest.owner.username})` : ''}.`}</span>
            <span className="text-zinc-400">The host team sees everything but isn't ranked.</span>
            <button
              type="button"
              className="btn-secondary py-1.5"
              onClick={() => navigator.clipboard?.writeText(inviteLink).then(() => toast.success('Invite link copied'))}
            >
              Copy invite link
            </button>
            {contest.joinCode && <span className="font-mono text-zinc-300">Code: {contest.joinCode}</span>}
            {status === 'running' && (
              <span className="flex items-center gap-1" data-testid="extend-time">
                <span className="text-zinc-400">Extend:</span>
                {[5, 10, 15, 30].map((m) => (
                  <button key={m} type="button" className="btn-secondary px-2 py-1" disabled={extending} onClick={() => extend(m)}>
                    +{m} min
                  </button>
                ))}
              </span>
            )}
            <span className="ml-auto flex gap-2">
              {status !== 'ended' && <Link to={`/contests/${slug}/edit`} className="btn-secondary py-1.5">Edit</Link>}
              {status === 'upcoming' && contest.isOwner && <button type="button" className="btn py-1.5 text-rose-400 hover:bg-rose-500/10" onClick={remove}>Delete</button>}
            </span>
          </div>
        )}
      </div>

      <div className="mt-6 flex gap-1 border-b border-zinc-800" role="tablist">
        {[
          ['problems', 'Problems'],
          ['leaderboard', `Leaderboard${board?.rows.length ? ` (${board.rows.length})` : ''}`],
          ['about', 'About'],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams((p) => ({ ...Object.fromEntries(p), tab: id }))}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === id ? 'border-zinc-100 text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'problems' &&
          (contest.problems ? (
            <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800">
              {contest.problems.map((p) => {
                const my = p.my;
                const full = my && my.score >= p.points;
                return (
                  <li key={p.slug}>
                    <Link to={`/contests/${slug}/p/${p.slug}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-zinc-900">
                      <span className="w-8 font-mono text-zinc-500">P{p.index + 1}</span>
                      <span className="font-medium">{p.title}</span>
                      {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
                      <span className="ml-auto flex items-center gap-3 text-sm">
                        {my && (
                          <span className={`font-mono ${full ? 'text-emerald-300' : my.score > 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                            {full && <Check size={13} className="mr-1 inline -mt-px" />}{my.score} / {p.points}
                          </span>
                        )}
                        {!my && <span className="font-mono text-zinc-400">{p.points} pts</span>}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="card text-center text-zinc-400">
              {status === 'upcoming' ? (
                <><Lock size={14} className="mr-1 inline -mt-px" />Problems unlock in <b className="font-mono text-zinc-200">{formatDuration(new Date(contest.startsAt) - now)}</b>.</>
              ) : (
                <>Join the contest to see its {contest.problemCount} problems.</>
              )}
            </div>
          ))}
        {tab === 'leaderboard' && contest.canManage && status === 'ended' && board?.rows.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-end gap-2">
            {board.judging > 0 && <span className="text-xs text-amber-300">Available once the last {board.judging} submissions are judged</span>}
            <button
              type="button"
              className="btn py-1.5"
              disabled={board.judging > 0}
              onClick={async () => {
                try {
                  downloadBlob(await leaderboardXlsx(contest, board), exportFileName(contest));
                } catch {
                  toast.error("Couldn't create the Excel file");
                }
              }}
            >
              <Download size={14} className="mr-1 inline -mt-px" />Download Excel
            </button>
          </div>
        )}
        {tab === 'leaderboard' && (
          <ContestLeaderboard
            data={board}
            meId={user.id}
            host={contest.canManage && status !== 'ended' ? { slug, maxWarnings: contest.maxWarnings ?? 3, onChanged: refresh } : null}
          />
        )}
        {tab === 'about' && (
          <div className="card">
            {contest.description ? (
              <div className="prose-problem text-sm" dangerouslySetInnerHTML={{ __html: miniMarkdown(contest.description) }} />
            ) : (
              <p className="text-sm text-zinc-500">No description.</p>
            )}
            <h3 className="mt-5 text-sm font-semibold">Scoring</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-400">
              <li>Every submission scores <b>points × tests passed ÷ total tests</b>, so partial solutions count.</li>
              <li>Your best submission per problem counts; resubmitting never lowers your score.</li>
              <li>Ties go to whoever reached their score first.</li>
              <li>Only submissions made while the contest is live count.</li>
              <li>Copy, cut, paste, right-click and drag-and-drop are disabled while the contest is live.</li>
            </ul>
            {contest.proctored && (
              <>
                <h3 className="mt-5 flex items-center gap-1.5 text-sm font-semibold"><ShieldCheck size={15} /> Proctoring</h3>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-zinc-400">
                  <li>The contest runs in full screen. The navigation bar is hidden.</li>
                  <li>Leaving full screen, switching tabs or windows, reloading, or leaving the contest page gives a warning (events in the same second count once).</li>
                  <li>After <b>{contest.maxWarnings}</b> warnings you're removed: no more submissions, no rejoining, shown as DQ.</li>
                  <li>Copy, cut, paste, right-click and drag-and-drop are disabled.</li>
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
