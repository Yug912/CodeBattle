import { useEffect, useState } from 'react';
import { PencilLine, Plus, X } from 'lucide-react';
import { api } from '../lib/api';

export const DRY_RUN_DEFAULTS = { enabled: false, codeShare: 80, timerSec: 90, wrongRule: 'one_attempt' };
export const inputsNeeded = (rule) => (rule === 'retry' ? 4 : 2);

/** Problems without enough Dry Run inputs: [{ slug, title, have, need }] (empty when Dry Run is off) */
export function dryRunShortfall(dryRun, inputs, problems, counts) {
  if (!dryRun?.enabled) return [];
  const need = inputsNeeded(dryRun.wrongRule);
  return problems
    .map((p) => ({ ...p, have: (counts[p.slug]?.smallHidden ?? 0) + inputs.filter((h) => h.slug === p.slug && h.input.trim()).length, need }))
    .filter((p) => p.have < need);
}

/**
 * Contest editor: Dry Run settings and the host's own small inputs per problem.
 * Counts come from the server (small hidden tests per problem). Expected outputs are worked out on the server when
 * the contest is saved; only problems with no solver and no reference solution need the host to type the output.
 */
export default function DryRunSettings({ dryRun, inputs, problems, counts, onCounts, onChange, onInputs, disabled }) {
  const [limits, setLimits] = useState({ input: 80, output: 40 });
  const slugs = problems.map((p) => p.slug).join(',');

  useEffect(() => {
    if (!dryRun.enabled || !slugs) return;
    api
      .dryRunCounts(slugs.split(','))
      .then((r) => {
        onCounts(r.counts);
        setLimits(r.limits);
      })
      .catch(() => {});
  }, [dryRun.enabled, slugs]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => onChange({ ...dryRun, [k]: v });
  const need = inputsNeeded(dryRun.wrongRule);
  const noTimer = Number(dryRun.timerSec) === 0;
  const updateInput = (i, patch) => onInputs(inputs.map((h, j) => (j === i ? { ...h, ...patch } : h)));

  return (
    <div className="rounded-lg border border-zinc-800 p-4" data-testid="dry-run-settings">
      <label className="flex items-start gap-3">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-emerald-500" checked={dryRun.enabled} onChange={(e) => set('enabled', e.target.checked)} disabled={disabled} />
        <span>
          <span className="flex items-center gap-1.5 font-medium"><PencilLine size={15} className="text-amber-300" /> Dry Run</span>
          <span className="block text-xs text-zinc-400">
            Passing every test gives part of the points. For the rest, participants work out the output of 2 small inputs by hand.
            {disabled && ' Locked: the contest has started.'}
          </span>
        </span>
      </label>
      {dryRun.enabled && (
        <div className="mt-3 space-y-4 pl-7">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm">
              <span className="label">Code share</span>
              <span className="flex items-center gap-1">
                <input type="number" min={50} max={90} className="input py-1" value={dryRun.codeShare} onChange={(e) => set('codeShare', e.target.value)} disabled={disabled} aria-label="Code share percent" />%
              </span>
            </label>
            <label className="block text-sm">
              <span className="label">Timer (both inputs)</span>
              {noTimer ? (
                <span className="flex h-[30px] items-center text-zinc-300">No timer</span>
              ) : (
                <span className="flex items-center gap-1">
                  <input type="number" min={30} max={600} className="input py-1" value={dryRun.timerSec} onChange={(e) => set('timerSec', e.target.value)} disabled={disabled} aria-label="Timer in seconds" />s
                </span>
              )}
              <span className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400">
                <input type="checkbox" className="h-3.5 w-3.5 accent-emerald-500" checked={noTimer} onChange={(e) => set('timerSec', e.target.checked ? 0 : 90)} disabled={disabled} aria-label="No timer" />
                No timer
              </span>
            </label>
            <label className="block text-sm">
              <span className="label">Wrong answer</span>
              <select className="input py-1" value={dryRun.wrongRule} onChange={(e) => set('wrongRule', e.target.value)} disabled={disabled}>
                <option value="one_attempt">One attempt</option>
                <option value="retry">One retry, new input, half points</option>
                <option value="unlimited">Unlimited attempts, same input</option>
              </select>
            </label>
          </div>
          <p className="text-xs text-zinc-500">
            Each correct answer is worth {(100 - Number(dryRun.codeShare || 0)) / 2}% of a problem's points
            {dryRun.wrongRule === 'retry' && `, a correct retry ${(100 - Number(dryRun.codeShare || 0)) / 4}%`}
            {dryRun.wrongRule === 'unlimited' && ', with as many tries as they like on the same input'}.
            {noTimer && ' With no timer, Run and Submit stay locked until they finish or stop the Dry Run (or the contest ends).'} Each problem needs at least {need} small inputs
            (input up to {limits.input} characters, output up to {limits.output}). Public examples are never used.
          </p>
          <ul className="space-y-3">
            {problems.map((p) => {
              const mine = inputs.map((h, i) => ({ ...h, i })).filter((h) => h.slug === p.slug);
              const c = counts[p.slug];
              const have = (c?.smallHidden ?? 0) + mine.filter((h) => h.input.trim()).length;
              return (
                <li key={p.slug} className="rounded border border-zinc-800 px-3 py-2 text-sm" data-testid={`dry-run-count-${p.slug}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">{p.title ?? p.slug}</span>
                    <span className={`font-mono text-xs ${have >= need ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {c ? `${c.smallHidden} small tests + ${mine.length} yours = ${have}/${need}` : '…'}
                    </span>
                    {!disabled && (
                      <button type="button" className="inline-flex items-center gap-1 text-xs text-emerald-400" onClick={() => onInputs([...inputs, { slug: p.slug, input: '', output: '' }])}>
                        <Plus size={12} /> Add input
                      </button>
                    )}
                  </div>
                  {mine.map((h) => (
                    <div key={h.i} className="mt-2 flex items-start gap-2">
                      <textarea className="input min-h-[44px] flex-1 font-mono text-xs" maxLength={limits.input} value={h.input} onChange={(e) => updateInput(h.i, { input: e.target.value })} placeholder="Input" aria-label="Dry Run input" disabled={disabled} />
                      {c?.needsOutput && (
                        <textarea className="input min-h-[44px] flex-1 font-mono text-xs" maxLength={limits.output} value={h.output ?? ''} onChange={(e) => updateInput(h.i, { output: e.target.value })} placeholder="Expected output (this problem has no reference solution)" aria-label="Dry Run output" disabled={disabled} />
                      )}
                      {!disabled && (
                        <button type="button" className="rounded p-1 text-rose-400 hover:bg-rose-500/10" onClick={() => onInputs(inputs.filter((_, j) => j !== h.i))} aria-label="Remove input">
                          <X size={14} />
                        </button>
                      )}
                    </div>
                  ))}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
