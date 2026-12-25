/** Small dependency-free rating line chart (Day 4). points: [{ at, rating }] oldest → newest */
export default function RatingChart({ points, height = 120 }) {
  if (!points || points.length < 2) {
    return <div className="flex h-[120px] items-center justify-center text-sm text-zinc-500">Play a couple of rated battles to see your rating chart.</div>;
  }
  const W = 600;
  const pad = 8;
  const ratings = points.map((p) => p.rating);
  const min = Math.min(...ratings) - 10;
  const max = Math.max(...ratings) + 10;
  const x = (i) => pad + (i * (W - 2 * pad)) / (points.length - 1);
  const y = (r) => pad + ((max - r) * (height - 2 * pad)) / (max - min || 1);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rating).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1)},${height} L${x(0)},${height} Z`;
  const last = points.at(-1);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="h-[120px] w-full" preserveAspectRatio="none" role="img" aria-label={`Rating history, now ${last.rating}`}>
      <defs>
        <linearGradient id="rg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="rgb(52 211 153)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="rgb(52 211 153)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill="url(#rg)" />
      <path d={d} fill="none" stroke="rgb(52 211 153)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {points.map((p, i) => (
        <circle key={i} cx={x(i)} cy={y(p.rating)} r="3" fill="rgb(52 211 153)">
          <title>{`${p.rating} · ${new Date(p.at).toLocaleDateString()}`}</title>
        </circle>
      ))}
    </svg>
  );
}
