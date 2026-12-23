/** Rating tiers shown next to a player's rating. Everyone starts at 1200 (Bronze). */
export const TIERS = [
  { name: 'Iron', min: -Infinity, cls: 'text-zinc-300 bg-zinc-500/15 ring-zinc-500/30' },
  { name: 'Bronze', min: 1100, cls: 'text-orange-300 bg-orange-500/10 ring-orange-500/30' },
  { name: 'Silver', min: 1300, cls: 'text-slate-200 bg-slate-400/15 ring-slate-400/30' },
  { name: 'Gold', min: 1500, cls: 'text-amber-300 bg-amber-500/10 ring-amber-500/30' },
  { name: 'Platinum', min: 1700, cls: 'text-teal-300 bg-teal-500/10 ring-teal-500/30' },
  { name: 'Diamond', min: 1900, cls: 'text-sky-300 bg-sky-500/10 ring-sky-500/30' },
];

export function tierFor(rating = 1200) {
  let t = TIERS[0];
  for (const tier of TIERS) if (rating >= tier.min) t = tier;
  return t;
}
