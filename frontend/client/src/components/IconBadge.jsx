const TONES = {
  brand: 'text-emerald-300 bg-emerald-500/10 ring-emerald-500/25',
  danger: 'text-rose-300 bg-rose-500/10 ring-rose-500/25',
  warning: 'text-amber-300 bg-amber-500/10 ring-amber-500/25',
  info: 'text-sky-300 bg-sky-500/10 ring-sky-500/25',
  muted: 'text-zinc-300 bg-zinc-500/10 ring-zinc-500/25',
};
const SIZES = { md: ['h-12 w-12 rounded-xl', 22], lg: ['h-16 w-16 rounded-2xl', 30], xl: ['h-20 w-20 rounded-2xl', 38] };

/** A lucide icon in a tinted rounded square: used for dialog and status headers instead of big emoji */
export default function IconBadge({ icon: Icon, tone = 'brand', size = 'lg', className = '' }) {
  const [box, px] = SIZES[size];
  return (
    <span className={`inline-flex items-center justify-center ring-1 ring-inset ${box} ${TONES[tone]} ${className}`} aria-hidden="true">
      <Icon size={px} strokeWidth={1.75} />
    </span>
  );
}
