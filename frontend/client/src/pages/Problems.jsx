import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import DifficultyBadge from '../components/DifficultyBadge';
import ProgressRing from '../components/ProgressRing';
import DailyProblemCard from '../components/DailyProblemCard';
import EmptyState from '../components/EmptyState';
import { SkeletonRows } from '../components/Skeleton';
import { CheckCircle2, CircleDashed, Dices, Plus, Search, SearchX } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';

const DIFFS = ['easy', 'medium', 'hard'];
const DIFF_ORDER = { easy: 0, medium: 1, hard: 2 };
const BAR = { easy: 'bg-emerald-400', medium: 'bg-amber-400', hard: 'bg-rose-400' };

function StatusIcon({ status }) {
  if (status === 'solved') return <CheckCircle2 size={16} className="text-emerald-400" aria-label="Solved" />;
  if (status === 'attempted') return <CircleDashed size={16} className="text-amber-400" aria-label="Attempted" />;
  return <span className="text-zinc-700" title="Not tried">○</span>;
}

/** Practice: searchable, filterable problem list with your progress (interactive UI) */
export default function Problems() {
  usePageTitle('Practice');
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState(null);
  const [allTagsOpen, setAllTagsOpen] = useState(false);
  const searchRef = useRef(null);

  const q = params.get('q') ?? '';
  const diff = params.get('difficulty') ?? '';
  const status = params.get('status') ?? '';
  const source = params.get('source') ?? '';
  const sort = params.get('sort') ?? 'default';
  const tags = (params.get('tags') ?? '').split(',').filter(Boolean);

  const setParam = (key, value) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  const toggleTag = (t) => setParam('tags', (tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t]).join(','));

  useEffect(() => {
    api.problems().then(({ problems }) => setProblems(problems)).catch((e) => setError(e.message));
  }, []);

  // "/" focuses the search box
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const allTags = useMemo(() => {
    const count = new Map();
    for (const p of problems ?? []) for (const t of p.tags) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]);
  }, [problems]);
  // the 12 most common tags, plus any selected tag, unless the author expands the list
  const TOP_TAGS = 12;
  const shownTags = allTagsOpen ? allTags : allTags.filter(([t], i) => i < TOP_TAGS || tags.includes(t));

  const visible = useMemo(() => {
    if (!problems) return [];
    const needle = q.trim().toLowerCase();
    let list = problems.filter(
      (p) =>
        (!needle || p.title.toLowerCase().includes(needle) || p.tags.some((t) => t.includes(needle))) &&
        (!diff || p.difficulty === diff) &&
        (!source || (source === 'official' ? p.official : !p.official)) &&
        (!status || (status === 'todo' ? !p.status : p.status === status)) &&
        tags.every((t) => p.tags.includes(t)),
    );
    // default: official first, then easy → medium → hard, then title
    if (sort === 'default')
      list = [...list].sort((a, b) => b.official - a.official || DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty] || a.title.localeCompare(b.title));
    if (sort === 'acceptance-desc') list = [...list].sort((a, b) => (b.stats.acceptance ?? -1) - (a.stats.acceptance ?? -1));
    if (sort === 'acceptance-asc') list = [...list].sort((a, b) => (a.stats.acceptance ?? 101) - (b.stats.acceptance ?? 101));
    if (sort === 'difficulty') list = [...list].sort((a, b) => DIFF_ORDER[a.difficulty] - DIFF_ORDER[b.difficulty]);
    if (sort === 'popular') list = [...list].sort((a, b) => b.stats.solvers - a.stats.solvers);
    return list;
  }, [problems, q, diff, source, status, sort, tags]);

  const progress = useMemo(() => {
    const out = { solved: 0, total: problems?.length ?? 0 };
    for (const d of DIFFS) out[d] = { solved: 0, total: 0 };
    for (const p of problems ?? []) {
      out[p.difficulty].total++;
      if (p.status === 'solved') {
        out.solved++;
        out[p.difficulty].solved++;
      }
    }
    return out;
  }, [problems]);

  function pickRandom() {
    const pool = visible.filter((p) => p.status !== 'solved');
    const from = pool.length ? pool : visible;
    if (!from.length) return toast.info('No problems match your filters');
    const p = from[Math.floor(Math.random() * from.length)];
    toast.info(`Random pick: ${p.title}`);
    navigate(`/problems/${p.slug}`);
  }

  const filtersOn = q || diff || status || source || tags.length || sort !== 'default';

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold">Practice</h1>
            <span className="text-sm text-zinc-500">{problems ? `${visible.length} of ${problems.length} problems` : ''}</span>
            <div className="ml-auto flex gap-2">
              <button className="btn-secondary" onClick={pickRandom} disabled={!problems} title="Random unsolved problem from the current filter">
                <Dices size={16} /> Random
              </button>
              <Link to="/challenges/new" className="btn-secondary"><Plus size={16} /> Create challenge</Link>
            </div>
          </div>

          {/* Filters */}
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <div className="relative w-full sm:w-auto sm:min-w-56 sm:flex-1">
                <input
                  ref={searchRef}
                  className="input pl-9"
                  placeholder="Search problems or tags…   ( / )"
                  value={q}
                  onChange={(e) => setParam('q', e.target.value)}
                  aria-label="Search problems"
                />
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              </div>
              <select className="input min-w-0 flex-1 sm:w-auto sm:flex-none" value={status} onChange={(e) => setParam('status', e.target.value)} aria-label="Status">
                <option value="">Any status</option>
                <option value="todo">Not tried</option>
                <option value="attempted">Attempted</option>
                <option value="solved">Solved</option>
              </select>
              <select className="input min-w-0 flex-1 sm:w-auto sm:flex-none" value={source} onChange={(e) => setParam('source', e.target.value)} aria-label="Source">
                <option value="">All sources</option>
                <option value="official">Official</option>
                <option value="community">Community</option>
              </select>
              <select className="input min-w-0 flex-1 sm:w-auto sm:flex-none" value={sort} onChange={(e) => setParam('sort', e.target.value === 'default' ? '' : e.target.value)} aria-label="Sort">
                <option value="default">Sort: default</option>
                <option value="difficulty">Difficulty</option>
                <option value="acceptance-desc">Acceptance ↓ (easiest)</option>
                <option value="acceptance-asc">Acceptance ↑ (hardest)</option>
                <option value="popular">Most solved</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DIFFS.map((d) => (
                <button
                  key={d}
                  onClick={() => setParam('difficulty', diff === d ? '' : d)}
                  aria-pressed={diff === d}
                  className={`chip capitalize ${diff === d ? 'chip-on' : ''}`}
                >
                  {d}
                </button>
              ))}
              <span className="mx-1 h-4 w-px bg-zinc-800" />
              {shownTags.map(([t, n]) => (
                <button key={t} onClick={() => toggleTag(t)} aria-pressed={tags.includes(t)} className={`chip ${tags.includes(t) ? 'chip-on' : ''}`}>
                  #{t} <span className="text-[10px] opacity-50">{n}</span>
                </button>
              ))}
              {allTags.length > TOP_TAGS && (
                <button className="chip border-dashed text-zinc-400 hover:text-white" onClick={() => setAllTagsOpen((o) => !o)} aria-expanded={allTagsOpen}>
                  {allTagsOpen ? 'Show fewer tags' : `+${allTags.length - shownTags.length} more tags`}
                </button>
              )}
              {filtersOn && (
                <button className="ml-1 text-xs text-zinc-400 underline hover:text-white" onClick={() => setParams({}, { replace: true })}>
                  Clear filters
                </button>
              )}
            </div>
          </div>

          {/* List */}
          <div className="mt-5">
            {error && <p className="text-rose-400">{error}</p>}
            {!problems && !error && <SkeletonRows rows={8} className="h-12" />}
            {problems && visible.length === 0 && (
              <EmptyState icon={SearchX} title="No problems match">
                <button className="text-emerald-400" onClick={() => setParams({}, { replace: true })}>Clear the filters</button>
              </EmptyState>
            )}
            {visible.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-zinc-800">
                <div className="hidden grid-cols-[2rem_1fr_6rem_5.5rem] gap-3 bg-zinc-900 px-4 py-2 text-xs uppercase tracking-wide text-zinc-500 sm:grid">
                  <span />
                  <span>Title</span>
                  <span className="text-right">Acceptance</span>
                  <span className="text-right">Difficulty</span>
                </div>
                <ul className="divide-y divide-zinc-800">
                  {visible.map((p, i) => (
                    <li key={p.id} className="row-in" style={{ animationDelay: `${Math.min(i, 20) * 15}ms` }}>
                      <Link
                        to={`/problems/${p.slug}`}
                        className="group grid grid-cols-[2rem_1fr_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-zinc-900 sm:grid-cols-[2rem_1fr_6rem_5.5rem]"
                      >
                        <StatusIcon status={p.status} />
                        <span className="min-w-0">
                          <span className="font-medium group-hover:text-emerald-300">{p.title}</span>
                          <span className="ml-2 hidden gap-1 sm:inline-flex">
                            {p.tags.slice(0, 3).map((t) => (
                              <span key={t} className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-400">{t}</span>
                            ))}
                          </span>
                          {!p.official && <span className="ml-2 text-xs text-sky-300">by {p.author?.username ?? 'community'}</span>}
                        </span>
                        <span className="hidden text-right font-mono text-sm text-zinc-400 sm:block" title={`${p.stats.accepted} accepted of ${p.stats.submissions} submissions · ${p.stats.solvers} solvers`}>
                          {p.stats.acceptance == null ? '—' : `${p.stats.acceptance}%`}
                        </span>
                        <span className="text-right"><DifficultyBadge difficulty={p.difficulty} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Progress sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:h-fit">
          <div className="card flex items-center gap-5">
            <ProgressRing value={progress.solved} total={progress.total} label="problems solved" />
            <div className="flex-1 space-y-2.5">
              {DIFFS.map((d) => {
                const { solved, total } = progress[d];
                return (
                  <button key={d} className="block w-full text-left" onClick={() => setParam('difficulty', diff === d ? '' : d)}>
                    <div className="flex justify-between text-xs">
                      <span className="capitalize text-zinc-300">{d}</span>
                      <span className="font-mono text-zinc-500">{solved}/{total}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-800">
                      <div className={`h-full rounded-full ${BAR[d]} transition-all duration-700`} style={{ width: `${total ? (solved / total) * 100 : 0}%` }} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <DailyProblemCard problems={problems} />
          <div className="card text-sm text-zinc-400">
            <div className="mb-2 font-medium text-zinc-200">Tips</div>
            <ul className="space-y-1.5">
              <li><kbd className="kbd">/</kbd> search problems</li>
              <li><kbd className="kbd">⌘/Ctrl</kbd> + <kbd className="kbd">K</kbd> jump anywhere</li>
              <li><kbd className="kbd">⌘/Ctrl</kbd> + <kbd className="kbd">↵</kbd> run · add <kbd className="kbd">⇧</kbd> to submit</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
