import { Link } from 'react-router-dom';
import DifficultyBadge from './DifficultyBadge';
import { useNow } from '../hooks/useNow';
import { dailyProblem, msUntilNextDay } from '../lib/daily';
import { ArrowRight, Check, Sun } from 'lucide-react';

/** "16h 59m" (the card only re-renders once a minute, so no seconds) */
const hm = (ms) => `${Math.floor(ms / 3_600_000)}h ${String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, '0')}m`;

/** "Problem of the day" card. Pass the problem list you already have (Practice) or let the caller fetch it. */
export default function DailyProblemCard({ problems }) {
  const now = useNow(60_000);
  const p = dailyProblem(problems);
  if (!p) return null;
  const solved = p.status === 'solved';
  return (
    <Link
      to={`/problems/${p.slug}`}
      className="card card-hover group relative block overflow-hidden"
      aria-label={`Problem of the day: ${p.title}`}
    >
      <div className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-amber-400/10 blur-2xl" />
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium uppercase tracking-wide text-amber-300"><Sun size={13} /> Problem of the day</span>
        <span className="whitespace-nowrap font-mono text-zinc-500" title="A new problem every day at 00:00 UTC">next in {hm(msUntilNextDay(now))}</span>
      </div>
      <div className="mt-2 font-semibold group-hover:text-emerald-300">{p.title}</div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <DifficultyBadge difficulty={p.difficulty} />
        {p.tags.slice(0, 2).map((t) => (
          <span key={t} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-400">{t}</span>
        ))}
        <span className={`ml-auto text-xs ${solved ? 'text-emerald-400' : 'text-zinc-400 group-hover:text-white'}`}>
          {solved ? <><Check size={13} className="inline" /> Solved</> : <>Solve <ArrowRight size={13} className="inline" /></>}
        </span>
      </div>
    </Link>
  );
}
