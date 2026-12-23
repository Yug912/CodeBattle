import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../hooks/useNow';
import { formatDateTime } from '../lib/format';
import { liveStatus } from './ContestStatus';
import { ArrowRight, Check, Trophy } from 'lucide-react';

const isWeekly = (c) => c.slug.startsWith('weekly-contest-');

/** Finds the live weekly contest, or else the next upcoming one. null while loading or if none is scheduled. */
export function useNextWeekly() {
  const [contest, setContest] = useState(undefined);
  useEffect(() => {
    let alive = true;
    Promise.all([api.contests('running'), api.contests('upcoming')])
      .then(([r, u]) => {
        const next = [...r.contests, ...u.contests].filter(isWeekly).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0];
        if (alive) setContest(next ?? null);
      })
      .catch(() => alive && setContest(null));
    return () => {
      alive = false;
    };
  }, []);
  return contest;
}

function Segments({ ms }) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const parts = [
    [Math.floor(s / 86400), 'days'],
    [Math.floor((s % 86400) / 3600), 'hrs'],
    [Math.floor((s % 3600) / 60), 'min'],
    [s % 60, 'sec'],
  ];
  return (
    <div className="flex gap-1.5" role="timer" aria-label="Countdown">
      {parts.map(([v, label]) => (
        <div key={label} className="min-w-12 rounded-lg border border-zinc-800 bg-zinc-950/60 px-2 py-1.5 text-center">
          <div className="font-mono text-lg font-semibold tabular-nums leading-none">{String(v).padStart(2, '0')}</div>
          <div className="mt-1 text-[10px] uppercase tracking-wide text-zinc-500">{label}</div>
        </div>
      ))}
    </div>
  );
}

/**
 * Weekly Contest highlight with a live countdown.
 * variant "banner" (Contests page, wide) or "card" (Lobby sidebar).
 */
export default function WeeklyContestCard({ contest, variant = 'card' }) {
  const now = useNow(1000, !!contest);
  if (!contest) return null;
  const status = liveStatus(contest, now);
  if (status === 'ended') return null;
  const live = status === 'running';
  const target = new Date(live ? contest.endsAt : contest.startsAt).getTime();
  const mins = Math.round((new Date(contest.endsAt) - new Date(contest.startsAt)) / 60000);
  const banner = variant === 'banner';

  return (
    <Link
      to={`/contests/${contest.slug}`}
      className={`group relative block overflow-hidden rounded-xl border p-5 transition-colors ${
        live ? 'border-emerald-500/50 bg-emerald-500/[0.06] hover:border-emerald-400' : 'border-sky-500/30 bg-sky-500/[0.04] hover:border-sky-400/60'
      }`}
    >
      <div className={`pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full blur-3xl ${live ? 'bg-emerald-400/15' : 'bg-sky-400/10'}`} />
      <div className={`relative flex gap-4 ${banner ? 'flex-col sm:flex-row sm:items-center' : 'flex-col'}`}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide">
            {live ? (
              <span className="flex items-center gap-1.5 text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Live now
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-sky-300"><Trophy size={13} /> Next weekly contest</span>
            )}
          </div>
          <div className={`mt-1 font-bold group-hover:text-white ${banner ? 'text-xl' : 'text-lg'}`}>{contest.title}</div>
          <div className="mt-1 text-xs text-zinc-400">
            {formatDateTime(contest.startsAt)} · {mins} min · {contest.problemCount} problems
            {contest.participantCount > 0 && <> · {contest.participantCount} registered</>}
          </div>
        </div>
        <div className={banner ? 'sm:text-right' : ''}>
          <div className="mb-1.5 text-[11px] uppercase tracking-wide text-zinc-500">{live ? 'Ends in' : 'Starts in'}</div>
          <Segments ms={target - now} />
        </div>
        <span className={`${live ? 'btn-primary' : 'btn-secondary'} self-start ${banner ? 'sm:self-center' : 'w-full justify-center'}`}>
          {live ? <>Enter contest <ArrowRight size={15} /></> : contest.joined ? <><Check size={15} /> Registered</> : <>View & register <ArrowRight size={15} /></>}
        </span>
      </div>
    </Link>
  );
}
