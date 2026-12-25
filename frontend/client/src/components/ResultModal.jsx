import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { play } from '../lib/sound';
import { ArrowRight, Code2, Flag, Handshake, Trophy } from 'lucide-react';
import IconBadge from './IconBadge';
import BotBadge from './BotBadge';

const REASON = {
  solved: 'solved the problem first',
  timeout: 'time ran out',
  forfeit: 'by forfeit',
};

function RatingChange({ change }) {
  if (!change) {
    return <div className="mt-4 h-12 animate-pulse rounded-lg bg-zinc-800/60" aria-label="Calculating rating" />;
  }
  const { before, after, delta } = change;
  const cls = delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-zinc-300';
  return (
    <div className="mt-4 flex items-center justify-center gap-3 rounded-lg bg-zinc-800/60 py-3 font-mono">
      <span className="text-zinc-400">{before}</span>
      <ArrowRight size={16} className="text-zinc-500" />
      <span className="text-xl font-bold">{after}</span>
      <span className={`text-lg font-semibold ${cls}`}>({delta > 0 ? '+' : ''}{delta})</span>
    </div>
  );
}

export default function ResultModal({ result, meId, players, ratingChanges, unranked = false, onClose, onLobby }) {
  const open = !!result;
  const won = open && result.winnerId === meId;
  const draw = open && result.winnerId == null;

  // Celebrate once per opened result
  useEffect(() => {
    if (!open) return;
    play(won ? 'win' : draw ? 'tick' : 'lose');
    if (!won) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;
    confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 } });
    const t = setTimeout(() => {
      confetti({ particleCount: 60, angle: 60, spread: 60, origin: { x: 0 } });
      confetti({ particleCount: 60, angle: 120, spread: 60, origin: { x: 1 } });
    }, 350);
    return () => clearTimeout(t);
  }, [open, won, draw]);

  if (!open) return null;
  const winner = players.find((p) => p.userId === result.winnerId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="card toast-in w-full max-w-md p-8 text-center shadow-2xl shadow-black/60">
        <IconBadge icon={draw ? Handshake : won ? Trophy : Flag} tone={draw ? 'muted' : won ? 'brand' : 'danger'} size="xl" />
        <h2 className={`mt-4 text-3xl font-bold tracking-tight ${draw ? 'text-zinc-200' : won ? 'text-emerald-400' : 'text-rose-400'}`}>
          {draw ? 'Draw' : won ? 'Victory!' : 'Defeat'}
        </h2>
        <p className="mt-2 text-zinc-400">
          {draw ? 'Time ran out with equal progress.' : <>{won ? 'You' : winner?.username ?? 'Opponent'}{winner?.isBot && <> <BotBadge /></>} won: {REASON[result.reason] ?? result.reason}.</>}
        </p>
        {unranked ? (
          <div className="mt-4 rounded-lg bg-zinc-800/60 py-3 text-sm text-zinc-300" data-testid="unranked">
            Unranked practice match <span className="text-zinc-500">· your rating and record don't change</span>
          </div>
        ) : (
          <RatingChange change={ratingChanges?.[meId]} />
        )}
        <div className="mt-6 flex justify-center gap-3">
          <button className="btn-secondary" onClick={onClose}><Code2 size={16} /> View code</button>
          <button className="btn-primary" onClick={onLobby}>Back to lobby</button>
        </div>
      </div>
    </div>
  );
}
