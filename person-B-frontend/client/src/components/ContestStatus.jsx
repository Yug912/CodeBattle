import { useNow } from '../hooks/useNow';
import { formatDateTime, formatDuration } from '../lib/format';

const BADGE = {
  running: 'bg-emerald-500/15 text-emerald-300',
  upcoming: 'bg-sky-500/15 text-sky-300',
  ended: 'bg-zinc-800 text-zinc-400',
};
const LABEL = { running: '● Live', upcoming: 'Upcoming', ended: 'Ended' };

/** Status from the clock, so badges and countdowns flip on their own when a contest starts or ends */
export function liveStatus(c, now) {
  if (now < new Date(c.startsAt).getTime()) return 'upcoming';
  if (now < new Date(c.endsAt).getTime()) return 'running';
  return 'ended';
}

export function StatusBadge({ status }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${BADGE[status]}`}>{LABEL[status]}</span>;
}

/** "Starts in 2h 05m" / "Ends in 14:59" / "Ended Nov 22, 3:00 PM". skewMs corrects the local clock against the server. */
export function ContestClock({ contest, skewMs = 0, big }) {
  const now = useNow(1000) + skewMs;
  const status = liveStatus(contest, now);
  const start = new Date(contest.startsAt).getTime();
  const end = new Date(contest.endsAt).getTime();
  const text =
    status === 'upcoming' ? `Starts in ${formatDuration(start - now)}` : status === 'running' ? `Ends in ${formatDuration(end - now)}` : `Ended ${formatDateTime(end)}`;
  return <span className={big ? 'font-mono text-lg font-semibold' : 'font-mono text-xs text-zinc-400'}>{text}</span>;
}
