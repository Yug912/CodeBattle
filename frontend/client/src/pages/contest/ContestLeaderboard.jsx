import { Link } from 'react-router-dom';
import { formatElapsed, plural } from '../../lib/format';
import EmptyState from '../../components/EmptyState';
import { BarChart3, TriangleAlert } from 'lucide-react';
import Medal from '../../components/Medal';
import Avatar from '../../components/Avatar';


function Cell({ cell, points }) {
  if (!cell) return <span className="text-zinc-700">—</span>;
  const full = cell.score >= points;
  const cls = full ? 'text-emerald-300 bg-emerald-500/10' : cell.score > 0 ? 'text-amber-300 bg-amber-500/10' : 'text-rose-300 bg-rose-500/10';
  return (
    <span className={`inline-block min-w-14 rounded px-1.5 py-0.5 font-mono text-xs ${cls}`} title={plural(cell.attempts, 'attempt')}>
      {cell.score}
      <span className="ml-1 text-[10px] opacity-60">({cell.attempts})</span>
      {cell.dryRun && (
        <span
          data-testid="dry-run-mark"
          className={`ml-1 inline-block h-2 w-2 rounded-full ${cell.dryRun.state === 'full' ? 'bg-emerald-400' : 'bg-amber-400'}`}
          title={cell.dryRun.state === 'full' ? `Fully submitted (${cell.dryRun.pct}%)` : `Partially submitted (${cell.dryRun.pct}%)`}
        />
      )}
    </span>
  );
}

/** Day 6: contest standings. Updated live through the realtime service. */
export default function ContestLeaderboard({ data, meId }) {
  if (!data) return null;
  const showWarnings = data.rows.some((r) => r.warnings !== undefined); // only the host gets warning counts
  if (data.rows.length === 0) {
    return <EmptyState icon={BarChart3} title="No participants yet">The standings fill in as people join and submit.</EmptyState>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-800">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
          <tr>
            <th className="px-3 py-3">#</th>
            <th className="px-3 py-3">Player</th>
            <th className="px-3 py-3 text-right">Score</th>
            {data.problems.map((p, i) => (
              <th key={p.slug} className="px-3 py-3 text-center" title={`${p.slug} · ${p.points} pts`}>P{i + 1}</th>
            ))}
            <th className="px-3 py-3 text-right" title="Time of the last score improvement, from the contest start">Time</th>
            {showWarnings && <th className="px-3 py-3 text-right" title="Proctoring warnings (host only)"><TriangleAlert size={13} className="ml-auto" /></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-800">
          {data.rows.map((r) => (
            <tr key={r.user.id} className={`${r.user.id === meId ? 'bg-emerald-500/5' : ''} ${r.disqualified ? 'opacity-60' : ''}`}>
              <td className="px-3 py-2 font-mono text-zinc-400">
                {r.disqualified ? (
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-xs font-semibold text-rose-300" title="Removed after too many proctoring warnings">DQ</span>
                ) : r.score > 0 ? <Medal rank={r.rank} /> : r.rank}
              </td>
              <td className="px-3 py-2">
                <Link to={`/u/${r.user.username}`} className="inline-flex items-center gap-2 font-medium hover:text-emerald-400"><Avatar name={r.user.username} size="xs" />{r.user.username}</Link>
                {r.user.id === meId && <span className="ml-2 text-xs text-emerald-400">you</span>}
              </td>
              <td className="px-3 py-2 text-right font-mono font-semibold">{r.score}</td>
              {data.problems.map((p) => (
                <td key={p.slug} className="px-3 py-2 text-center"><Cell cell={r.problems?.[p.slug]} points={p.points} /></td>
              ))}
              <td className="px-3 py-2 text-right font-mono text-xs text-zinc-500">{r.score > 0 ? formatElapsed(r.timeMs) : '—'}</td>
              {showWarnings && (
                <td
                  className={`px-3 py-2 text-right font-mono text-xs ${r.warnings ? 'text-rose-300' : 'text-zinc-600'}`}
                  title={(r.events ?? []).map((e) => `${new Date(e.at).toLocaleTimeString()} ${e.type}${e.counted ? '' : ' (not counted)'}`).join('\n')}
                >
                  {r.warnings ?? 0}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
