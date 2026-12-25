import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { api } from '../lib/api';
import { VERDICTS } from '../lib/format';
import ProblemView from '../components/ProblemView';
import Workspace from '../components/Workspace';
import Spinner from '../components/Spinner';
import { SplitPane } from '../components/SplitPane';
import { CheckCircle2 } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';

function Submissions({ list, onLoad }) {
  if (!list) return <div className="p-5 text-sm text-zinc-500">Loading…</div>;
  if (!list.length) return <div className="p-5 text-sm text-zinc-500">No submissions yet. Your attempts will show up here.</div>;
  return (
    <ul className="divide-y divide-zinc-800">
      {list.map((s) => {
        const v = VERDICTS[s.verdict];
        return (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
            <span className={`w-36 font-medium ${v.cls}`}>{v.label}</span>
            <span className="font-mono text-xs text-zinc-400">{s.passed}/{s.total}</span>
            <span className="text-xs text-zinc-500">{s.language}</span>
            <span className="text-xs text-zinc-500">{s.timeMs} ms</span>
            <span className="text-xs text-zinc-600">{new Date(s.createdAt).toLocaleString()}</span>
            <button className="ml-auto text-xs text-emerald-400 hover:underline" onClick={() => onLoad(s)}>
              Load code
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Practice a problem: resizable split, description / submissions tabs (interactive UI) */
export default function Practice() {
  const { slug } = useParams();
  const [problem, setProblem] = useState(null);
  usePageTitle(problem?.title ?? 'Practice');
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('description');
  const [subs, setSubs] = useState(null);
  const [loadRequest, setLoadRequest] = useState(null);

  const loadSubs = useCallback(() => api.mySubmissions(slug).then(({ submissions }) => setSubs(submissions)).catch(() => setSubs([])), [slug]);

  useEffect(() => {
    setProblem(null);
    setError(null);
    setSubs(null);
    setTab('description');
    api.problem(slug).then(({ problem }) => setProblem(problem)).catch((e) => setError(e.message));
    loadSubs();
  }, [slug, loadSubs]);

  const onSubmitted = useCallback(
    (submission) => {
      const firstSolve = submission.verdict === 'AC' && !(subs ?? []).some((s) => s.verdict === 'AC');
      if (firstSolve && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        confetti({ particleCount: 90, spread: 70, origin: { x: 0.75, y: 0.7 } });
      }
      setSubs((prev) => [{ ...submission }, ...(prev ?? [])]);
      loadSubs(); // refresh with code
    },
    [subs, loadSubs],
  );

  if (error) return <div className="p-8 text-rose-400">{error} · <Link className="text-emerald-400" to="/problems">Back</Link></div>;
  if (!problem) return <Spinner full label="Loading problem…" />;

  const solved = subs?.some((s) => s.verdict === 'AC');

  const left = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-zinc-800 px-3 pt-2 text-sm" role="tablist">
        {[
          ['description', 'Description'],
          ['submissions', `Submissions${subs?.length ? ` (${subs.length})` : ''}`],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-3 py-2 ${tab === id ? 'border-emerald-400 text-white' : 'border-transparent text-zinc-400 hover:text-white'}`}
          >
            {label}
          </button>
        ))}
        {solved && <span className="ml-auto flex items-center gap-1 pr-2 text-xs text-emerald-400"><CheckCircle2 size={14} /> Solved</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'description' ? (
          <ProblemView problem={problem} />
        ) : (
          <Submissions
            list={subs}
            onLoad={(s) => {
              setLoadRequest({ code: s.code, language: s.language, at: Date.now() });
            }}
          />
        )}
      </div>
    </div>
  );

  return (
    <SplitPane
      storageKey="cb_split_practice"
      className="lg:h-[calc(100vh-3.5rem)]"
      left={left}
      right={
        <div className="h-[640px] lg:h-full">
          <Workspace problem={problem} scope="practice" onSubmitted={onSubmitted} loadRequest={loadRequest} />
        </div>
      }
    />
  );
}
