import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useNow } from '../../hooks/useNow';
import { ContestClock, StatusBadge, liveStatus } from '../../components/ContestStatus';
import EmptyState from '../../components/EmptyState';
import { SkeletonRows } from '../../components/Skeleton';
import WeeklyContestCard, { useNextWeekly } from '../../components/WeeklyContestCard';
import { Check, Flag, Lock, Plus, ShieldCheck } from 'lucide-react';
import { usePageTitle } from '../../hooks/usePageTitle';

const TABS = [
  ['running', 'Live'],
  ['upcoming', 'Upcoming'],
  ['ended', 'Past'],
  ['mine', 'Mine'],
];
const EMPTY = {
  running: 'No contest is live right now.',
  upcoming: 'Nothing scheduled yet. Why not host one?',
  ended: 'No past contests yet.',
  mine: "Contests you create or join show up here.",
};

/** Day 6: browse contests */
export default function Contests() {
  usePageTitle('Contests');
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'running';
  const [list, setList] = useState(null);
  const [error, setError] = useState(null);
  const now = useNow(1000);
  const weekly = useNextWeekly();

  useEffect(() => {
    setList(null);
    setError(null);
    api.contests(tab).then(({ contests }) => setList(contests)).catch((e) => setError(e.message));
  }, [tab]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Contests</h1>
          <p className="mt-1 text-sm text-zinc-400">Timed rounds with a live leaderboard. Partial credit for every test you pass.</p>
        </div>
        <Link to="/contests/new" className="btn-primary ml-auto"><Plus size={16} /> Create contest</Link>
      </div>

      {weekly && (
        <div className="mt-6">
          <WeeklyContestCard contest={weekly} variant="banner" />
        </div>
      )}

      <div className="mt-6 flex gap-1 overflow-x-auto border-b border-zinc-800" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setParams({ tab: id })}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${tab === id ? 'border-zinc-100 text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {error && <p className="text-rose-400">{error}</p>}
        {!list && !error && <SkeletonRows rows={3} className="h-20" />}
        {list?.length === 0 && <EmptyState icon={Flag} title={EMPTY[tab]} action={<Link to="/contests/new" className="btn-primary"><Plus size={16} /> Create a contest</Link>}>Host a timed round with partial credit and a live leaderboard.</EmptyState>}
        <div className="grid gap-4 md:grid-cols-2">
          {list?.map((c) => (
            <Link key={c.slug} to={`/contests/${c.slug}`} className="card card-hover block">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={liveStatus(c, now)} />
                {c.visibility === 'private' && <span className="inline-flex items-center gap-1 text-xs text-zinc-400"><Lock size={12} /> Private</span>}
                {c.proctored && <span className="inline-flex items-center gap-1 text-xs text-amber-300"><ShieldCheck size={13} /> Proctored</span>}
                {c.isOwner && <span className="text-xs text-amber-300">Host</span>}
                {c.isModerator && <span className="text-xs text-amber-300">Moderator</span>}
                {c.joined && <span className="inline-flex items-center gap-1 text-xs text-emerald-300"><Check size={13} /> Joined</span>}
              </div>
              <h2 className="mt-2 text-lg font-semibold">{c.title}</h2>
              <p className="text-xs text-zinc-500">by {c.owner?.username ?? '—'} · {formatDateTime(c.startsAt)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-400">
                <ContestClock contest={c} />
                <span>{c.problemCount} problem{c.problemCount === 1 ? '' : 's'}</span>
                <span>{c.participantCount} participant{c.participantCount === 1 ? '' : 's'}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
