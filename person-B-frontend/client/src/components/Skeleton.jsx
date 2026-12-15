/** Loading placeholders (Day 4) */
export function SkeletonLine({ className = '' }) {
  return <div className={`animate-pulse rounded bg-zinc-800/80 ${className}`} />;
}

export function SkeletonRows({ rows = 5, className = 'h-12' }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <SkeletonLine key={i} className={className} />
      ))}
    </div>
  );
}
