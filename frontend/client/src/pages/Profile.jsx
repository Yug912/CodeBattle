import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { SkeletonLine, SkeletonRows } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import RatingChart from '../components/RatingChart';
import { CalendarDays, CheckCircle2, Gauge, History, LineChart, Swords, Target } from 'lucide-react';
import Avatar, { TierBadge } from '../components/Avatar';
import BotBadge from '../components/BotBadge';
import { plural } from '../lib/format';
import { usePageTitle } from '../hooks/usePageTitle';

const RESULT_CLS = { win: 'bg-emerald-500/10 text-emerald-300', loss: 'bg-rose-500/10 text-rose-300', draw: 'bg-zinc-500/10 text-zinc-300' };

function Stat({ icon: Icon, label, value, sub }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400"><Icon size={14} /> {label}</div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-zinc-400">{sub}</div>}
    </div>
  );
}

export default function Profile() {
  const { username } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  usePageTitle(username);
  useEffect(() => {
    setData(null);
    setError(null);
    api.profile(username).then(setData).catch((e) => setError(e.message));
  }, [username]);

  if (error) return <div className="mx-auto max-w-4xl px-4 py-8 text-rose-400">{error}</div>;

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <SkeletonLine className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => <SkeletonLine key={i} className="h-24" />)}
        </div>
        <SkeletonLine className="h-36" />
        <SkeletonRows rows={4} />
      </div>
    );
  }

  const { user, stats, recentMatches, ratingHistory } = data;
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <div className="card relative flex flex-wrap items-center gap-5 overflow-hidden p-6">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />
        <Avatar name={user.username} size="xl" />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight">{user.username}</h1>
            <TierBadge rating={user.rating} />
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-400">
            <CalendarDays size={14} /> Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={Gauge} label="Rating" value={user.rating} sub={`Rank #${stats.rank}`} />
        <Stat icon={Swords} label="Record" value={`${user.wins}-${user.losses}-${user.draws}`} sub="W-L-D" />
        <Stat icon={Target} label="Win rate" value={stats.matches ? `${stats.winRate}%` : '—'} sub={plural(stats.matches, 'battle')} />
        <Stat icon={CheckCircle2} label="Solved" value={stats.solved} sub="unique problems" />
      </div>

      <div className="card mt-6">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><LineChart size={17} className="text-zinc-400" /> Rating history</h2>
        <RatingChart points={ratingHistory} />
      </div>

      <div className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><History size={17} className="text-zinc-400" /> Recent battles</h2>
        {recentMatches.length === 0 ? (
          <EmptyState icon={Swords} title="No battles yet">Head to the lobby and press Quick match.</EmptyState>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface-1/60 text-sm">
            {recentMatches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className={`w-12 rounded-md py-0.5 text-center text-xs font-semibold capitalize ${RESULT_CLS[m.result]}`}>{m.result}</span>
                <span>
                  vs{' '}
                  {m.opponent?.bot ? (
                    <span className="inline-flex items-center gap-1.5 font-medium"><Avatar name={m.opponent.username} size="xs" />{m.opponent.username} <BotBadge /></span>
                  ) : m.opponent ? (
                    <Link className="inline-flex items-center gap-1.5 font-medium hover:text-emerald-400" to={`/u/${m.opponent.username}`}><Avatar name={m.opponent.username} size="xs" />{m.opponent.username}</Link>
                  ) : '—'}
                </span>
                <Link to={`/problems/${m.problemSlug}`} className="text-zinc-400 hover:text-zinc-200">{m.problemSlug}</Link>
                <span className="text-xs text-zinc-500">{m.unranked ? `${m.reason} · unranked` : m.reason}</span>
                <span className="ml-auto flex items-center gap-3">
                  {m.ratingDelta != null && (
                    <span className={`font-mono tabular ${m.ratingDelta > 0 ? 'text-emerald-400' : m.ratingDelta < 0 ? 'text-rose-400' : 'text-zinc-400'}`}>
                      {m.ratingDelta > 0 ? '+' : ''}{m.ratingDelta}
                    </span>
                  )}
                  <span className="text-xs text-zinc-500">{new Date(m.endedAt).toLocaleDateString()}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
