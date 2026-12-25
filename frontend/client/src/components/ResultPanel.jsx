import { VERDICTS } from '../lib/format';

function Pre({ label, children }) {
  if (children === undefined || children === null || children === '') return null;
  return (
    <div>
      <div className="label">{label}</div>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-zinc-950 p-2 font-mono text-xs">{children}</pre>
    </div>
  );
}

/** Shows either a Run result ({ kind:'run', ...RunResult }) or a Submission ({ kind:'submit', ...Submission }). */
export default function ResultPanel({ result, busy, points }) {
  if (busy) return <div className="p-4 text-sm text-zinc-400">Judging…</div>;
  if (!result) return <div className="p-4 text-sm text-zinc-500">Run your code with custom input, or submit it against all the tests.</div>;

  if (result.kind === 'error') return <div className="p-4 text-sm text-rose-400">{result.message}</div>;

  if (result.kind === 'samples') {
    if (result.compileError) {
      return (
        <div className="space-y-2 p-4">
          <div className="font-semibold text-fuchsia-400">Compilation Error</div>
          <Pre label="Compiler output">{result.compileError}</Pre>
        </div>
      );
    }
    const all = result.passed === result.total;
    return (
      <div className="space-y-3 p-4">
        <div className={`text-sm font-semibold ${all ? 'text-emerald-400' : 'text-amber-400'}`}>
          {all ? '✓' : '✗'} {result.passed}/{result.total} samples passed
          {all && <span className="ml-2 font-normal text-zinc-500">· hidden tests may still differ, so submit to find out</span>}
        </div>
        {result.results.map((r) => (
          <details key={r.index} open={!r.passed} className={`rounded-lg border ${r.passed ? 'border-emerald-500/30' : 'border-rose-500/40'}`}>
            <summary className="cursor-pointer select-none px-3 py-2 text-sm">
              <span className={r.passed ? 'text-emerald-400' : 'text-rose-400'}>{r.passed ? '✓' : '✗'}</span> Sample {r.index + 1}
              <span className="ml-2 text-xs text-zinc-500">{r.status !== 'OK' ? VERDICTS[r.status]?.label : `${r.timeMs} ms`}</span>
            </summary>
            <div className="grid gap-2 px-3 pb-3 sm:grid-cols-3">
              <Pre label="Input">{r.input}</Pre>
              <Pre label="Expected">{r.expected}</Pre>
              <Pre label="Your output">{r.output || '(empty)'}</Pre>
            </div>
            {r.stderr && <div className="px-3 pb-3"><Pre label="stderr">{r.stderr}</Pre></div>}
          </details>
        ))}
      </div>
    );
  }

  if (result.kind === 'run') {
    const v = VERDICTS[result.status] ?? VERDICTS.OK;
    return (
      <div className="space-y-3 p-4">
        <div className={`text-sm font-semibold ${v.cls}`}>
          {v.label} <span className="font-normal text-zinc-500">· {result.timeMs} ms</span>
        </div>
        <Pre label="stdout">{result.stdout || '(empty)'}</Pre>
        <Pre label="stderr">{result.stderr}</Pre>
      </div>
    );
  }

  const v = VERDICTS[result.verdict];
  const f = result.firstFailed;
  return (
    <div className="space-y-3 p-4">
      <div className={`rounded-lg border px-3 py-2 ${v.bg}`}>
        <span className={`font-semibold ${v.cls}`}>{v.label}</span>
        <span className="ml-2 text-sm text-zinc-400">
          {result.passed}/{result.total} tests · {result.timeMs} ms
        </span>
        {result.score != null && (
          <span className="float-right font-mono text-sm font-semibold text-emerald-300">
            {result.score}{points ? ` / ${points}` : ''} pts
          </span>
        )}
      </div>
      {result.compileError && <Pre label="Compiler output">{result.compileError}</Pre>}
      {f && (
        <div className="space-y-2">
          <div className="text-sm text-zinc-400">
            Failed on test #{f.index + 1} {f.isSample ? '(sample)' : '(hidden)'}
          </div>
          <Pre label="Input">{f.input}</Pre>
          <Pre label="Expected">{f.expected}</Pre>
          <Pre label="Your output">{f.actual}</Pre>
          <Pre label="stderr">{f.stderr}</Pre>
        </div>
      )}
    </div>
  );
}
