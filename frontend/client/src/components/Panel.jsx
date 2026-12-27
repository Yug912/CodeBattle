/**
 * LeetCode-style workspace panel: a rounded box with a slim tab bar on top.
 * tabs: [[id, label, Icon?]]; with one tab it is just a title. actions render on the right of the bar.
 */
export default function Panel({ tabs = [], active, onTab, actions, children, className = '', bodyClassName = '', style }) {
  return (
    <section className={`flex min-h-0 flex-col overflow-hidden rounded-lg bg-surface-1 ${className}`} style={style}>
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line bg-surface-2/40 px-1.5">
        <div className="flex min-w-0 items-center gap-0.5" role={tabs.length > 1 ? 'tablist' : undefined}>
          {tabs.map(([id, label, Icon]) => {
            const on = (active ?? tabs[0][0]) === id;
            const cls = `flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[13px] font-medium transition ${on ? 'text-zinc-100' : 'text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200'}`;
            return tabs.length > 1 ? (
              <button key={id} role="tab" aria-selected={on} onClick={() => onTab?.(id)} className={`focus-ring ${cls}`}>
                {Icon && <Icon size={15} className={on ? 'text-brand-400' : ''} />} {label}
              </button>
            ) : (
              <span key={id} className={cls}>
                {Icon && <Icon size={15} className="text-brand-400" />} {label}
              </span>
            );
          })}
        </div>
        {actions && <div className="ml-auto flex min-w-0 items-center gap-1.5">{actions}</div>}
      </div>
      <div className={`min-h-0 flex-1 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** The dark backdrop with gaps between panels, filling the screen under the navbar on desktop */
export function WorkspaceFrame({ children, className = '' }) {
  return <div className={`flex min-h-0 flex-col gap-2 bg-workspace p-2 ${className}`}>{children}</div>;
}
