import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { SkeletonRows } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import { BarChart3, Trophy } from 'lucide-react';
import Avatar, { TierBadge } from '../components/Avatar';
import Medal from '../components/Medal';
import { usePageTitle } from '../hooks/usePageTitle';


export default function Leaderboard() {
  const { user } = useAuth();
  const [players, setPlayers] = useState(null);
  const [error, setError] = useState(null);

  usePageTitle('Leaderboard');
  useEffect(() => {
    api.leaderboard().then(({ players }) => setPlayers(players)).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight"><BarChart3 size={24} className="text-emerald-400" /> Leaderboard</h1>
      <p className="mt-1 text-sm text-zinc-400">Elo rating. Everyone starts at 1200. Beat stronger players to climb faster.</p>
      <div className="mt-6">
        {error && <p className="text-rose-400">{error}</p>}
        {!players && !error && <SkeletonRows rows={8} />}
        {players?.length === 0 && <EmptyState icon={Trophy} title="No players yet">Be the first to battle!</EmptyState>}
        {players?.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-line bg-surface-1/60">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-zinc-400">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3 text-right">Rating</th>
                  <th className="px-4 py-3 text-right">W / L / D</th>
                  <th className="px-4 py-3 text-right">Win rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {players.map((p) => {
                  const games = p.wins + p.losses + p.draws;
                  const me = p.id === user?.id;
                  return (
                    <tr key={p.id} className={`transition ${me ? 'bg-emerald-500/[0.06]' : 'hover:bg-white/[0.02]'}`}>
                      <td className="w-14 px-4 py-3"><Medal rank={p.rank} /></td>
                      <td className="px-4 py-3">
                        <Link to={`/u/${p.username}`} className="inline-flex items-center gap-3 font-medium hover:text-emerald-300">
                          <Avatar name={p.username} size="sm" /> {p.username}
                        </Link>
                        {me && <span className="ml-2 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-300">you</span>}
                      </td>
                      <td className="px-4 py-3 text-right"><span className="inline-flex items-center gap-2"><TierBadge rating={p.rating} /><span className="font-mono font-semibold tabular">{p.rating}</span></span></td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-400 tabular">
                        <span className="text-emerald-400">{p.wins}</span> / <span className="text-rose-400">{p.losses}</span> / {p.draws}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-zinc-400 tabular">{games ? `${Math.round((p.wins / games) * 100)}%` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
