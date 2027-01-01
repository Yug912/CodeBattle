import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { formatElapsed, plural } from '../../lib/format';
import EmptyState from '../../components/EmptyState';
import { BarChart3, Loader2, TriangleAlert } from 'lucide-react';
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

/** Host only: let a removed participant back in, choosing how many warnings they keep */
function LetBackIn({ row, host }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [warnings, setWarnings] = useState(Math.max(0, host.maxWarnings - 1));
  const [busy, setBusy] = useState(false);
  if (!open) {
    return (
      <button type="button" className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25" onClick={() => setOpen(true)}>
        Let back in
      </button>
    );
  }
  const go = async () => {
    setBusy(true);
    try {
      await api.reinstateParticipant(host.slug, row.user.id, warnings);
      toast.success(`${row.user.username} is back in with ${warnings} warning${warnings === 1 ? '' : 's'}`);
      setOpen(false);
      host.onChanged?.();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="ml-2 inline-flex flex-wrap items-center gap-1.5 text-xs" data-testid="let-back-in">
      with
      <select className="input w-auto py-0.5 text-xs" value={warnings} onChange={(e) => setWarnings(Number(e.target.value))} aria-label={`Warnings for ${row.user.username}`}>
        {Array.from({ length: host.maxWarnings }, (_, n) => (
          <option key={n} value={n}>{n} warning{n === 1 ? '' : 's'}</option>
        ))}
      </select>
      <button type="button" className="rounded bg-emerald-600 px-2 py-0.5 font-medium text-white hover:bg-emerald-500" onClick={go} disabled={busy}>{busy ? '…' : 'Confirm'}</button>
      <button type="button" className="text-zinc-400 hover:text-white" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
    </span>
  );
}

/** Day 6: contest standings. Updated live through the realtime service. host = { slug, maxWarnings, onChanged } for the host. */
export default function ContestLeaderboard({ data, meId, host }) {
  if (!data) return null;
  const showWarnings = data.rows.some((r) => r.warnings !== undefined); // only the host gets warning counts
  if (data.rows.length === 0) {
    return <EmptyState icon={BarChart3} title="No participants yet">The standings fill in as people join and submit.</EmptyState>;
  }
  // submissions are judged in a queue: after the end, results are final once the queue is empty
  const judging = data.judging ?? 0;
  const banner =
    judging > 0
      ? data.status === 'ended'
        ? `Judging the remaining ${judging} submission${judging === 1 ? '' : 's'}… results aren't final yet.`
        : `${judging} submission${judging === 1 ? '' : 's'} being judged.`
      : data.status === 'ended'
        ? 'Final results.'
        : null;
  return (
    <div className="overflow-x-auto">
      {banner && (
        <p
          data-testid="judging-banner"
          className={`mb-2 flex items-center gap-2 text-xs ${judging > 0 && data.status === 'ended' ? 'text-amber-300' : 'text-zinc-400'}`}
        >
          {judging > 0 && <Loader2 size={12} className="animate-spin" />}
          {banner}
        </p>
      )}
      <table className="lc-table w-full min-w-[520px] text-sm">
        <thead className="text-left">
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
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.user.id} className={`${r.user.id === meId ? 'bg-brand-500/10' : ''} ${r.disqualified ? 'opacity-60' : ''}`}>
              <td className="px-3 py-2 font-mono text-zinc-400">
                {r.disqualified ? (
                  <>
                  <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-xs font-semibold text-rose-300" title={r.removedFor === 'away' ? 'Removed: away from the contest tab too long' : 'Removed by the proctoring rules'}>DQ</span>
                  {r.removedFor && <span className="ml-1 text-[10px] text-rose-300/80">{r.removedFor === 'away' ? 'away' : 'warnings'}</span>}
                  </>
                ) : r.score > 0 ? <Medal rank={r.rank} /> : r.rank}
              </td>
              <td className="px-3 py-2">
                <Link to={`/u/${r.user.username}`} className="inline-flex items-center gap-2 font-medium hover:text-emerald-400"><Avatar name={r.user.username} size="xs" />{r.user.username}</Link>
                {r.user.id === meId && <span className="ml-2 text-xs text-emerald-400">you</span>}
                {host && r.disqualified && <LetBackIn row={r} host={host} />}
                {r.finished && <span className="ml-2 rounded bg-zinc-700/60 px-1.5 py-0.5 text-[10px] text-zinc-300" title="Submitted and left early">finished</span>}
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
