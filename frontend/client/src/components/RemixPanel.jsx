import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useNow } from '../hooks/useNow';
import { useToast } from '../context/ToastContext';
import { writeTestZip, writeMultiTestZip, downloadBlob, slugName } from '../lib/testZip';
import DifficultyBadge from './DifficultyBadge';
import { Shuffle, X } from 'lucide-react';

const STEPS = [
  [0, 'Reading the full statements…'],
  [10, 'Rewriting each problem: new name, new story, same task…'],
  [60, 'Writing reference solutions and test generators…'],
  [100, 'Building and checking tests in the judge…'],
];
export const POINTS = { easy: 100, medium: 200, hard: 300 };

/**
 * "🔀 Remix contests": 2–4 LeetCode / Codeforces / CodeChef contests → N new problems (renamed + reworded, tests built
 * by our judge). Step 1 picks random questions; Codeforces doesn't let servers read its statements, so picked
 * Codeforces questions get a box for the host to paste the statement. Step 2 builds them.
 * Calls onAdd(problems) with the new problems so the editor can add them to the contest.
 */
export default function RemixPanel({ room, onAdd }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [count, setCount] = useState(4);
  const [planning, setPlanning] = useState(false);
  const [plan, setPlan] = useState(null); // { picks, poolSize, count, contests } while waiting for pasted statements
  const [statements, setStatements] = useState({}); // pick index → pasted Codeforces statement
  const [startedAt, setStartedAt] = useState(null);
  const [result, setResult] = useState(null);
  const [zipping, setZipping] = useState(null);
  const now = useNow(1000, !!startedAt);
  const contests = text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  const max = Math.min(8, room);
  const n = Math.min(count, max);
  const busy = planning || !!startedAt;
  const elapsed = startedAt ? Math.floor((now - startedAt) / 1000) : 0;
  const step = [...STEPS].reverse().find(([t]) => elapsed >= t)?.[1];

  async function start() {
    if (contests.length < 2 || contests.length > 4) return toast.warning('Give 2 to 4 contests');
    setResult(null);
    setPlanning(true);
    try {
      const { picks, poolSize } = await api.planRemix(contests, n);
      const needPaste = picks.slice(0, n).some((q) => q.needsStatement);
      if (needPaste) {
        setStatements({});
        setPlan({ picks, poolSize, count: n, contests });
      } else {
        await build(contests, n, picks, poolSize);
      }
    } catch (e) {
      toast.error(e.details?.[0]?.message ?? e.message);
    } finally {
      setPlanning(false);
    }
  }

  async function build(list, howMany, picks, poolSize) {
    setStartedAt(Date.now());
    try {
      const out = await api.remixContests(list, howMany, picks, poolSize);
      setResult(out);
      setPlan(null);
      onAdd(out.problems);
      toast.success(`Added ${out.problems.length} remixed problem${out.problems.length === 1 ? '' : 's'} to the contest`);
    } catch (e) {
      toast.error(e.details?.[0]?.message ?? e.message);
    } finally {
      setStartedAt(null);
    }
  }

  function buildWithStatements() {
    const picks = plan.picks.map((q, i) => (q.needsStatement ? { ...q, statement: statements[i]?.trim() || undefined } : q));
    if (!picks.some((q) => !q.needsStatement || q.statement)) return toast.warning('Paste at least one statement, or add contests from other sites');
    build(plan.contests, plan.count, picks, plan.poolSize);
  }

  /** The hidden tests of remixed problems, as ZIP downloads (one problem, or all in one ZIP with a folder each) */
  async function downloadTests(problems) {
    setZipping(problems.length === 1 ? problems[0].slug : 'all');
    try {
      const full = await Promise.all(problems.map((p) => api.challenge(p.slug).then((r) => r.challenge)));
      if (full.length === 1) downloadBlob(await writeTestZip(full[0].hiddenTests), `${slugName(full[0].title)}-tests.zip`);
      else downloadBlob(await writeMultiTestZip(full.map((c) => ({ name: c.title, tests: c.hiddenTests }))), 'remixed-contest-tests.zip');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setZipping(null);
    }
  }

  if (!open) {
    return (
      <button type="button" className="btn-secondary w-full justify-start border border-dashed border-violet-500/40 text-left" onClick={() => setOpen(true)}>
        <Shuffle size={16} className="shrink-0 text-violet-300" /> <span><b>Remix contests</b> <span className="text-zinc-400">· LeetCode, Codeforces or CodeChef: pick random questions from 2–4 contests and reword them</span></span>
      </button>
    );
  }

  const toPaste = plan ? plan.picks.map((q, i) => ({ q, i })).filter(({ q, i }) => q.needsStatement && i < plan.count) : [];

  return (
    <div className="space-y-3 rounded-lg border border-violet-500/40 bg-violet-500/5 p-4 text-sm" role="group" aria-label="Remix contests">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-medium"><Shuffle size={16} className="text-violet-300" /> Remix contests</div>
          <p className="mt-0.5 text-xs text-zinc-400">
            Mix LeetCode, Codeforces and CodeChef contests. Random questions are picked across them (easy → hard). Each one gets a new
            name and a newly written statement with the same task, in stdin/stdout format. A reference solution and generator are
            written for it, and our judge builds and checks the tests, which you can download as a ZIP. The problems are saved as
            your unlisted challenges. Only you can see where each came from.
          </p>
        </div>
        <button type="button" className="text-zinc-500 hover:text-white" onClick={() => setOpen(false)} aria-label="Close remix"><X size={16} /></button>
      </div>
      <textarea
        className="input min-h-[96px] font-mono text-xs"
        placeholder={'weekly-contest-400\nhttps://codeforces.com/contest/2000\nSTART150D\nhttps://leetcode.com/contest/biweekly-contest-130/'}
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={busy || !!plan}
        aria-label="Contests, one per line"
        spellCheck={false}
      />
      <p className="text-xs text-zinc-500">
        LeetCode: <code>weekly-contest-400</code> · Codeforces: <code>codeforces.com/contest/2000</code> or <code>cf2000</code> · CodeChef: <code>START150D</code> or its link
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-zinc-400">
          Problems
          <select className="input w-auto py-1.5" value={n} onChange={(e) => setCount(Number(e.target.value))} disabled={busy || !!plan} aria-label="Number of problems">
            {Array.from({ length: Math.max(0, max - 1) }, (_, i) => i + 2).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <span className="text-xs text-zinc-500">{contests.length} contest{contests.length === 1 ? '' : 's'}</span>
        {!plan && (
          <button type="button" className="btn-primary ml-auto py-1.5" onClick={start} disabled={busy || max < 2 || contests.length < 2}>
            {startedAt ? `Remixing… ${elapsed}s` : planning ? 'Picking questions…' : 'Remix'}
          </button>
        )}
      </div>
      {max < 2 && <p className="text-xs text-amber-300">The contest is full (10 problems). Remove some to remix.</p>}

      {plan && (
        <div className="space-y-3 rounded border border-amber-500/30 bg-amber-500/5 p-3" data-testid="paste-statements">
          <p className="text-xs text-amber-200">
            Codeforces doesn’t let servers download its statements. Open each picked problem below, copy its statement (including the
            input/output sections and examples) and paste it here. Any left empty are replaced with other picked questions.
          </p>
          {toPaste.map(({ q, i }) => (
            <div key={i} className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-medium">{q.title}</span>
                <DifficultyBadge difficulty={q.difficulty} />
                <a href={q.url} target="_blank" rel="noreferrer" className="text-sky-300 underline">Open on Codeforces ↗</a>
              </div>
              <textarea
                className="input min-h-[90px] text-xs"
                placeholder="Paste the full statement here"
                value={statements[i] ?? ''}
                onChange={(e) => setStatements((s) => ({ ...s, [i]: e.target.value }))}
                disabled={!!startedAt}
                aria-label={`Statement of ${q.title}`}
              />
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary py-1.5" onClick={buildWithStatements} disabled={!!startedAt}>
              {startedAt ? `Remixing… ${elapsed}s` : 'Build the contest problems'}
            </button>
            <button type="button" className="btn py-1.5 text-zinc-400" onClick={() => setPlan(null)} disabled={!!startedAt}>Back</button>
          </div>
        </div>
      )}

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
                <span className="ml-auto flex gap-3 text-xs">
                  <button type="button" className="text-emerald-300 underline disabled:opacity-50" onClick={() => downloadTests([p])} disabled={!!zipping}>
                    {zipping === p.slug ? 'Zipping…' : '⬇ tests.zip'}
                  </button>
                  <Link to={`/challenges/${p.slug}/edit`} target="_blank" className="text-sky-300 underline">Review ↗</Link>
                </span>
              </li>
            ))}
          </ul>
          {result.problems.length > 1 && (
            <button type="button" className="btn-secondary py-1.5 text-xs" onClick={() => downloadTests(result.problems)} disabled={!!zipping}>
              {zipping === 'all' ? 'Zipping…' : `⬇ Download all tests (ZIP, a folder per problem)`}
            </button>
          )}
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
