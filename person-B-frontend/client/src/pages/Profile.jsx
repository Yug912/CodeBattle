import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { SkeletonLine, SkeletonRows } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import RatingChart from '../components/RatingChart';

const RESULT_CLS = { win: 'text-emerald-400', loss: 'text-rose-400', draw: 'text-zinc-400' };

function Stat({ label, value, sub }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className="text-2xl font-bold">{value}</div>
      {sub && <div className="text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}

export default function Profile() {
  const { username } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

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
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-2xl font-bold text-emerald-300">
          {user.username[0].toUpperCase()}
        </div>
        <div>
          <h1 className="text-2xl font-bold">{user.username}</h1>
          <p className="text-sm text-zinc-500">Joined {new Date(user.createdAt).toLocaleDateString()}</p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Rating" value={user.rating} sub={`Rank #${stats.rank}`} />
        <Stat label="Record" value={`${user.wins}-${user.losses}-${user.draws}`} sub="W-L-D" />
        <Stat label="Win rate" value={`${stats.winRate}%`} sub={`${stats.matches} battles`} />
        <Stat label="Solved" value={stats.solved} sub="unique problems" />
      </div>

      <div className="card mt-6">
        <h2 className="mb-3 font-semibold">Rating history</h2>
        <RatingChart points={ratingHistory} />
      </div>

      <div className="mt-6">
        <h2 className="mb-3 font-semibold">Recent battles</h2>
        {recentMatches.length === 0 ? (
          <EmptyState icon="⚔️" title="No battles yet">Head to the lobby and press Quick match.</EmptyState>
        ) : (
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800 text-sm">
            {recentMatches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <span className={`w-12 font-semibold capitalize ${RESULT_CLS[m.result]}`}>{m.result}</span>
                <span>
                  vs{' '}
                  {m.opponent ? (
                    <Link className="font-medium hover:text-emerald-400" to={`/u/${m.opponent.username}`}>{m.opponent.username}</Link>
                  ) : '—'}
                </span>
                <Link to={`/problems/${m.problemSlug}`} className="text-zinc-400 hover:text-zinc-200">{m.problemSlug}</Link>
                <span className="text-xs text-zinc-500">{m.reason}</span>
                <span className="ml-auto flex items-center gap-3">
                  {m.ratingDelta != null && (
                    <span className={`font-mono ${m.ratingDelta > 0 ? 'text-emerald-400' : m.ratingDelta < 0 ? 'text-rose-400' : 'text-zinc-400'}`}>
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
