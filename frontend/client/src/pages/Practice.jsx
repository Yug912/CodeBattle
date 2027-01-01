import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { api } from '../lib/api';
import { VERDICTS } from '../lib/format';
import ProblemView from '../components/ProblemView';
import Workspace from '../components/Workspace';
import Spinner from '../components/Spinner';
import { SplitPane } from '../components/SplitPane';
import { CheckCircle2, FileText, History } from 'lucide-react';
import Panel, { WorkspaceFrame } from '../components/Panel';
import { usePageTitle } from '../hooks/usePageTitle';

function Submissions({ list, onLoad }) {
  if (!list) return <div className="p-5 text-sm text-zinc-500">Loading…</div>;
  if (!list.length) return <div className="p-5 text-sm text-zinc-500">No submissions yet. Your attempts will show up here.</div>;
  return (
    <div className="p-2">
      <div className="grid grid-cols-[1fr_5.5rem_4.5rem_5rem] gap-3 px-3 py-2 text-xs text-zinc-500">
        <span>Status</span>
        <span>Language</span>
        <span>Runtime</span>
        <span />
      </div>
      <ul>
        {list.map((s) => {
          // contest submissions waiting in the judge queue have no verdict yet
          const v = VERDICTS[s.verdict] ?? { label: s.state === 'error' ? 'Not judged' : 'Judging…', cls: 'text-zinc-400' };
          return (
            <li key={s.id} className="grid grid-cols-[1fr_5.5rem_4.5rem_5rem] items-center gap-3 rounded-lg px-3 py-2.5 text-sm odd:bg-white/[0.03]">
              <span className="min-w-0">
                <span className={`block font-medium ${v.cls}`}>{v.label}</span>
                <span className="text-xs text-zinc-500">{new Date(s.createdAt).toLocaleString()} · {s.passed}/{s.total}</span>
              </span>
              <span><span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-xs text-zinc-300">{s.language}</span></span>
              <span className="font-mono text-xs text-zinc-400">{s.timeMs} ms</span>
              <button className="justify-self-end text-xs text-brand-400 hover:underline" onClick={() => onLoad(s)}>
                Load code
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Practice a problem: resizable split, description / submissions tabs (interactive UI) */
export default function Practice() {
  const { slug } = useParams();
  const [problem, setProblem] = useState(null);
  usePageTitle(problem?.title ?? 'Problems');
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
    <Panel
      className="h-full"
      tabs={[
        ['description', 'Description', FileText],
        ['submissions', `Submissions${subs?.length ? ` (${subs.length})` : ''}`, History],
      ]}
      active={tab}
      onTab={setTab}
      actions={solved && <span className="flex items-center gap-1 pr-1.5 text-xs font-medium text-emerald-400"><CheckCircle2 size={14} /> Solved</span>}
      bodyClassName="overflow-y-auto"
    >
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
    </Panel>
  );

  return (
    <WorkspaceFrame className="lg:h-[calc(100vh-3rem)]">
      <SplitPane
        storageKey="cb_split_practice"
        className="min-h-0 flex-1"
        left={<div className="h-[70vh] lg:h-full">{left}</div>}
        right={
          <div className="h-[720px] lg:h-full">
            <Workspace problem={problem} scope="practice" onSubmitted={onSubmitted} loadRequest={loadRequest} />
          </div>
        }
      />
    </WorkspaceFrame>
  );
}
