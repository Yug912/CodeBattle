import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../hooks/useNow';
import { useToast } from '../context/ToastContext';
import DifficultyBadge from './DifficultyBadge';

const STEPS = [
  [0, 'Reading the contests from LeetCode…'],
  [5, 'Picking random questions across them…'],
  [10, 'Rewriting each problem: new name, new story, same task…'],
  [60, 'Writing reference solutions and test generators…'],
  [100, 'Building and checking tests in the judge…'],
];
export const POINTS = { easy: 100, medium: 200, hard: 300 };

/**
 * "🔀 Remix LeetCode contests": 2–4 contest links → N new problems (renamed + reworded, tests built by our judge).
 * Calls onAdd(problems) with the new problems so the editor can add them to the contest.
 */
export default function RemixPanel({ room, onAdd }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [count, setCount] = useState(4);
  const [startedAt, setStartedAt] = useState(null);
  const [result, setResult] = useState(null);
  const now = useNow(1000, !!startedAt);
  const contests = text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  const max = Math.min(8, room);
  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const step = [...STEPS].reverse().find(([t]) => elapsed >= t)?.[1];

  async function remix() {
    if (contests.length < 2 || contests.length > 4) return toast.warning('Give 2 to 4 LeetCode contests');
    setStartedAt(Date.now());
    setResult(null);
    try {
      const out = await api.remixContests(contests, Math.min(count, max));
      setResult(out);
      onAdd(out.problems);
      toast.success(`Added ${out.problems.length} remixed problem${out.problems.length === 1 ? '' : 's'} to the contest`);
    } catch (e) {
      toast.error(e.details?.[0]?.message ?? e.message);
    } finally {
      setStartedAt(null);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-secondary w-full justify-start border border-dashed border-violet-500/40 text-left" onClick={() => setOpen(true)}>
        🔀 <span><b>Remix LeetCode contests</b> <span className="text-zinc-400">· pick random questions from 2–4 contests and reword them</span></span>
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-violet-500/40 bg-violet-500/5 p-4 text-sm" role="group" aria-label="Remix LeetCode contests">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-medium">🔀 Remix LeetCode contests</div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Random questions are picked across the contests (easy → hard). Each one gets a new name and a newly written statement with
            the same task, in stdin/stdout format. A reference solution and generator are written for it, and our judge builds and checks
            the tests. The problems are saved as your unlisted challenges. Only you can see which LeetCode problem each came from.
          </p>
        </div>
        <button type="button" className="text-zinc-500 hover:text-white" onClick={() => setOpen(false)} aria-label="Close remix">✕</button>
      </div>
      <textarea
        className="input min-h-[84px] font-mono text-xs"
        placeholder={'weekly-contest-400\nhttps://leetcode.com/contest/weekly-contest-401/\nbiweekly-contest-130'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={!!startedAt}
        aria-label="LeetCode contests, one per line"
        spellCheck={false}
      />
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-zinc-400">
          Problems
          <select className="input w-auto py-1.5" value={Math.min(count, max)} onChange={(e) => setCount(Number(e.target.value))} disabled={!!startedAt} aria-label="Number of problems">
            {Array.from({ length: Math.max(0, max - 1) }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <span className="text-xs text-zinc-500">{contests.length} contest{contests.length === 1 ? '' : 's'}</span>
        <button type="button" className="btn-primary ml-auto py-1.5" onClick={remix} disabled={!!startedAt || max < 2 || contests.length < 2}>
          {startedAt ? `Remixing… ${elapsed}s` : 'Remix'}
        </button>
      </div>
      {max < 2 && <p className="text-xs text-amber-300">The contest is full (10 problems). Remove some to remix.</p>}
      {startedAt && (
        <div className="flex items-center gap-2 text-xs text-violet-200" role="status">
          <span className="h-2 w-2 animate-pulse rounded-full bg-violet-400" /> {step} <span className="text-zinc-500">(a few minutes per problem; keep this tab open)</span>
        </div>
      )}
      {result && (
        <div className="space-y-2" data-testid="remix-result">
          <ul className="divide-y divide-zinc-800 rounded border border-zinc-800">
            {result.problems.map((p) => (
              <li key={p.slug} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="font-medium">{p.title}</span>
                <DifficultyBadge difficulty={p.difficulty} />
                <span className="text-xs text-zinc-500">{p.tests} tests · from “{p.from.title}” ({p.from.contest})</span>
                <Link to={`/challenges/${p.slug}/edit`} target="_blank" className="ml-auto text-xs text-sky-300 underline">Review ↗</Link>
              </li>
            ))}
          </ul>
          {result.failed.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-300">
              {result.failed.map((f, i) => <li key={i}>Skipped “{f.from.title}”: {f.reason}{result.problems.length ? ' (replaced with another question)' : ''}</li>)}
            </ul>
          )}
          <p className="text-xs text-zinc-500">Check each statement once before the contest starts. The source shows only on this page and in your editor.</p>
        </div>
      )}
    </div>
  );
}
