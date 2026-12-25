import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatDateTime, formatElapsed, VERDICTS } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import EmptyState from '../../components/EmptyState';
import Spinner from '../../components/Spinner';
import { inviteUrl } from './Hiring';
import { Send, TriangleAlert } from 'lucide-react';

const STATUS = {
  in_progress: ['● In progress', 'bg-sky-500/15 text-sky-300'],
  finished: ['Finished', 'bg-zinc-800 text-zinc-300'],
};

/** Recruiter view of one assessment: invite link + ranked candidates (auto-refreshes) */
export default function AssessmentResults() {
  const { id } = useParams();
  const toast = useToast();
  const navigate = useNavigate();
  const [a, setA] = useState(null);
  const [res, setRes] = useState(null);

  const load = useCallback(async () => {
    try {
      const [{ assessment }, results] = await Promise.all([api.assessment(id), api.assessmentResults(id)]);
      setA(assessment);
      setRes(results);
    } catch (e) {
      toast.error(e.message);
      navigate('/hiring');
    }
  }, [id, toast, navigate]);

  useEffect(() => {
    load();
    const t = setInterval(load, 20_000); // candidates may be mid-test
    return () => clearInterval(t);
  }, [load]);

  if (!a || !res) return <Spinner full label="Loading results…" />;
  const link = inviteUrl(a.token);

  const rotate = async () => {
    if (!confirm('Create a new link? The old link will stop working for anyone who has not started yet.')) return;
    await api.rotateAssessmentLink(id);
    toast.success('New invite link created');
    load();
  };
  const remove = async () => {
    if (!confirm('Delete this assessment?')) return;
    try {
      await api.deleteAssessment(id);
      navigate('/hiring');
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Link to="/hiring" className="text-sm text-zinc-400 hover:text-white">← All assessments</Link>
      <div className="mt-2 flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">{a.title}</h1>
          <p className="text-sm text-zinc-500">
            {a.problems.length} problems · {a.durationMinutes} min each · {a.totalPoints} pts {a.proctored && '· proctored'}
            {a.closesAt && ` · closes ${formatDateTime(a.closesAt)}`}
          </p>
        </div>
        <Link to={`/hiring/${id}/edit`} className="btn-secondary">Edit</Link>
        {a.counts.started === 0 && <button className="btn text-rose-400 hover:bg-rose-500/10" onClick={remove}>Delete</button>}
      </div>

      <div className="card mt-6 flex flex-wrap items-center gap-3 border-emerald-500/30">
        <span className="text-sm text-zinc-400">Invite link</span>
        <code className="min-w-0 flex-1 truncate rounded bg-zinc-950 px-3 py-2 text-sm text-emerald-300">{link}</code>
        <button className="btn-primary py-1.5" onClick={() => navigator.clipboard?.writeText(link).then(() => toast.success('Invite link copied'))}>Copy</button>
        <a className="btn-secondary py-1.5" href={link} target="_blank" rel="noopener noreferrer">Preview</a>
        <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={rotate}>New link</button>
      </div>

      <div className="mt-6 flex items-baseline gap-3">
        <h2 className="text-lg font-semibold">Candidates</h2>
        <span className="text-sm text-zinc-500">
          {a.counts.started} started · {a.counts.inProgress} in progress · {a.counts.finished} finished
        </span>
      </div>
      <div className="mt-3">
        {res.rows.length === 0 ? (
          <EmptyState icon={Send} title="No candidates yet">Send the invite link. Results appear here as people finish.</EmptyState>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-zinc-800">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-zinc-900 text-left text-xs uppercase tracking-wide text-zinc-500">
                <tr>
                  <th className="px-3 py-3">Candidate</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3 text-right">Score</th>
                  {res.problems.map((p, i) => (
                    <th key={p.slug} className="px-3 py-3 text-center" title={`${p.slug} · ${p.points} pts`}>Q{i + 1}</th>
                  ))}
                  <th className="px-3 py-3 text-right">Time used</th>
                  <th className="px-3 py-3 text-right" title="Proctoring warnings"><TriangleAlert size={13} className="ml-auto" /></th>
                  <th className="px-3 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {res.rows.map((r) => {
                  const [label, cls] = r.disqualified ? ['Removed', 'bg-rose-500/15 text-rose-300'] : STATUS[r.status];
                  return (
                    <tr key={r.user.id} className="hover:bg-zinc-900/60">
                      <td className="px-3 py-2">
                        <div className="font-medium">{r.user.username}</div>
                        <div className="text-xs text-zinc-500">{r.user.email}</div>
                      </td>
                      <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-xs ${cls}`}>{label}</span></td>
                      <td className="px-3 py-2 text-right">
                        <div className="font-mono font-semibold">{r.score}</div>
                        <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-zinc-800 ml-auto">
                          <div className="h-full bg-emerald-400" style={{ width: `${r.percent}%` }} />
                        </div>
                      </td>
                      {res.problems.map((p) => {
                        const c = r.problems[p.slug];
                        if (!c) return <td key={p.slug} className="px-3 py-2 text-center text-zinc-700">—</td>;
                        const v = VERDICTS[c.verdict];
                        return (
                          <td key={p.slug} className="px-3 py-2 text-center" title={`${v?.label ?? ''} · ${c.passed}/${c.total} tests · ${c.attempts} attempts`}>
                            <span className={`font-mono text-xs ${c.solved ? 'text-emerald-300' : c.score > 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                              {c.score}/{p.points}
                            </span>
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-mono text-xs text-zinc-400">{formatElapsed(r.timeUsedMs)}</td>
                      <td className={`px-3 py-2 text-right font-mono text-xs ${r.warnings ? 'text-rose-300' : 'text-zinc-600'}`}>{r.warnings}</td>
                      <td className="px-3 py-2 text-right">
                        <Link to={`/hiring/${id}/c/${r.user.id}`} className="text-xs text-emerald-400 hover:underline">Report →</Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
