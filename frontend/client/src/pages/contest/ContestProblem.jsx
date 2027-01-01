import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useNow } from '../../hooks/useNow';
import { ContestClock, liveStatus } from '../../components/ContestStatus';
import ProblemView from '../../components/ProblemView';
import Workspace from '../../components/Workspace';
import Spinner from '../../components/Spinner';
import DryRunPanel from '../../components/DryRunPanel';
import DryRunCases from '../../components/DryRunCases';
import { useContestShell } from './ContestShell';
import { SplitPane } from '../../components/SplitPane';
import Panel, { WorkspaceFrame } from '../../components/Panel';
import { FileText } from 'lucide-react';

/** Day 6: solve a contest problem. Submissions count only while the contest is live and you've joined. */
export default function ContestProblem() {
  const { slug, problemSlug } = useParams();
  const [contest, setContest] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const now = useNow(1000);
  const { proctor } = useContestShell();
  const [dryRunning, setDryRunning] = useState(false);
  const [dryState, setDryState] = useState(null);
  const [flash, setFlash] = useState(false);
  const dryRef = useRef(null);
  // "Go to the Dry Run": bring the panel into view and highlight it for a moment
  const goToDryRun = useCallback(() => {
    dryRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    setFlash(true);
    setTimeout(() => setFlash(false), 1500);
  }, []);

  const load = useCallback(async () => {
    try {
      const [{ contest: c }, p] = await Promise.all([api.contest(slug), api.contestProblem(slug, problemSlug)]);
      setContest(c);
      setData(p);
    } catch (e) {
      setError(e.message);
    }
  }, [slug, problemSlug]);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-rose-400">{error}</p>
        <Link to={`/contests/${slug}`} className="mt-3 inline-block text-emerald-400">← Back to the contest</Link>
      </div>
    );
  }
  if (!contest || !data) return <Spinner full label="Loading problem…" />;

  const status = liveStatus(contest, now);
  const index = contest.problems?.findIndex((p) => p.slug === problemSlug) ?? -1;
  const removed = proctor.disqualified;
  const finished = proctor.finished;
  const ranked = status === 'running' && contest.joined && !removed && !finished;
  const banner = removed
    ? `You were removed from this contest. You can read the problem but can't submit. Think it was a mistake? Contact the host, ${contest.owner?.username ?? 'the organiser'}.`
    : finished
      ? "You've submitted and left this contest. Your score is final; anything you submit now is practice."
    : status === 'ended'
      ? 'The contest has ended. Submissions now count as practice.'
      : contest.canManage
        ? `You're ${contest.isOwner ? 'the host' : 'a moderator'}: your submissions are practice and aren't ranked.`
        : !contest.joined
          ? 'Join the contest to have your submissions scored.'
          : null;
  const full = data.my && data.my.score >= data.points;

  return (
    <div className="flex flex-col bg-workspace lg:h-[calc(100vh-3rem)]">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-surface-1 px-4 py-2 text-sm">
        <Link to={`/contests/${slug}`} className="text-zinc-400 hover:text-white">← {contest.title}</Link>
        <span className="font-mono text-zinc-500">P{index + 1} · {data.points} pts</span>
        {data.my && (
          <span className={`font-mono ${full ? 'text-emerald-300' : 'text-amber-300'}`}>
            Your best: {data.my.score} / {data.points} ({data.my.attempts} tries)
          </span>
        )}
        <span className="ml-auto"><ContestClock contest={contest} /></span>
      </div>
      {banner && <div className="bg-zinc-800/60 px-4 py-1.5 text-center text-xs text-zinc-300">{banner}</div>}
      <WorkspaceFrame className="min-h-0 flex-1">
      <SplitPane
        storageKey="cb_split_contest"
        className="min-h-0 flex-1"
        left={
          <Panel className="h-[70vh] lg:h-full" tabs={[['description', 'Description', FileText]]} bodyClassName="overflow-y-auto">
            <ProblemView
              problem={data.problem}
              afterExamples={
                ranked && data.dryRun?.enabled ? (
                  <DryRunCases settings={data.dryRun} points={data.points} unlocked={!!dryState?.unlocked} attempt={dryState?.attempt} onGo={goToDryRun} />
                ) : null
              }
            />
          </Panel>
        }
        right={
        <div className="flex h-[720px] flex-col gap-2 lg:h-full">
          {ranked && data.dryRun?.enabled && (
            <div ref={dryRef} className={`max-h-[50%] shrink-0 overflow-y-auto rounded-lg bg-surface-1 p-2 transition-shadow ${flash ? 'ring-2 ring-amber-400' : ''}`} data-testid="dry-run-area">
              <DryRunPanel slug={slug} problemSlug={problemSlug} solved={!!data.my?.solved} onRunning={setDryRunning} onScored={load} onState={setDryState} />
            </div>
          )}
          <div className="min-h-0 flex-1">
          <Workspace
            problem={data.problem}
            scope={`contest-${slug}`}
            contestSlug={ranked ? slug : undefined}
            points={ranked ? data.points : undefined}
            disabled={status === 'upcoming' || (removed && status === 'running')}
            noClipboard={proctor.noClipboard}
            onSubmitted={ranked ? load : undefined}
            lockedReason={dryRunning ? 'Locked during your Dry Run' : undefined}
            dryRun={ranked && data.dryRun?.enabled ? { codeShare: data.dryRun.codeShare, onGo: goToDryRun } : undefined}
          />
          </div>
        </div>
        }
      />
      </WorkspaceFrame>
    </div>
  );
}
