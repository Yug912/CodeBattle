import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAssessment } from './AssessmentShell';
import ProblemView from '../../components/ProblemView';
import Workspace from '../../components/Workspace';
import Spinner from '../../components/Spinner';
import { SplitPane } from '../../components/SplitPane';
import Panel, { WorkspaceFrame } from '../../components/Panel';
import { FileText } from 'lucide-react';

/** Candidate solving one assessment problem */
export default function AssessmentProblem() {
  const { slug } = useParams();
  const { token, running, data, proctor, refresh } = useAssessment();
  const [p, setP] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(
    () => api.assessmentProblem(token, slug).then(setP).catch((e) => setError(e.message)),
    [token, slug],
  );
  useEffect(() => {
    load();
  }, [load]);

  if (!running && !data.isOwner) return <Navigate to={`/a/${token}`} replace />;
  if (error) return <div className="p-8 text-rose-400">{error}</div>;
  if (!p) return <Spinner full label="Loading problem…" />;
  const idx = data.problems?.findIndex((x) => x.slug === slug) ?? 0;

  return (
    <div className="flex flex-col bg-workspace lg:h-[calc(100vh-3rem)]">
      <div className="flex items-center gap-3 border-b border-line bg-surface-1 px-4 py-2 text-sm">
        <Link to={`/a/${token}`} className="text-zinc-400 hover:text-white">← All problems</Link>
        <span className="font-mono text-zinc-500">Q{idx + 1} · {p.points} pts</span>
        {p.my && <span className={`font-mono ${p.my.solved ? 'text-emerald-300' : 'text-amber-300'}`}>Your best: {p.my.score}/{p.points}</span>}
      </div>
      <WorkspaceFrame className="min-h-0 flex-1">
      <SplitPane
        storageKey="cb_split_assess"
        className="min-h-0 flex-1"
        left={
          <Panel className="h-[70vh] lg:h-full" tabs={[['description', 'Description', FileText]]} bodyClassName="overflow-y-auto">
            <ProblemView problem={p.problem} />
          </Panel>
        }
        right={
          <div className="h-[600px] lg:h-full">
            <Workspace
              problem={p.problem}
              scope={`assess-${token}`}
              assessmentToken={data.isOwner ? undefined : token}
              points={p.points}
              noClipboard={proctor.active}
              disabled={data.isOwner}
              onSubmitted={() => {
                load();
                refresh();
              }}
            />
          </div>
        }
      />
      </WorkspaceFrame>
    </div>
  );
}
