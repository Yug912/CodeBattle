import { ArrowRight, CheckCircle2, Lock, PencilLine, XCircle } from 'lucide-react';

const DONE = { correct: true, retry_correct: true, wrong: false, retry_wrong: false };
// placeholder text under the blur: the real inputs never reach the browser before the Dry Run starts
const FAKE = ['3\n1 4 2', '5\n7 1 8 2 9'];

const fmt = (n) => (Number.isInteger(n) ? n : n.toFixed(1));

/**
 * Below the examples on a contest problem: the 2 Dry Run cases as locked, blurred cards with their weight.
 * They unlock when every test passes; then "Go to Dry Run" takes the user to the panel where they answer.
 */
export default function DryRunCases({ settings, points, unlocked, attempt, onGo }) {
  if (!settings?.enabled) return null;
  const sharePct = (100 - settings.codeShare) / 2;
  const sharePts = (points * sharePct) / 100;
  return (
    <section className="mt-6" data-testid="dry-run-cases">
      <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-zinc-100">
        <PencilLine size={14} className="text-amber-300" /> Dry Run cases
      </h3>
      <p className="mb-3 text-xs text-zinc-400">
        Passing every test gives {settings.codeShare}% of the points. Each case below is worth another {fmt(sharePct)}% ({fmt(sharePts)} pts): you write its output by hand.
      </p>
      <div className="space-y-3">
        {[0, 1].map((i) => {
          const slot = attempt?.slots?.[i];
          const done = slot ? DONE[slot.state] : undefined;
          return (
            <div key={i} className="relative overflow-hidden rounded-lg border border-zinc-800" data-testid={`dry-run-case-${i + 1}`}>
              <div className="pointer-events-none select-none space-y-2 border-l-2 border-amber-500/40 py-3 pl-4 text-[13px] blur-[5px]" aria-hidden="true">
                <div>
                  <span className="font-semibold text-zinc-100">Input:</span>
                  <pre className="mt-1 font-mono text-zinc-300">{FAKE[i]}</pre>
                </div>
                <div>
                  <span className="font-semibold text-zinc-100">Output:</span>
                  <pre className="mt-1 font-mono text-zinc-300">??</pre>
                </div>
              </div>
              <div className="absolute inset-0 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-zinc-950/40 px-3 text-center text-sm">
                <span className="font-semibold text-zinc-100">Dry Run case {i + 1}</span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-xs text-amber-300">
                  {fmt(sharePct)}% · {fmt(sharePts)} pts
                </span>
                {done === true ? (
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-300"><CheckCircle2 size={13} /> Solved</span>
                ) : done === false ? (
                  <span className="inline-flex items-center gap-1 text-xs text-rose-300"><XCircle size={13} /> Wrong</span>
                ) : attempt?.status === 'finished' ? (
                  <span className="text-xs text-zinc-400">Not answered</span>
                ) : unlocked ? (
                  <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:underline" onClick={onGo}>
                    {attempt ? 'Answer it in the Dry Run' : 'Unlocked: go to the Dry Run'} <ArrowRight size={12} />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-zinc-400"><Lock size={12} /> Locked until all tests pass</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
