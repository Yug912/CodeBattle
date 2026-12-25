import { Inbox } from 'lucide-react';

/** icon: a lucide icon component (preferred) or any node */
export default function EmptyState({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface-1/40 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-surface-2 text-zinc-400">
        {typeof Icon === 'function' || typeof Icon === 'object' && Icon?.render ? <Icon size={22} strokeWidth={1.75} /> : Icon}
      </div>
      <div className="mt-4 font-medium text-zinc-100">{title}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-zinc-400">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
