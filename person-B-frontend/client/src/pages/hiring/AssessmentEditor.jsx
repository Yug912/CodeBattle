import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import ProblemPicker from '../../components/ProblemPicker';
import Spinner from '../../components/Spinner';
import { ShieldCheck } from 'lucide-react';

const DURATIONS = [30, 45, 60, 90, 120, 180];

/** Create / edit a recruiter assessment */
export default function AssessmentEditor() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(
    editing ? null : { title: '', description: '', problems: [], durationMinutes: 60, closesAt: '', proctored: true, maxWarnings: 3 },
  );
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    api
      .assessment(id)
      .then(({ assessment: a }) => {
        setLocked(a.counts.started > 0);
        setForm({
          title: a.title,
          description: a.description,
          problems: a.problems.map((p) => ({ slug: p.slug, title: p.title, difficulty: p.difficulty, points: p.points })),
          durationMinutes: a.durationMinutes,
          closesAt: a.closesAt ? toLocalInput(a.closesAt) : '',
          proctored: a.proctored,
          maxWarnings: a.maxWarnings,
        });
      })
      .catch((e) => {
        toast.error(e.message);
        navigate('/hiring');
      });
  }, [editing, id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return <Spinner full label="Loading…" />;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    if (!form.problems.length) return toast.warning('Add at least one problem');
    setSaving(true);
    const closesAt = form.closesAt ? new Date(form.closesAt).toISOString() : null;
    const body = locked
      ? { title: form.title, description: form.description, closesAt }
      : {
          ...form,
          closesAt,
          durationMinutes: Number(form.durationMinutes),
          maxWarnings: Number(form.maxWarnings),
          problems: form.problems.map((p) => ({ slug: p.slug, points: Number(p.points) })),
        };
    try {
      const { assessment } = editing ? await api.updateAssessment(id, body) : await api.createAssessment(body);
      toast.success(editing ? 'Assessment updated' : 'Assessment created. Share the invite link!');
      navigate(`/hiring/${assessment.id}`);
    } catch (err) {
      toast.error(err.details?.[0] ? `${err.details[0].path}: ${err.details[0].message}` : err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <div>
        <Link to={editing ? `/hiring/${id}` : '/hiring'} className="text-sm text-zinc-400 hover:text-white">← Back</Link>
        <h1 className="mt-2 text-2xl font-bold">{editing ? 'Edit assessment' : 'New assessment'}</h1>
        {locked && <p className="mt-1 text-sm text-amber-300">Candidates have started, so the problems, time limit and proctoring are locked to keep it fair.</p>}
      </div>

      <section className="card space-y-4">
        <label className="block">
          <span className="label">Title (candidates see this)</span>
          <input className="input" value={form.title} onChange={set('title')} maxLength={80} required placeholder="Backend Engineer: coding screen" />
        </label>
        <label className="block">
          <span className="label">Instructions for candidates (optional)</span>
          <textarea className="input min-h-[100px]" value={form.description} onChange={set('description')} maxLength={5000} placeholder="Solve as many as you can. Any language. We value correctness first, then clarity." />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="label">Time limit per candidate</span>
            <select className="input" value={form.durationMinutes} onChange={set('durationMinutes')} disabled={locked}>
              {[...new Set([...DURATIONS, Number(form.durationMinutes)])].sort((a, b) => a - b).map((m) => (
                <option key={m} value={m}>{m} minutes</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="label">Deadline (optional, your time)</span>
            <input type="datetime-local" className="input" value={form.closesAt} onChange={set('closesAt')} />
          </label>
        </div>
        <div className="rounded-lg border border-zinc-800 p-4">
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-emerald-500" checked={form.proctored} onChange={(e) => setForm((f) => ({ ...f, proctored: e.target.checked }))} disabled={locked} />
            <span>
              <span className="flex items-center gap-1.5 font-medium"><ShieldCheck size={15} className="text-amber-300" /> Proctored</span>
              <span className="block text-xs text-zinc-400">Full screen required, no copy/paste. Leaving full screen or switching tabs gives a warning, and you see the full event log.</span>
            </span>
          </label>
          {form.proctored && (
            <label className="mt-3 flex items-center gap-2 pl-7 text-sm text-zinc-300">
              End the test after
              <input type="number" min={1} max={10} className="input w-20 py-1" value={form.maxWarnings} onChange={set('maxWarnings')} disabled={locked} aria-label="Warnings before removal" />
              warnings
            </label>
          )}
        </div>
      </section>

      <section className="card">
        <h2 className="mb-3 font-semibold">Problems</h2>
        <ProblemPicker value={form.problems} onChange={(problems) => setForm((f) => ({ ...f, problems }))} disabled={locked} />
      </section>

      <div className="sticky bottom-0 -mx-4 flex gap-3 border-t border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur">
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create & get invite link'}</button>
        <Link to={editing ? `/hiring/${id}` : '/hiring'} className="btn-secondary">Cancel</Link>
      </div>
    </form>
  );
}
