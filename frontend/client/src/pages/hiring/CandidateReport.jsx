import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { api } from '../../lib/api';
import { formatDateTime, formatElapsed, VERDICTS } from '../../lib/format';
import Spinner from '../../components/Spinner';
import DifficultyBadge from '../../components/DifficultyBadge';
import { defineEditorTheme, useEditorTheme } from '../../lib/editorTheme';

const EVENT = {
  fullscreen_exit: 'Left full screen',
  tab_hidden: 'Switched tab',
  window_blur: 'Switched window',
  left_page: 'Left the test page',
  page_unload: 'Reloaded / closed the page',
  copy_paste: 'Tried to copy/paste (blocked)',
};
const MONACO = { python: 'python', javascript: 'javascript', cpp: 'cpp', cpp20: 'cpp', cpp23: 'cpp', java: 'java' };

/** One candidate: per-problem results, every submission with code, proctoring timeline */
export default function CandidateReport() {
  const editorTheme = useEditorTheme();
  const { id, userId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    api
      .candidateReport(id, userId)
      .then((d) => {
        setData(d);
        // open the best submission of the first problem
        const first = d.submissions.filter((s) => s.problemSlug === d.problems[0]?.slug).sort((x, y) => (y.score ?? 0) - (x.score ?? 0))[0];
        setSelected(first?.id ?? d.submissions.at(-1)?.id ?? null);
      })
      .catch((e) => setError(e.message));
  }, [id, userId]);

  const byProblem = useMemo(() => {
    const out = {};
    for (const s of data?.submissions ?? []) (out[s.problemSlug] ??= []).push(s);
    return out;
  }, [data]);

  if (error) return <div className="mx-auto max-w-4xl px-4 py-8 text-rose-400">{error}</div>;
  if (!data) return <Spinner full label="Loading report…" />;
  const { candidate: c, problems, submissions } = data;
  const sel = submissions.find((s) => s.id === selected);
  const total = problems.reduce((n, p) => n + p.points, 0);
  const score = problems.reduce((n, p) => n + Math.max(0, ...(byProblem[p.slug] ?? []).map((s) => s.score ?? 0)), 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to={`/hiring/${id}`} className="text-sm text-zinc-400 hover:text-white">← All candidates</Link>
      <div className="mt-2 flex flex-wrap items-end gap-4">
        <div>
          <h1 className="text-2xl font-bold">{c.user.username}</h1>
          <p className="text-sm text-zinc-500">{c.user.email} · rating {c.user.rating}</p>
        </div>
        <div className="ml-auto flex gap-3 text-center">
          <div className="card px-4 py-2"><div className="text-xl font-bold">{Math.round(score * 100) / 100}<span className="text-sm text-zinc-500">/{total}</span></div><div className="text-[11px] text-zinc-500">Score</div></div>
          <div className="card px-4 py-2"><div className="text-xl font-bold">{formatElapsed((c.finishedAt ? new Date(c.finishedAt) : new Date(Math.min(Date.now(), new Date(c.endsAt)))) - new Date(c.startedAt))}</div><div className="text-[11px] text-zinc-500">Time used</div></div>
          <div className="card px-4 py-2"><div className={`text-xl font-bold ${c.warnings ? 'text-rose-300' : ''}`}>{c.warnings}</div><div className="text-[11px] text-zinc-500">Warnings{c.disqualified ? ' · removed' : ''}</div></div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-4">
          {problems.map((p, i) => {
            const subs = byProblem[p.slug] ?? [];
            const best = Math.max(0, ...subs.map((s) => s.score ?? 0));
            return (
              <div key={p.slug} className="card p-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-zinc-500">Q{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{p.title}</span>
                  {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
                </div>
                <div className="mt-1 font-mono text-sm">{best}/{p.points} pts · {subs.length} attempt{subs.length === 1 ? '' : 's'}</div>
                <ul className="mt-2 space-y-1">
                  {subs.length === 0 && <li className="text-xs text-zinc-500">No submissions</li>}
                  {subs.map((s) => {
                    const v = VERDICTS[s.verdict];
                    return (
                      <li key={s.id}>
                        <button
                          onClick={() => setSelected(s.id)}
                          className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs ${selected === s.id ? 'bg-emerald-500/15' : 'hover:bg-zinc-800'}`}
                        >
                          <span className={`w-24 ${v.cls}`}>{s.verdict} {s.passed}/{s.total}</span>
                          <span className="text-zinc-500">{s.language}</span>
                          <span className="ml-auto font-mono text-zinc-500">+{formatElapsed(s.offsetMs)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          <div className="card p-4">
            <h3 className="font-medium">Proctoring log</h3>
            {c.events.length === 0 ? (
              <p className="mt-1 text-xs text-zinc-500">No events. The candidate stayed in the test the whole time.</p>
            ) : (
              <ol className="mt-2 space-y-1 text-xs">
                {c.events.map((e, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-zinc-500">+{formatElapsed(new Date(e.at) - new Date(c.startedAt))}</span>
                    <span className={e.counted ? 'text-rose-300' : 'text-zinc-400'}>{EVENT[e.type] ?? e.type}{e.counted ? ' (warning)' : ''}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-2 text-[11px] text-zinc-600">Started {formatDateTime(c.startedAt)}{c.finishedAt && ` · submitted ${formatDateTime(c.finishedAt)}`}</p>
          </div>
        </aside>

        <section className="min-w-0">
          {sel ? (
            <div className="card overflow-hidden p-0">
              <div className="flex flex-wrap items-center gap-3 border-b border-zinc-800 px-4 py-2 text-sm">
                <span className={VERDICTS[sel.verdict].cls}>{VERDICTS[sel.verdict].label}</span>
                <span className="text-zinc-400">{sel.passed}/{sel.total} tests · {sel.score} pts · {sel.timeMs} ms</span>
                <span className="ml-auto text-xs text-zinc-500">{sel.language} · {formatElapsed(sel.offsetMs)} into the test</span>
              </div>
              <div className="h-[520px]">
                <Editor theme={editorTheme} beforeMount={defineEditorTheme} language={MONACO[sel.language] ?? sel.language} value={sel.code} options={{ readOnly: true, minimap: { enabled: false }, fontSize: 13, scrollBeyondLastLine: false }} />
              </div>
            </div>
          ) : (
            <div className="card text-sm text-zinc-500">No code submitted.</div>
          )}
        </section>
      </div>
    </div>
  );
}
