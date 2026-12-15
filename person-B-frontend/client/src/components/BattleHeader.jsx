import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/format';

function Bar({ name, progress, highlight, connected, deadline, now }) {
  const total = progress?.total || 0;
  const pct = total ? Math.round((progress.passed / total) * 100) : 0;
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className={`min-w-0 truncate font-medium ${highlight ? 'text-emerald-300' : 'text-sky-300'}`}>
          {name} {!connected && <span className="text-amber-400">· disconnected {deadline ? `(${formatClock(deadline - now)})` : ''}</span>}
        </span>
        <span className="shrink-0 pl-1 text-zinc-400">
          {total ? `${progress.passed}/${total}` : <span className="hidden sm:inline">no submissions</span>}
          {progress?.attempts ? <span className="hidden sm:inline">{` · ${progress.attempts} tries`}</span> : ''}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
        <div className={`h-full transition-all duration-500 ${highlight ? 'bg-emerald-400' : 'bg-sky-400'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function BattleHeader({ room, meId, onLeave }) {
  const now = useNow(1000, room.status === 'in_progress');
  const endsAt = room.startedAt + room.durationSec * 1000;
  const remaining = endsAt - now;
  const me = room.players.find((p) => p.userId === meId);
  const opp = room.players.find((p) => p.userId !== meId);

  return (
    <div className="flex items-center gap-2 border-b border-zinc-800 px-2 py-2 sm:gap-4 sm:px-4">
      <Bar name={me?.username ?? 'You'} progress={room.progress?.[meId]} highlight connected />
      <div className={`shrink-0 rounded-lg px-2 py-1 font-mono text-base font-bold sm:px-3 sm:text-lg ${remaining < 60_000 ? 'bg-rose-500/20 text-rose-300' : 'bg-zinc-800'}`}>
        {room.status === 'in_progress' ? formatClock(remaining) : '--:--'}
      </div>
      {opp ? (
        <Bar name={opp.username} progress={room.progress?.[opp.userId]} connected={opp.connected} deadline={opp.disconnectDeadline} now={now} />
      ) : (
        <div className="flex-1 text-xs text-zinc-500">Opponent left</div>
      )}
      <button className="btn-secondary shrink-0 py-1 text-xs" onClick={onLeave}>
        {room.status === 'in_progress' ? 'Forfeit' : 'Leave'}
      </button>
    </div>
  );
}
