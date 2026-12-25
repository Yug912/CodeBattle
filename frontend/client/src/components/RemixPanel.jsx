import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { writeTestZip, writeMultiTestZip, downloadBlob, slugName } from '../lib/testZip';
import DifficultyBadge from './DifficultyBadge';
import AiChecks from './AiChecks';
import { Shuffle, X, RotateCcw } from 'lucide-react';

export const POINTS = { easy: 100, medium: 200, hard: 300 };
const STATE_TEXT = { queued: 'waiting', interrupted: 'interrupted by a server restart', failed: 'skipped' };

/**
 * "🔀 Remix contests": 2–4 LeetCode / Codeforces / CodeChef contests → N new problems (renamed + reworded by AI, checked
 * by our judge). The work is a saved session built in the background: the host can close the tab and come back.
 * Codeforces doesn't let servers read its statements, so picked Codeforces questions get boxes for the statement and
 * examples. The editor owns `session` (and polls it while a build runs).
 */
export default function RemixPanel({ room, session, onSession, contestSlug }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [count, setCount] = useState(4);
  const [busy, setBusy] = useState(false);
  const [statements, setStatements] = useState({}); // pool index → pasted Codeforces statement
  const [examples, setExamples] = useState({}); // pool index → [{ input, output }]
  const [zipping, setZipping] = useState(null);
  const contests = text.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
  const max = Math.min(8, room);
  const n = Math.min(count, max);

  const pool = session?.pool ?? [];
  const started = pool.some((it) => it.state !== 'unused');
  const running = session?.build?.status === 'running';
  const toPaste = session && !started ? pool.slice(0, session.count).filter((it) => it.needsStatement) : [];
  const progress = pool.filter((it) => ['queued', 'building', 'in_use', 'failed', 'interrupted'].includes(it.state) && !it.replaces);
  const built = pool.filter((it) => it.problemSlug && session.built?.[it.problemSlug] && ['in_use', 'offered'].includes(it.state));
  const interrupted = pool.some((it) => it.state === 'interrupted');

  const fail = (e) => toast.error(e.details?.[0]?.message ?? e.message);

  async function start() {
    if (contests.length < 2 || contests.length > 4) return toast.warning('Give 2 to 4 contests');
    setBusy(true);
    try {
      const { session: s } = await api.createRemixSession(contests, n, contestSlug);
      onSession(s);
      setStatements({});
      setExamples({});
      if (!s.pool.slice(0, s.count).some((it) => it.needsStatement)) onSession((await api.buildRemix(s.id)).session);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function buildWithStatements() {
    setBusy(true);
    try {
      for (const it of toPaste) {
        const st = statements[it.index]?.trim();
        if (!st) continue;
        const ex = (examples[it.index] ?? []).filter((e) => e.input.trim() && e.output.trim());
        await api.setRemixStatement(session.id, it.index, st, ex);
      }
      onSession((await api.buildRemix(session.id)).session);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  // the old remix stays saved (and its problems stay in your challenges); it just isn't reopened on a new contest page
  async function startOver() {
    api.dismissRemix(session.id).catch(() => {});
    onSession(null);
  }

  async function retry() {
    try {
      onSession((await api.retryRemix(session.id)).session);
    } catch (e) {
      fail(e);
    }
  }

  async function downloadTests(items) {
    setZipping(items.length === 1 ? items[0].problemSlug : 'all');
    try {
      const full = await Promise.all(items.map((it) => api.challenge(it.problemSlug).then((r) => r.challenge)));
      if (full.length === 1) downloadBlob(await writeTestZip(full[0].hiddenTests), `${slugName(full[0].title)}-tests.zip`);
      else downloadBlob(await writeMultiTestZip(full.map((c) => ({ name: c.title, tests: c.hiddenTests }))), 'remixed-contest-tests.zip');
    } catch (e) {
      toast.error(`Couldn't make the ZIP: ${e.message}`);
    } finally {
      setZipping(null);
    }
  }

  if (!open && !session) {
    return (
      <button type="button" className="btn-secondary w-full justify-center py-2 text-sm" onClick={() => setOpen(true)} disabled={max < 2}>
        <Shuffle size={15} /> Remix contests (LeetCode, Codeforces, CodeChef)
      </button>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-violet-500/30 bg-violet-500/5 p-4">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 font-medium"><Shuffle size={16} className="text-violet-300" /> Remix contests</h3>
        {!session && (
          <button type="button" className="rounded p-1 text-zinc-400 hover:bg-white/5" onClick={() => setOpen(false)} aria-label="Close remix">
            <X size={15} />
          </button>
        )}
        {session && !running && (
          <button type="button" className="text-xs text-zinc-400 underline" onClick={startOver}>Start a new remix</button>
        )}
      </div>

      {!session && (
        <>
          <p className="text-xs text-zinc-400">
            Random questions from 2–4 past contests become new problems: a new name and a newly written statement with the same task, in
            stdin/stdout format. Each one is checked against the original examples and a separately written brute force before you see it.
            The work is saved, so you can close this tab and come back.
          </p>
          <label className="block text-xs text-zinc-400">
            Contests, one per line
            <textarea
              className="input mt-1 min-h-[80px] font-mono text-xs"
              placeholder={'weekly-contest-400\ncodeforces.com/contest/2000\nSTART150D'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Contests, one per line"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-400">
              Problems
              <select className="input w-20 py-1" value={n} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of problems">
                {Array.from({ length: Math.max(0, max - 1) }, (_, i) => i + 2).map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <button type="button" className="btn-primary py-1.5" onClick={start} disabled={busy || contests.length < 2 || max < 2}>
              {busy ? 'Picking…' : 'Remix'}
            </button>
          </div>
          {max < 2 && <p className="text-xs text-amber-300">The contest is full (10 problems). Remove some to remix.</p>}
        </>
      )}

      {session && !started && toPaste.length > 0 && (
        <div className="space-y-3 rounded border border-amber-500/30 bg-amber-500/5 p-3" data-testid="paste-statements">
          <p className="text-xs text-amber-200">
            Codeforces doesn’t let servers download its statements. Open each picked problem below, copy its statement (including the
            input/output sections) and paste it here, then copy each example’s input and output into the boxes under it. The new
            problem’s solution is checked against those examples, so a problem without them is skipped. Any left empty are replaced
            with other picked questions.
          </p>
          {toPaste.map((q) => {
            const i = q.index;
            const list = examples[i]?.length ? examples[i] : [{ input: '', output: '' }];
            return (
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
                  disabled={busy}
                  aria-label={`Statement of ${q.title}`}
                />
                {list.map((ex, k) => (
                  <div key={k} className="grid gap-2 sm:grid-cols-2">
                    {['input', 'output'].map((field) => (
                      <textarea
                        key={field}
                        className="input min-h-[52px] font-mono text-xs"
                        placeholder={`Example ${k + 1} ${field}`}
                        value={ex[field]}
                        onChange={(e) => setExamples((all) => ({ ...all, [i]: list.map((x, j) => (j === k ? { ...x, [field]: e.target.value } : x)) }))}
                        disabled={busy}
                        aria-label={`Example ${k + 1} ${field} of ${q.title}`}
                      />
                    ))}
                  </div>
                ))}
                {list.length < 5 && (
                  <button type="button" className="text-xs text-sky-300 underline disabled:opacity-50" onClick={() => setExamples((all) => ({ ...all, [i]: [...list, { input: '', output: '' }] }))} disabled={busy}>
                    + another example
                  </button>
                )}
              </div>
            );
          })}
          <button type="button" className="btn-primary py-1.5" onClick={buildWithStatements} disabled={busy}>
            {busy ? 'Starting…' : 'Build the contest problems'}
          </button>
        </div>
      )}

      {progress.length > 0 && (
        <ul className="space-y-1 text-xs" data-testid="remix-progress">
          {progress.map((it) => (
            <li key={it.index} className="flex flex-wrap items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${it.state === 'building' ? 'animate-pulse bg-violet-400' : it.state === 'in_use' ? 'bg-emerald-400' : it.state === 'failed' ? 'bg-rose-400' : 'bg-zinc-600'}`} />
              <span className="text-zinc-300">{it.title}</span>
              <DifficultyBadge difficulty={it.difficulty} />
              <span className="text-zinc-500">
                {it.state === 'building' ? `${it.step ?? 'working'}…` : it.state === 'in_use' ? 'built' : STATE_TEXT[it.state]}
                {it.state === 'failed' && it.reason ? `: ${it.reason}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
      {running && <p className="text-xs text-violet-200" role="status">Building in the background (a few minutes per problem). You can close this tab and come back.</p>}
      {interrupted && !running && (
        <button type="button" className="btn-secondary py-1.5 text-xs" onClick={retry}>
          <RotateCcw size={13} /> Retry the interrupted work
        </button>
      )}

      {built.length > 0 && (
        <div className="space-y-2" data-testid="remix-result">
          <ul className="divide-y divide-zinc-800 rounded border border-zinc-800">
            {built.map((it) => {
              const p = session.built[it.problemSlug];
              return (
                <li key={it.problemSlug} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <span className="font-medium">{p.title}</span>
                  <DifficultyBadge difficulty={p.difficulty} />
                  <span className="text-xs text-zinc-500">{p.tests} tests · from “{it.title}” ({it.contest}){it.state === 'offered' ? ' · preview' : ''}</span>
                  <span className="ml-auto flex gap-3 text-xs">
                    <button type="button" className="text-emerald-300 underline disabled:opacity-50" onClick={() => downloadTests([it])} disabled={!!zipping}>
                      {zipping === it.problemSlug ? 'Zipping…' : '⬇ tests.zip'}
                    </button>
                    <Link to={`/challenges/${it.problemSlug}/edit`} target="_blank" className="text-sky-300 underline">Review ↗</Link>
                  </span>
                  <AiChecks checks={p.checks} className="w-full" />
                </li>
              );
            })}
          </ul>
          {built.length > 1 && (
            <button type="button" className="btn-secondary py-1.5 text-xs" onClick={() => downloadTests(built)} disabled={!!zipping}>
              {zipping === 'all' ? 'Zipping…' : '⬇ Download all tests (ZIP, a folder per problem)'}
            </button>
          )}
          <p className="text-xs text-zinc-500">The source shows only to you, here and in your editor.</p>
        </div>
      )}
    </div>
  );
}
