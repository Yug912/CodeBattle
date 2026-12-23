import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import DifficultyBadge from './DifficultyBadge';
import { ChevronDown, ChevronUp, X } from 'lucide-react';

/**
 * Pick problems with points (used by recruiter assessments).
 * value: [{ slug, title, difficulty, points }]. Choose from your own challenges (incl. unlisted) + public problems.
 */
export default function ProblemPicker({ value, onChange, max = 5, disabled }) {
  const [pool, setPool] = useState([]);
  const [search, setSearch] = useState('');
  const [diff, setDiff] = useState('');

  useEffect(() => {
    Promise.all([api.myChallenges(), api.problems()])
      .then(([mine, pub]) => {
        const seen = new Set();
        setPool(
          [...mine.challenges.map((c) => ({ ...c, mine: true })), ...pub.problems.map((p) => ({ ...p, mine: false }))].filter((p) =>
            seen.has(p.slug) ? false : seen.add(p.slug),
          ),
        );
      })
      .catch(() => {});
  }, []);

  const chosen = useMemo(() => new Set(value.map((p) => p.slug)), [value]);
  const filtered = pool.filter(
    (p) => !chosen.has(p.slug) && (!diff || p.difficulty === diff) && (p.title.toLowerCase().includes(search.toLowerCase()) || p.tags?.some((t) => t.includes(search.toLowerCase()))),
  );
  const total = value.reduce((n, p) => n + Number(p.points || 0), 0);

  const add = (p) => onChange([...value, { slug: p.slug, title: p.title, difficulty: p.difficulty, points: 100 }]);
  const remove = (i) => onChange(value.filter((_, j) => j !== i));
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  const setPoints = (i, v) => onChange(value.map((p, j) => (j === i ? { ...p, points: v } : p)));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-zinc-400">{value.length}/{max} problems</span>
        <span className="text-zinc-400">Total {total} pts</span>
      </div>
      {value.length === 0 && <p className="text-sm text-zinc-500">Pick problems below. Two is typical for a 45-60 minute screen.</p>}
      <ol className="space-y-2">
        {value.map((p, i) => (
          <li key={p.slug} className="flex flex-wrap items-center gap-3 rounded-lg border border-zinc-800 px-3 py-2">
            <span className="w-8 font-mono text-zinc-500">Q{i + 1}</span>
            <span className="min-w-0 flex-1 truncate">{p.title}</span>
            {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
            <label className="flex items-center gap-1 text-xs text-zinc-400">
              <input type="number" min={1} max={1000} className="input w-20 py-1" value={p.points} onChange={(e) => setPoints(i, e.target.value)} disabled={disabled} aria-label={`Points for Q${i + 1}`} />
              pts
            </label>
            {!disabled && (
              <span className="flex gap-1 text-zinc-400">
                <button type="button" className="rounded p-1 hover:bg-white/5 hover:text-white" onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp size={15} /></button>
                <button type="button" className="rounded p-1 hover:bg-white/5 hover:text-white" onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown size={15} /></button>
                <button type="button" onClick={() => remove(i)} className="ml-1 rounded p-1 text-rose-400 hover:bg-rose-500/10" aria-label="Remove"><X size={15} /></button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {!disabled && value.length < max && (
        <div className="border-t border-zinc-800 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <input className="input max-w-xs" placeholder="Search problems or tags…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search problems to add" />
            <select className="input w-auto" value={diff} onChange={(e) => setDiff(e.target.value)} aria-label="Difficulty">
              <option value="">Any difficulty</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <Link to="/challenges/new" className="text-sm text-emerald-400">or write / import one →</Link>
          </div>
          <ul className="mt-3 max-h-72 divide-y divide-zinc-800 overflow-y-auto rounded-lg border border-zinc-800">
            {filtered.map((p) => (
              <li key={p.slug} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                <span className="text-xs text-zinc-500">
                  {p.mine ? `your challenge${p.visibility === 'unlisted' ? ' · unlisted' : ''}` : p.official ? 'official' : `by ${p.author?.username}`}
                </span>
                <DifficultyBadge difficulty={p.difficulty} />
                <button type="button" className="btn-secondary py-1 text-xs" onClick={() => add(p)}>Add</button>
              </li>
            ))}
            {filtered.length === 0 && <li className="px-3 py-3 text-sm text-zinc-500">No matching problems.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
