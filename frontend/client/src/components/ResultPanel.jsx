import { useEffect, useState } from 'react';
import { Check, Clock, Loader2, X } from 'lucide-react';
import { VERDICTS } from '../lib/format';

/** Labelled grey box for input / output / expected (LeetCode-style) */
function Box({ label, children, tone }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div>
      <div className="mb-1.5 text-xs font-medium text-zinc-400">{label}</div>
      <pre className={`max-h-44 overflow-auto whitespace-pre-wrap rounded-lg bg-white/[0.06] px-3 py-2.5 font-mono text-[13px] leading-relaxed ${tone ?? 'text-zinc-100'}`}>{children}</pre>
    </div>
  );
}

function Verdict({ label, cls, extra }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h3 className={`text-xl font-semibold ${cls}`}>{label}</h3>
      {extra && <span className="flex items-center gap-1 text-sm text-zinc-400">{extra}</span>}
    </div>
  );
}

function Empty({ children }) {
  return <div className="flex h-full min-h-24 items-center justify-center p-4 text-center text-sm text-zinc-500">{children}</div>;
}

/** Sample results: verdict, then one chip per case (✓/✗) and the selected case's data */
function Samples({ result }) {
  const firstFail = result.results.findIndex((r) => !r.passed);
  const [sel, setSel] = useState(Math.max(0, firstFail));
  useEffect(() => setSel(Math.max(0, firstFail)), [result, firstFail]);
  const all = result.passed === result.total;
  const r = result.results[sel];
  return (
    <div className="space-y-4 p-4">
      <Verdict
        label={all ? 'Accepted' : 'Wrong Answer'}
        cls={all ? 'text-emerald-400' : 'text-rose-400'}
        extra={<>{result.passed}/{result.total} sample cases passed{all && <span className="text-zinc-500">· hidden tests may still differ</span>}</>}
      />
      <div className="flex flex-wrap gap-1.5">
        {result.results.map((c, i) => (
          <button
            key={c.index}
            onClick={() => setSel(i)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition ${sel === i ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:bg-white/[0.06]'}`}
          >
            {c.passed ? <Check size={13} className="text-emerald-400" /> : <X size={13} className="text-rose-400" />} Case {c.index + 1}
          </button>
        ))}
      </div>
      {r && (
        <div className="space-y-3">
          {r.status !== 'OK' && <div className={`text-sm font-medium ${VERDICTS[r.status]?.cls ?? 'text-rose-400'}`}>{VERDICTS[r.status]?.label}</div>}
          <Box label="Input">{r.input}</Box>
          <Box label="Output" tone={r.passed ? undefined : 'text-rose-300'}>{r.output || '(empty)'}</Box>
          <Box label="Expected">{r.expected}</Box>
          <Box label="stderr" tone="text-amber-200">{r.stderr}</Box>
        </div>
      )}
    </div>
  );
}

/** Shows a Run result ({ kind:'run' }), sample results ({ kind:'samples' }) or a Submission ({ kind:'submit' }). */
export default function ResultPanel({ result, busy, points, dryRun }) {
  if (busy) {
    return (
      <Empty>
        <span className="flex items-center gap-2 text-zinc-400"><Loader2 size={16} className="animate-spin" /> Judging…</span>
      </Empty>
    );
  }
  if (!result) return <Empty>You must run your code first.</Empty>;
  if (result.kind === 'error') return <div className="p-4 text-sm text-rose-400">{result.message}</div>;
  if (result.kind === 'queued') {
    return (
      <div className="space-y-2 p-4" data-testid="submission-queued">
        <span className="flex items-center gap-2 font-medium text-zinc-200">
          <Loader2 size={16} className="animate-spin text-brand-400" />
          {result.state === 'running' ? 'Running your code…' : `In queue${result.position ? ` · #${result.position}` : ''}`}
        </span>
        <p className="text-sm text-zinc-400">
          Submitted at {new Date(result.createdAt).toLocaleTimeString()}. That's the time that counts, even if the result comes after the contest ends. You can keep working meanwhile.
        </p>
      </div>
    );
  }

  if (result.kind === 'samples') {
    if (result.compileError) {
      return (
        <div className="space-y-3 p-4">
          <Verdict label="Compile Error" cls="text-rose-400" />
          <Box label="Compiler output" tone="text-rose-300">{result.compileError}</Box>
        </div>
      );
    }
    return <Samples result={result} />;
  }

  if (result.kind === 'run') {
    const v = VERDICTS[result.status] ?? VERDICTS.OK;
    return (
      <div className="space-y-3 p-4">
        <Verdict label={v.label} cls={v.cls} extra={<><Clock size={13} /> Runtime: {result.timeMs} ms</>} />
        <Box label="Output">{result.stdout || '(empty)'}</Box>
        <Box label="stderr" tone="text-amber-200">{result.stderr}</Box>
      </div>
    );
  }

  const v = VERDICTS[result.verdict];
  const f = result.firstFailed;
  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Verdict label={v.label} cls={v.cls} extra={<>{result.passed} / {result.total} testcases passed</>} />
        {result.score != null && (
          <span className="rounded-md bg-emerald-500/10 px-2.5 py-1 font-mono text-sm font-semibold text-emerald-300">
            {result.score}{points ? ` / ${points}` : ''} pts
          </span>
        )}
      </div>
      {result.kind === 'submit' && result.verdict === 'AC' && dryRun && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-sm" data-testid="dry-run-partial-result">
          <span className="font-medium text-amber-300">Partially submitted</span>
          <span className="text-zinc-300">
            You earned {result.score}{points ? ` / ${points}` : ''} pts ({dryRun.codeShare}%). The remaining {100 - dryRun.codeShare}% comes from the Dry Run.
          </span>
          <button type="button" className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-amber-300 hover:underline" onClick={dryRun.onGo}>
            Go to the Dry Run →
          </button>
        </div>
      )}
      {result.verdict === 'AC' && (
        <div className="inline-flex items-center gap-2 rounded-lg bg-white/[0.06] px-3 py-2 text-sm">
          <Clock size={14} className="text-zinc-400" /> Runtime <b className="font-mono">{result.timeMs} ms</b>
        </div>
      )}
      {result.compileError && <Box label="Compiler output" tone="text-rose-300">{result.compileError}</Box>}
      {f && (
        <div className="space-y-3">
          <div className="text-sm text-zinc-400">
            Failed on test #{f.index + 1} {f.isSample ? '(sample)' : '(hidden)'}
          </div>
          <Box label="Input">{f.input}</Box>
          <Box label="Output" tone="text-rose-300">{f.actual}</Box>
          <Box label="Expected">{f.expected}</Box>
          <Box label="stderr" tone="text-amber-200">{f.stderr}</Box>
        </div>
      )}
    </div>
  );
}
