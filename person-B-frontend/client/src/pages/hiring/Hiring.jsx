import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import EmptyState from '../../components/EmptyState';
import { SkeletonRows } from '../../components/Skeleton';
import { Briefcase, Plus, ShieldCheck } from 'lucide-react';
import { usePageTitle } from '../../hooks/usePageTitle';

export const inviteUrl = (token) => `${window.location.origin}/a/${token}`;

/** Recruiter dashboard: my assessments */
export default function Hiring() {
  usePageTitle('Hiring');
  const toast = useToast();
  const [list, setList] = useState(null);

  useEffect(() => {
    api.myAssessments().then(({ assessments }) => setList(assessments)).catch((e) => toast.error(e.message));
  }, [toast]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hiring</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Send candidates a short coding test. Each person gets their own timer, proctoring is on by default, and you see their score, time and code.
          </p>
        </div>
        <Link to="/hiring/new" className="btn-primary ml-auto"><Plus size={16} /> New assessment</Link>
      </div>

      <div className="mt-6">
        {!list && <SkeletonRows rows={3} className="h-20" />}
        {list?.length === 0 && (
          <EmptyState icon={Briefcase} title="No assessments yet" action={<Link to="/hiring/new" className="btn-primary"><Plus size={16} /> New assessment</Link>}>
            Pick a couple of problems, set a time limit and share the invite link.
          </EmptyState>
        )}
        <div className="grid gap-4 md:grid-cols-2">
          {list?.map((a) => (
            <div key={a.id} className="card card-hover flex flex-col">
              <div className="flex items-start gap-2">
                <Link to={`/hiring/${a.id}`} className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-semibold hover:text-emerald-300">{a.title}</h2>
                </Link>
                {a.proctored && <span className="text-amber-300" title="Proctored"><ShieldCheck size={16} /></span>}
                <span className={`rounded-full px-2 py-0.5 text-xs ${a.open ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                  {a.open ? 'Open' : 'Closed'}
                </span>
              </div>
              <p className="mt-1 text-xs text-zinc-500">
                {a.problems.length} problem{a.problems.length === 1 ? '' : 's'} · {a.durationMinutes} min · {a.totalPoints} pts
                {a.closesAt && ` · closes ${formatDateTime(a.closesAt)}`}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                {[
                  ['Started', a.counts.started],
                  ['In progress', a.counts.inProgress],
                  ['Finished', a.counts.finished],
                ].map(([label, n]) => (
                  <div key={label} className="rounded-lg bg-zinc-800/60 py-2">
                    <div className="text-xl font-bold">{n}</div>
                    <div className="text-[11px] text-zinc-500">{label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex gap-2">
                <Link to={`/hiring/${a.id}`} className="btn-primary flex-1 py-1.5">View results</Link>
                <button
                  className="btn-secondary py-1.5"
                  onClick={() => navigator.clipboard?.writeText(inviteUrl(a.token)).then(() => toast.success('Invite link copied'))}
                >
                  Copy link
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
