import { tierFor } from '../lib/rank';

/** Stable hue per username, so a player always has the same colour */
function hue(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

const SIZES = { xs: 'h-5 w-5 text-[10px]', sm: 'h-7 w-7 text-xs', md: 'h-9 w-9 text-sm', lg: 'h-14 w-14 text-xl', xl: 'h-20 w-20 text-3xl' };

/** Initials on a gradient generated from the username. */
export default function Avatar({ name = '?', size = 'sm', online, className = '' }) {
  const h = hue(name);
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        className={`inline-flex items-center justify-center rounded-full font-semibold text-white/95 ring-1 ring-white/10 ${SIZES[size]}`}
        style={{ background: `linear-gradient(135deg, hsl(${h} 70% 45%), hsl(${(h + 40) % 360} 75% 35%))` }}
        aria-hidden="true"
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
      {online && (
        <span className={`absolute -bottom-px -right-px rounded-full bg-emerald-400 ring-surface-1 ${size === 'xs' ? 'h-1.5 w-1.5 ring-[1.5px]' : 'h-2.5 w-2.5 ring-2'}`} />
      )}
    </span>
  );
}

/** "Gold" pill for a rating */
export function TierBadge({ rating, className = '' }) {
  const t = tierFor(rating);
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${t.cls} ${className}`}>
      {t.name}
    </span>
  );
}
