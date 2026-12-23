const STYLE = {
  1: 'from-amber-200 to-amber-500 text-amber-950 shadow-amber-500/30',
  2: 'from-zinc-100 to-zinc-400 text-zinc-900 shadow-zinc-400/20',
  3: 'from-orange-300 to-orange-600 text-orange-950 shadow-orange-500/20',
};

/** Rank number; 1–3 get a gold/silver/bronze coin instead of an emoji */
export default function Medal({ rank }) {
  if (!STYLE[rank]) return <span className="inline-flex w-6 justify-center font-mono text-zinc-400 tabular">{rank}</span>;
  return (
    <span
      className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold shadow-md ${STYLE[rank]}`}
      aria-label={`Rank ${rank}`}
    >
      {rank}
    </span>
  );
}
