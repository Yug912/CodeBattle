import { ShieldCheck, TriangleAlert } from 'lucide-react';

/** Host-only label on an AI-made problem: yellow until the host checks it, green after (reset by any later edit) */
export default function AiLabel({ checked, className = '' }) {
  return checked ? (
    <span className={`inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] text-emerald-300 ${className}`} data-testid="ai-label">
      <ShieldCheck size={12} aria-hidden /> Checked by host
    </span>
  ) : (
    <span className={`inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[11px] text-amber-300 ${className}`} data-testid="ai-label">
      <TriangleAlert size={12} aria-hidden /> AI-made: not checked by you yet
    </span>
  );
}
