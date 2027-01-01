import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Hourglass, PencilLine, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import { useNow } from '../hooks/useNow';
import { formatClock } from '../lib/format';
import { useToast } from '../context/ToastContext';

const DONE = { correct: true, retry_correct: true, wrong: false, retry_wrong: false };

/**
 * Contest Dry Run: after passing all tests (codeShare %), work out the output of 2 small inputs by hand for the rest.
 * Everything that matters lives on the server: the inputs, the deadline and the checking. A refresh shows the same attempt.
 * onRunning(bool) tells the page to lock Run and Submit while the timer runs.
 */
export default function DryRunPanel({ slug, problemSlug, solved, onRunning, onScored, onState }) {
  const toast = useToast();
  const [state, setState] = useState(null); // { settings, unlocked, attempt }
  const [skew, setSkew] = useState(0); // server clock − our clock
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(null);
  const now = useNow(500) + skew;
  const expiredOnce = useRef(false);

  const apply = useCallback((res) => {
    setSkew(res.serverNow - Date.now());
    setState((s) => ({ ...s, ...res, attempt: res.attempt ?? s?.attempt ?? null }));
  }, []);

  const load = useCallback(() => api.dryRun(slug, problemSlug).then(apply).catch(() => {}), [slug, problemSlug, apply]);
  useEffect(() => {
    load();
  }, [load, solved]);

  const attempt = state?.attempt;
  const left = attempt?.status === 'running' ? Math.max(0, new Date(attempt.deadline).getTime() - now) : 0;
  const running = attempt?.status === 'running' && left > 0;

  useEffect(() => {
    if (state) onState?.(state); // the page shows the case cards from it
  }, [state, onState]);
  useEffect(() => {
    onRunning?.(running);
  }, [running, onRunning]);
  // the timer ran out: ask the server for the final state
  useEffect(() => {
    if (attempt?.status === 'running' && left === 0 && !expiredOnce.current) {
      expiredOnce.current = true;
      load().then(onScored);
    }
  }, [attempt?.status, left, load, onScored]);

  if (!state?.settings) return null;
  const { codeShare, timerSec, wrongRule } = state.settings;

  const act = async (key, fn) => {
    setBusy(key);
    try {
      const res = await fn();
      apply(res);
      return res;
    } catch (e) {
      toast.error(e.message);
      load();
    } finally {
      setBusy(null);
    }
  };
  const start = () => act('start', () => api.startDryRun(slug, problemSlug));
  const skip = () => act('skip', () => api.skipDryRun(slug, problemSlug)).then(() => onScored?.());
  const answer = async (slot) => {
    const res = await act(`a${slot}`, () => api.answerDryRun(slug, problemSlug, slot, answers[slot] ?? ''));
    if (!res) return;
    setAnswers((a) => ({ ...a, [slot]: '' }));
    if (res.correct) toast.success('Correct!');
    else toast.warning(res.retry ? 'Not quite. Here is a new input, worth half.' : res.tryAgain ? 'Not quite. Try again.' : 'Not quite.');
    onScored?.();
  };

  const box = 'rounded-lg border px-3 py-2 text-sm';
  if (!state.unlocked) {
    return (
      <div className={`${box} border-zinc-800 text-zinc-400`} data-testid="dry-run-locked">
        <PencilLine size={14} className="mr-1 inline text-amber-300" />
        Dry Run contest: passing every test gives {codeShare}% of the points. Then you work out the output of 2 small inputs by
        hand for the other {100 - codeShare}%.
      </div>
    );
  }
  if (!attempt) {
    return (
      <div className={`${box} flex flex-wrap items-center gap-3 border-amber-500/30 bg-amber-500/5`}>
        <span className="font-medium text-amber-300" data-testid="dry-run-partial">Partially submitted ({codeShare}%)</span>
        <span className="text-xs text-zinc-400">
          {timerSec
            ? `You'll get 2 small inputs and ${timerSec}s to write their outputs. Run and Submit are locked meanwhile.`
            : "You'll get 2 small inputs to write the outputs of, with no time limit. Run and Submit stay locked until you finish or stop."}
          {wrongRule === 'retry' && ' A wrong answer gets one retry with a new input, for half the points.'}
          {wrongRule === 'unlimited' && ' You can try each input as many times as you like.'}
        </span>
        <button className="btn-primary ml-auto py-1 text-xs" onClick={start} disabled={busy === 'start'}>
          {busy === 'start' ? 'Starting…' : 'Start Dry Run'}
        </button>
      </div>
    );
  }
  if (!running) {
    const full = attempt.finishReason === 'answered';
    return (
      <div className={`${box} ${full ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`} data-testid="dry-run-done">
        <span className={`font-medium ${full ? 'text-emerald-300' : 'text-amber-300'}`}>
          {full ? `Fully submitted (${attempt.totalPct}%)` : `Partially submitted (${attempt.totalPct}%)`}
        </span>
        <span className="ml-2 text-xs text-zinc-400">
          {full ? 'Dry Run finished.' : attempt.finishReason === 'skipped' ? 'You stopped the Dry Run.' : attempt.noTimer ? 'The contest ended.' : 'Time ran out.'}
          {' '}
          {attempt.slots.map((s, i) => `Input ${i + 1}: ${DONE[s.state] === true ? '✓' : DONE[s.state] === false ? '✗' : '—'}`).join(' · ')}
        </span>
      </div>
    );
  }

  return (
    <div className={`${box} space-y-3 border-amber-500/40 bg-zinc-900`} data-testid="dry-run-running">
      <div className="flex items-center gap-2">
        <span className="font-semibold">Dry Run</span>
        <span className="text-xs text-zinc-400">Write the exact output your program should print.</span>
        {attempt.noTimer ? (
          <span className="ml-auto text-xs text-zinc-400" data-testid="dry-run-clock">No time limit</span>
        ) : (
          <span className={`ml-auto inline-flex items-center gap-1 font-mono ${left < 15_000 ? 'text-rose-300' : 'text-amber-300'}`} data-testid="dry-run-clock">
            <Hourglass size={13} /> {formatClock(Math.ceil(left / 1000) * 1000)}
          </span>
        )}
      </div>
      {attempt.slots.map((s, i) => {
        const retry = s.state === 'retry';
        const done = DONE[s.state];
        return (
          <div key={i} className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-zinc-400">
              Input {i + 1}
              {done === true && <CheckCircle2 size={13} className="text-emerald-400" />}
              {done === false && <XCircle size={13} className="text-rose-400" />}
              {retry && <span className="text-amber-300">Not quite. New input, for half the points:</span>}
              {done === undefined && s.wrongTries > 0 && <span className="text-amber-300">{s.wrongTries} wrong {s.wrongTries === 1 ? 'try' : 'tries'} so far</span>}
            </div>
            <pre className="max-h-24 overflow-auto rounded bg-zinc-950 px-2 py-1 font-mono text-xs">{retry ? s.retryInput : s.input}</pre>
            {done === undefined && (
              <div className="flex items-start gap-2">
                <textarea
                  className="input min-h-[52px] flex-1 font-mono text-xs"
                  value={answers[i] ?? ''}
                  onChange={(e) => setAnswers((a) => ({ ...a, [i]: e.target.value }))}
                  placeholder="Expected output"
                  aria-label={`Output for input ${i + 1}`}
                />
                <button className="btn-secondary py-1 text-xs" onClick={() => answer(i)} disabled={busy === `a${i}`}>
                  {busy === `a${i}` ? 'Checking…' : 'Check'}
                </button>
              </div>
            )}
          </div>
        );
      })}
      <div className="flex items-center justify-between text-xs text-zinc-500">
        <span>So far: {attempt.totalPct}%</span>
        <button className="text-zinc-400 hover:text-white" onClick={skip} disabled={busy === 'skip'}>
          Stop and keep {attempt.totalPct}%
        </button>
      </div>
    </div>
  );
}
