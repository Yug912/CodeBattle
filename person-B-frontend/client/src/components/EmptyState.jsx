export default function EmptyState({ icon = '🗂️', title, children }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 px-6 py-10 text-center">
      <div className="text-4xl opacity-70">{icon}</div>
      <div className="mt-3 font-medium text-zinc-200">{title}</div>
      {children && <div className="mt-1 text-sm text-zinc-500">{children}</div>}
    </div>
  );
}
