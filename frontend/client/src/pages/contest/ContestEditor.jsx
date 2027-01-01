import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { toLocalInput } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import DifficultyBadge from '../../components/DifficultyBadge';
import Spinner from '../../components/Spinner';
import RemixPanel, { POINTS } from '../../components/RemixPanel';
import ContestAssistant from '../../components/ContestAssistant';
import AiLabel from '../../components/AiLabel';
import AiChecks from '../../components/AiChecks';
import DryRunSettings, { DRY_RUN_DEFAULTS, dryRunShortfall } from '../../components/DryRunSettings';
import { Check, ChevronDown, ChevronUp, ShieldCheck, UserPlus, X } from 'lucide-react';
import { usePageTitle } from '../../hooks/usePageTitle';

const DURATIONS = [
  [30, '30 minutes'],
  [60, '1 hour'],
  [90, '1.5 hours'],
  [120, '2 hours'],
  [180, '3 hours'],
  [1440, '1 day'],
  [10080, '1 week'],
];

// HackerRank-style steps
const STEPS = [
  ['details', 'Details'],
  ['challenges', 'Challenges'],
  ['moderators', 'Moderators'],
  ['settings', 'Settings'],
];

/** Day 6: create or edit a contest, in steps: Details → Challenges → Moderators → Settings */
export default function ContestEditor() {
  usePageTitle('Contest editor');
  const { slug } = useParams();
  const editing = !!slug;
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState('upcoming');
  const [pool, setPool] = useState([]); // problems the host may use
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [dryCounts, setDryCounts] = useState({}); // small hidden tests per problem, from the server
  const [session, setSession] = useState(null); // saved remix session (Contest Assistant), if any
  const [ai, setAi] = useState({}); // slug → { checks, hostCheck, source } for the host's AI-made problems
  const [unchecked, setUnchecked] = useState(null); // AI-made problems not checked yet, while asking before save
  const [step, setStep] = useState('details');
  const [isOwner, setIsOwner] = useState(true); // moderators can edit, but only the host changes moderators
  const [modName, setModName] = useState('');
  const added = useRef(new Set()); // remixed problems already put in the list (so removing one by hand sticks)
  // the remix session, from the server (works in any browser): this contest's latest or,
  // on a new contest, the host's latest remix that isn't in a contest yet
  useEffect(() => {
    let off = false;
    api
      .findRemixSession(editing ? slug : undefined)
      .then((r) => !off && setSession(r.session))
      .catch(() => {});
    return () => {
      off = true;
    };
  }, [editing, slug]);

  // while the server works in the background, poll the session
  const working = session?.build?.status === 'running';
  useEffect(() => {
    if (!working) return undefined;
    const t = setInterval(() => {
      api.remixSession(session.id).then((r) => setSession(r.session)).catch(() => {});
    }, 3000);
    return () => clearInterval(t);
  }, [working, session?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // problems the first build made go into the list once (they're the host's unlisted challenges)
  useEffect(() => {
    if (!session || !form) return;
    const fresh = session.pool.filter((it) => it.state === 'in_use' && it.problemSlug && session.built?.[it.problemSlug] && !added.current.has(it.problemSlug));
    if (!fresh.length) return;
    fresh.forEach((it) => added.current.add(it.problemSlug));
    const missing = fresh.filter((it) => !form.problems.some((p) => p.slug === it.problemSlug));
    if (missing.length) addRemixed(missing.map((it) => ({ slug: it.problemSlug, ...session.built[it.problemSlug] })));
  }, [session, form]); // eslint-disable-line react-hooks/exhaustive-deps

  // host-only labels for AI-made problems in the list
  const slugKey = form?.problems.map((p) => p.slug).join(',') ?? '';
  useEffect(() => {
    if (!slugKey) return setAi({});
    api.aiStatus(slugKey.split(',')).then((r) => setAi(r.problems)).catch(() => {});
  }, [slugKey, session]);

  useEffect(() => {
    Promise.all([api.myChallenges(), api.problems()])
      .then(([mine, pub]) => {
        const seen = new Set();
        const all = [
          ...mine.challenges.map((c) => ({ ...c, mine: true })),
          ...pub.problems.map((p) => ({ ...p, mine: false })),
        ].filter((p) => (seen.has(p.slug) ? false : seen.add(p.slug)));
        setPool(all);
      })
      .catch((e) => toast.error(e.message));

    if (!editing) {
      const start = new Date(Date.now() + 15 * 60_000);
      start.setSeconds(0, 0);
      setForm({ title: '', description: '', startsAt: toLocalInput(start), durationMinutes: 120, visibility: 'public', proctored: true, maxWarnings: 3, maxAwaySec: 0, problems: [], dryRun: DRY_RUN_DEFAULTS, dryRunInputs: [], moderators: [] });
      return;
    }
    api
      .contest(slug)
      .then(({ contest: c }) => {
        if (!c.canManage) throw new Error('Only the host and moderators can edit this contest');
        setIsOwner(!!c.isOwner);
        setStatus(c.status);
        setForm({
          title: c.title,
          description: c.description ?? '',
          startsAt: toLocalInput(c.startsAt),
          durationMinutes: Math.round((new Date(c.endsAt) - new Date(c.startsAt)) / 60_000),
          visibility: c.visibility,
          proctored: !!c.proctored,
          maxWarnings: c.maxWarnings ?? 3,
          maxAwaySec: c.maxAwaySec ?? 0,
          awayOn: (c.maxAwaySec ?? 0) > 0,
          problems: (c.problems ?? []).map((p) => ({ slug: p.slug, title: p.title, difficulty: p.difficulty, points: p.points })),
          dryRun: { ...DRY_RUN_DEFAULTS, ...c.dryRun },
          dryRunInputs: (c.dryRunInputs ?? []).map((h) => ({ slug: h.slug, input: h.input ?? '', output: h.output ?? '' })),
          moderators: (c.moderators ?? []).map((m) => m.username).filter(Boolean),
        });
      })
      .catch((e) => {
        toast.error(e.message);
        navigate('/contests');
      });
  }, [editing, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = useMemo(() => new Set(form?.problems.map((p) => p.slug)), [form]);
  const filtered = pool.filter((p) => !chosen.has(p.slug) && p.title.toLowerCase().includes(search.toLowerCase()));

  if (!form) return <Spinner full label="Loading…" />;
  const running = status === 'running';
  const showAssistant = !!session && session.pool.some((it) => ['in_use', 'offered', 'rejected'].includes(it.state));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const total = form.problems.reduce((n, p) => n + Number(p.points || 0), 0);
  const presets = DURATIONS.some(([m]) => m === Number(form.durationMinutes));

  const add = (p) => setForm((f) => ({ ...f, problems: [...f.problems, { slug: p.slug, title: p.title, difficulty: p.difficulty, points: 100 }] }));
  // remixed problems: add them to the contest (and to the pick list, as the host's own challenges)
  const addRemixed = (ps) => {
    setPool((pl) => [...ps.map((p) => ({ ...p, mine: true, visibility: 'unlisted' })), ...pl]);
    setForm((f) => ({ ...f, problems: [...f.problems, ...ps.map((p) => ({ slug: p.slug, title: p.title, difficulty: p.difficulty, points: POINTS[p.difficulty] ?? 100 }))].slice(0, 10) }));
  };
  const remove = (i) => setForm((f) => ({ ...f, problems: f.problems.filter((_, j) => j !== i) }));
  // Contest Assistant: "Use this" swaps the new problem in where the old one was (or adds it)
  const useRemixed = ({ add: p, remove: old }) => {
    added.current.add(p.slug);
    setPool((pl) => [{ ...p, mine: true, visibility: 'unlisted' }, ...pl.filter((x) => x.slug !== p.slug)]);
    setForm((f) => {
      const row = { slug: p.slug, title: p.title, difficulty: p.difficulty, points: POINTS[p.difficulty] ?? 100 };
      const i = old ? f.problems.findIndex((x) => x.slug === old) : -1;
      if (i >= 0) return { ...f, problems: f.problems.map((x, j) => (j === i ? { ...row, points: x.points } : x)) };
      return { ...f, problems: [...f.problems, row].slice(0, 10) };
    });
  };
  const renamed = (p) => setForm((f) => ({ ...f, problems: f.problems.map((x) => (x.slug === p.slug ? { ...x, title: p.title } : x)) }));
  const move = (i, d) =>
    setForm((f) => {
      const ps = [...f.problems];
      const j = i + d;
      if (j < 0 || j >= ps.length) return f;
      [ps[i], ps[j]] = [ps[j], ps[i]];
      return { ...f, problems: ps };
    });
  const setPoints = (i) => (e) => setForm((f) => ({ ...f, problems: f.problems.map((p, j) => (j === i ? { ...p, points: e.target.value } : p)) }));

  async function addModerator() {
    const name = modName.trim().replace(/^@/, '');
    if (!name) return;
    if (form.moderators.some((m) => m.toLowerCase() === name.toLowerCase())) return toast.info(`${name} is already a moderator`);
    if (form.moderators.length >= 10) return toast.warning('At most 10 moderators');
    try {
      const { user } = await api.profile(name);
      setForm((f) => ({ ...f, moderators: [...f.moderators, user.username] }));
      setModName('');
    } catch {
      toast.error(`No user called "${name}"`);
    }
  }

  const stepIndex = STEPS.findIndex(([k]) => k === step);
  const done = { details: !!form.title.trim(), challenges: form.problems.length > 0, moderators: true, settings: true };
  // a required field on a hidden step: jump to it
  const onInvalid = (e) => {
    const tab = e.target.closest('[data-step]')?.dataset.step;
    if (tab && tab !== step) setStep(tab);
  };

  async function save(e, { force = false } = {}) {
    e?.preventDefault();
    if (!form.title.trim()) {
      setStep('details');
      return toast.warning('Give the contest a title');
    }
    if (!form.problems.length) {
      setStep('challenges');
      return toast.warning('Add at least one problem');
    }
    const notChecked = running ? [] : form.problems.filter((p) => ai[p.slug] && !ai[p.slug].hostCheck);
    if (notChecked.length && !force) return setUnchecked(notChecked);
    setUnchecked(null);
    const short = running ? [] : dryRunShortfall(form.dryRun, form.dryRunInputs, form.problems, dryCounts);
    if (short.length) {
      setStep('settings');
      return toast.warning(`Dry Run needs at least ${short[0].need} small inputs per problem. Add your own inputs for: ${short.map((p) => `${p.title ?? p.slug} (has ${p.have})`).join(', ')}.`);
    }
    setSaving(true);
    const startsAt = new Date(form.startsAt).toISOString();
    const problems = form.problems.map((p) => ({ slug: p.slug, points: Number(p.points) }));
    const dryRun = { ...form.dryRun, codeShare: Number(form.dryRun.codeShare), timerSec: Number(form.dryRun.timerSec) };
    const { moderators, ...rest } = form;
    const mods = isOwner ? { moderators } : {}; // moderators can't change the moderator list
    const dryRunInputs = form.dryRunInputs
      .filter((h) => h.input.trim() && form.problems.some((p) => p.slug === h.slug))
      .map((h) => ({ slug: h.slug, input: h.input, ...(h.output?.trim() && { output: h.output }) }));
    try {
      let contest;
      if (!editing) {
        ({ contest } = await api.createContest({ ...rest, ...mods, dryRun, dryRunInputs, startsAt, problems, durationMinutes: Number(form.durationMinutes), maxWarnings: Number(form.maxWarnings), maxAwaySec: form.proctored && form.awayOn ? Number(form.maxAwaySec) : 0 }));
      } else if (running) {
        ({ contest } = await api.updateContest(slug, { title: form.title, description: form.description, durationMinutes: Number(form.durationMinutes), ...mods }));
      } else {
        ({ contest } = await api.updateContest(slug, { ...rest, ...mods, dryRun, dryRunInputs, startsAt, problems, durationMinutes: Number(form.durationMinutes), maxWarnings: Number(form.maxWarnings), maxAwaySec: form.proctored && form.awayOn ? Number(form.maxAwaySec) : 0 }));
      }
      if (session && !session.contestSlug) {
        // link the remix to its contest, so the assistant locks once the contest starts
        await api.linkRemixSession(session.id, contest.slug).catch(() => {});
      }
      toast.success(editing ? 'Contest updated' : 'Contest created');
      navigate(`/contests/${contest.slug}`);
    } catch (err) {
      toast.error(err.details?.[0] ? `${err.details[0].path}: ${err.details[0].message}` : err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} onInvalidCapture={onInvalid} className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div>
        <Link to={editing ? `/contests/${slug}` : '/contests'} className="text-sm text-zinc-400 hover:text-white">← Back</Link>
        <h1 className="mt-2 text-2xl font-bold">{editing ? 'Edit contest' : 'Create a contest'}</h1>
        {running && <p className="mt-1 text-sm text-amber-300">The contest is live. You can change the wording and extend the end time; problems and the start time are locked.</p>}
      </div>

      <nav aria-label="Contest steps" className="card p-3">
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${((stepIndex + 1) / STEPS.length) * 100}%` }} data-testid="step-progress" />
        </div>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEPS.map(([key, label], i) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => setStep(key)}
                aria-current={step === key ? 'step' : undefined}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm ${step === key ? 'bg-emerald-500/15 text-emerald-300' : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'}`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done[key] && step !== key ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10'}`}>
                  {done[key] && step !== key && (key !== 'moderators' || form.moderators.length) ? <Check size={13} /> : i + 1}
                </span>
                {label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <section className={`card space-y-4 ${step === 'details' ? '' : 'hidden'}`} data-step="details">
        <h2 className="font-semibold">Details</h2>
        <label className="block">
          <span className="label">Title</span>
          <input className="input" value={form.title} onChange={set('title')} maxLength={80} required placeholder="Friday Night Code #1" />
        </label>
        <label className="block">
          <span className="label">Description & rules (optional)</span>
          <textarea className="input min-h-[90px]" value={form.description} onChange={set('description')} maxLength={5000} placeholder="Any language. Partial credit per test. Ties broken by time." />
        </label>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="label">Starts at (your time)</span>
            <input type="datetime-local" className="input" value={form.startsAt} onChange={set('startsAt')} disabled={running} required />
          </label>
          <label className="block">
            <span className="label">Duration</span>
            <select className="input" value={presets ? form.durationMinutes : 'custom'} onChange={(e) => e.target.value !== 'custom' && setForm((f) => ({ ...f, durationMinutes: Number(e.target.value) }))}>
              {DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
              <option value="custom">Custom…</option>
            </select>
            {!presets && (
              <input type="number" min={10} className="input mt-2" value={form.durationMinutes} onChange={set('durationMinutes')} aria-label="Duration in minutes" />
            )}
          </label>
          <label className="block">
            <span className="label">Who can join</span>
            <select className="input" value={form.visibility} onChange={set('visibility')} disabled={running}>
              <option value="public">Public: anyone</option>
              <option value="private">Private: join code</option>
            </select>
          </label>
        </div>
        <button type="button" className="text-xs text-emerald-400" disabled={running} onClick={() => setForm((f) => ({ ...f, startsAt: toLocalInput(new Date()) }))}>
          Start right now
        </button>
      </section>

      <section className={`card space-y-4 ${step === 'settings' ? '' : 'hidden'}`} data-step="settings">
        <h2 className="font-semibold">Settings</h2>
        <div className="rounded-lg border border-zinc-800 p-4">
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-emerald-500"
              checked={form.proctored}
              onChange={(e) => setForm((f) => ({ ...f, proctored: e.target.checked }))}
              disabled={running}
            />
            <span>
              <span className="flex items-center gap-1.5 font-medium"><ShieldCheck size={15} className="text-amber-300" /> Proctored mode</span>
              <span className="block text-xs text-zinc-400">
                Participants must stay in full screen. Leaving it, switching tabs or switching windows gives a warning. (Copy, paste and right-click are disabled in every contest, proctored or not.)
              </span>
            </span>
          </label>
          {form.proctored && (
            <label className="mt-3 flex items-center gap-2 pl-7 text-sm text-zinc-300">
              Remove a participant after
              <input type="number" min={1} max={10} className="input w-20 py-1" value={form.maxWarnings} onChange={set('maxWarnings')} disabled={running} aria-label="Warnings before removal" />
              warnings
            </label>
          )}
          {form.proctored && (
            <div className="mt-2 flex flex-wrap items-center gap-2 pl-7 text-sm text-zinc-300">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-emerald-500"
                  checked={!!form.awayOn}
                  onChange={(e) => setForm((f) => ({ ...f, awayOn: e.target.checked, maxAwaySec: e.target.checked && !Number(f.maxAwaySec) ? 30 : f.maxAwaySec }))}
                  disabled={running}
                  aria-label="Remove participants who are away from the tab"
                />
                Also remove anyone away from the contest tab for more than
              </label>
              <input type="number" min={5} max={600} className="input w-20 py-1" value={form.awayOn ? form.maxAwaySec : ''} onChange={set('maxAwaySec')} disabled={running || !form.awayOn} aria-label="Seconds away before removal" />
              seconds at a time
            </div>
          )}
        </div>
        <DryRunSettings
          dryRun={form.dryRun}
          inputs={form.dryRunInputs}
          problems={form.problems}
          counts={dryCounts}
          onCounts={setDryCounts}
          onChange={(dryRun) => setForm((f) => ({ ...f, dryRun }))}
          onInputs={(dryRunInputs) => setForm((f) => ({ ...f, dryRunInputs }))}
          disabled={running}
        />
      </section>

      <section className={`card ${showAssistant ? 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]' : ''} ${step === 'challenges' ? '' : 'hidden'}`} data-step="challenges">
      <div className="min-w-0 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Challenges ({form.problems.length}/10)</h2>
          <span className="text-sm text-zinc-400">Total {total} pts</span>
        </div>
        {form.problems.length === 0 && <p className="text-sm text-zinc-500">Pick problems from the list below. Order = P1, P2…</p>}
        <ol className="space-y-2">
          {form.problems.map((p, i) => (
            <li key={p.slug} className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800 px-3 py-2">
              <span className="w-8 font-mono text-zinc-500">P{i + 1}</span>
              <a href={`/problems/${p.slug}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:text-emerald-300 hover:underline" title="Open this problem in a new tab">
                {p.title}
              </a>
              {ai[p.slug] && (
                <Link to={`/challenges/${p.slug}/edit`} target="_blank" title="Open to check it">
                  <AiLabel checked={!!ai[p.slug].hostCheck} />
                </Link>
              )}
              {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
              <label className="flex items-center gap-1 text-xs text-zinc-400">
                <input type="number" min={1} max={1000} className="input w-20 py-1" value={p.points} onChange={setPoints(i)} disabled={running} aria-label={`Points for P${i + 1}`} />
                pts
              </label>
              {!running && (
                <span className="flex gap-1 text-zinc-400">
                  <button type="button" className="rounded p-1 hover:bg-white/5 hover:text-white" onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp size={15} /></button>
                  <button type="button" className="rounded p-1 hover:bg-white/5 hover:text-white" onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown size={15} /></button>
                  <button type="button" onClick={() => remove(i)} className="ml-1 rounded p-1 text-rose-400 hover:bg-rose-500/10" aria-label="Remove"><X size={15} /></button>
                </span>
              )}
              {ai[p.slug] && (
                <details className="w-full pl-11 text-xs text-zinc-500">
                  <summary className="cursor-pointer">Checks that passed{ai[p.slug].source ? ` · made from “${ai[p.slug].source.title}”` : ''}</summary>
                  <AiChecks checks={ai[p.slug].checks} className="mt-1" />
                </details>
              )}
            </li>
          ))}
        </ol>

        {(!running || session) && <RemixPanel room={10 - form.problems.length} session={session} onSession={setSession} contestSlug={editing ? slug : undefined} />}

        {!running && form.problems.length < 10 && (
          <div className="border-t border-zinc-800 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <input className="input max-w-xs" placeholder="Search problems…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Link to="/challenges/new" className="text-sm text-emerald-400">or write a new challenge →</Link>
            </div>
            <ul className="mt-3 max-h-72 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800">
              {filtered.map((p) => (
                <li key={p.slug} className="flex items-center gap-3 px-3 py-2 text-sm">
                  {/* opens in a new tab, so the contest form here is kept */}
                  <a href={`/problems/${p.slug}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate hover:text-emerald-300 hover:underline" title="Open this problem in a new tab">
                    {p.title}
                  </a>
                  <span className="text-xs text-zinc-500">{p.mine ? `your challenge${p.visibility === 'unlisted' ? ' · unlisted' : ''}` : p.official ? 'official' : `by ${p.author?.username}`}</span>
                  <DifficultyBadge difficulty={p.difficulty} />
                  <button type="button" className="btn-secondary py-1 text-xs" onClick={() => add(p)}>Add</button>
                </li>
              ))}
              {filtered.length === 0 && <li className="px-3 py-3 text-sm text-zinc-500">No matching problems.</li>}
            </ul>
          </div>
        )}
      </div>
        {showAssistant && (
          <ContestAssistant session={session} onSession={setSession} problems={form.problems} onUse={useRemixed} onUpdated={renamed} locked={running} />
        )}
      </section>

      <section className={`card space-y-4 ${step === 'moderators' ? '' : 'hidden'}`} data-step="moderators">
        <div>
          <h2 className="font-semibold">Moderators</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Moderators can edit this contest and its challenges, see warnings and removals on the leaderboard, let removed participants back in and download the results. They can&apos;t take part. Only you can delete the contest or change moderators.
          </p>
        </div>
        {isOwner ? (
          <div className="flex flex-wrap gap-2">
            <input
              className="input max-w-xs"
              placeholder="Username"
              value={modName}
              onChange={(e) => setModName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addModerator();
                }
              }}
              aria-label="Moderator username"
            />
            <button type="button" className="btn-secondary" onClick={addModerator}><UserPlus size={14} className="mr-1 inline -mt-px" />Add moderator</button>
          </div>
        ) : (
          <p className="text-xs text-amber-300">You&apos;re a moderator. Only the host can change this list.</p>
        )}
        {form.moderators.length === 0 ? (
          <p className="text-sm text-zinc-500">No moderators yet. This step is optional.</p>
        ) : (
          <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800" data-testid="moderator-list">
            {form.moderators.map((m) => (
              <li key={m} className="flex items-center gap-3 px-3 py-2 text-sm">
                <Link to={`/u/${m}`} target="_blank" className="min-w-0 flex-1 truncate hover:underline">{m}</Link>
                {isOwner && (
                  <button type="button" className="rounded p-1 text-rose-400 hover:bg-rose-500/10" onClick={() => setForm((f) => ({ ...f, moderators: f.moderators.filter((x) => x !== m) }))} aria-label={`Remove ${m}`}>
                    <X size={15} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {unchecked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="unchecked-title">
          <div className="card w-full max-w-md space-y-3" data-testid="unchecked-dialog">
            <h2 id="unchecked-title" className="font-semibold">Some AI-made problems aren’t checked yet</h2>
            <p className="text-sm text-zinc-400">You haven’t marked these as checked. AI can make mistakes, so please read each one before the contest starts.</p>
            <ul className="space-y-1 text-sm">
              {unchecked.map((p) => (
                <li key={p.slug}>
                  <Link to={`/challenges/${p.slug}/edit`} target="_blank" className="text-sky-300 underline">{p.title} ↗</Link>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  window.open(`/challenges/${unchecked[0].slug}/edit`, '_blank', 'noopener');
                  setUnchecked(null);
                }}
              >
                Review now
              </button>
              <button type="button" className="btn-secondary" onClick={() => save(null, { force: true })} disabled={saving}>Publish anyway</button>
            </div>
          </div>
        </div>
      )}

      <div className="sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur">
        <button type="button" className="btn-secondary" disabled={stepIndex === 0} onClick={() => setStep(STEPS[stepIndex - 1][0])}>← Back</button>
        {stepIndex < STEPS.length - 1 && (
          <button type="button" className="btn-secondary" onClick={() => setStep(STEPS[stepIndex + 1][0])}>Next: {STEPS[stepIndex + 1][1]} →</button>
        )}
        <span className="flex-1" />
        <Link to={editing ? `/contests/${slug}` : '/contests'} className="btn-secondary">Cancel</Link>
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create contest'}</button>
      </div>
    </form>
  );
}
