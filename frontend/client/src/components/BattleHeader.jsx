import { Flag, LogOut, Timer } from 'lucide-react';
import { useNow } from '../hooks/useNow';
import { formatClock, plural } from '../lib/format';
import Avatar from './Avatar';
import BotBadge from './BotBadge';

function Bar({ name, progress, highlight, connected, deadline, now, align = 'left', bot = false }) {
  const total = progress?.total || 0;
  const pct = total ? Math.round((progress.passed / total) * 100) : 0;
  const right = align === 'right';
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2.5 ${right ? 'flex-row-reverse' : ''}`}>
      <Avatar name={name} size="sm" online={connected} className="hidden sm:inline-flex" />
      <div className="min-w-0 flex-1">
        <div className={`mb-1.5 flex items-center justify-between gap-2 text-xs ${right ? 'flex-row-reverse' : ''}`}>
          <span className={`min-w-0 truncate font-medium ${highlight ? 'text-emerald-300' : 'text-sky-300'}`}>
            {name} {bot && <BotBadge />} {!connected && <span className="text-amber-400">· disconnected {deadline ? `(${formatClock(deadline - now)})` : ''}</span>}
          </span>
          <span className="shrink-0 font-mono text-zinc-400 tabular">
            {total ? `${progress.passed}/${total}` : <span className="hidden font-sans sm:inline">no submissions</span>}
            {progress?.attempts ? <span className="hidden font-sans sm:inline">{` · ${plural(progress.attempts, 'try', 'tries')}`}</span> : ''}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800/80">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${highlight ? 'bg-gradient-to-r from-emerald-500 to-emerald-300' : 'bg-gradient-to-r from-sky-500 to-sky-300'} ${right ? 'ml-auto' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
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
  const urgent = room.status === 'in_progress' && remaining < 60_000;

  return (
    <div className="flex items-center gap-2 border-b border-line bg-surface-1/60 px-2 py-2.5 sm:gap-5 sm:px-4">
      <Bar name={me?.username ?? 'You'} progress={room.progress?.[meId]} highlight connected />
      <div
        className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-base font-bold tabular sm:px-4 sm:text-xl ${urgent ? 'animate-pulse border-rose-500/50 bg-rose-500/15 text-rose-300' : 'border-line bg-surface-2 text-zinc-100'}`}
        aria-live="off"
      >
        <Timer size={16} className={`hidden sm:block ${urgent ? 'text-rose-300' : 'text-zinc-500'}`} />
        {room.status === 'in_progress' ? formatClock(remaining) : '--:--'}
      </div>
      {opp ? (
        <Bar name={opp.username} bot={!!opp.isBot} progress={room.progress?.[opp.userId]} connected={opp.connected} deadline={opp.disconnectDeadline} now={now} align="right" />
      ) : (
        <div className="flex-1 text-right text-xs text-zinc-500">Opponent left</div>
      )}
      <button className="btn-secondary shrink-0 px-3 py-1.5 text-xs" onClick={onLeave}>
        {room.status === 'in_progress' ? <><Flag size={14} /> Forfeit</> : <><LogOut size={14} /> Leave</>}
      </button>
    </div>
  );
}
