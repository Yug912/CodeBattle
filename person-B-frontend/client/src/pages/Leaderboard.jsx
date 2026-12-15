import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { SkeletonRows } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';

const MEDAL = { 1: '🥇', 2: '🥈', 3: '🥉' };

export default function Leaderboard() {
  const { user } = useAuth();
  const [players, setPlayers] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.leaderboard().then(({ players }) => setPlayers(players)).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-bold">Leaderboard</h1>
      <p className="mt-1 text-sm text-zinc-400">Elo rating. Everyone starts at 1200. Beat stronger players to climb faster.</p>
      <div className="mt-6">
        {error && <p className="text-rose-400">{error}</p>}
        {!players && !error && <SkeletonRows rows={8} />}
        {players?.length === 0 && <EmptyState icon="🏆" title="No players yet">Be the first to battle!</EmptyState>}
        {players?.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full min-w-[480px] text-sm">
              <thead className="bg-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3 text-right">Rating</th>
                  <th className="px-4 py-3 text-right">W / L / D</th>
                  <th className="px-4 py-3 text-right">Win rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {players.map((p) => {
                  const games = p.wins + p.losses + p.draws;
                  const me = p.id === user?.id;
                  return (
                    <tr key={p.id} className={me ? 'bg-emerald-500/5' : 'hover:bg-zinc-900/60'}>
                      <td className="px-4 py-3 font-mono text-zinc-400">{MEDAL[p.rank] ?? p.rank}</td>
                      <td className="px-4 py-3">
                        <Link to={`/u/${p.username}`} className="font-medium hover:text-emerald-400">{p.username}</Link>
                        {me && <span className="ml-2 text-xs text-emerald-400">you</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">{p.rating}</td>
                      <td className="px-4 py-3 text-right text-zinc-400">
                        <span className="text-emerald-400">{p.wins}</span> / <span className="text-rose-400">{p.losses}</span> / {p.draws}
                      </td>
                      <td className="px-4 py-3 text-right text-zinc-400">{games ? `${Math.round((p.wins / games) * 100)}%` : '—'}</td>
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
