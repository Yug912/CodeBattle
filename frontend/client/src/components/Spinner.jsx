export default function Spinner({ full, label }) {
  const el = (
    <div className="flex items-center gap-3 text-zinc-400">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-600 border-t-emerald-400" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
  return full ? <div className="flex h-[60vh] items-center justify-center">{el}</div> : el;
}
