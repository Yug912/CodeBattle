/** Marks the CPU opponent everywhere it appears, so it never looks like a real person. */
export default function BotBadge({ className = '' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded bg-violet-500/15 px-1.5 py-0.5 align-middle text-[10px] font-bold tracking-wider text-violet-300 ${className}`}
      title="CPU opponent: not a real person. Bot matches are unranked."
      data-testid="bot-badge"
    >
      BOT
    </span>
  );
}
