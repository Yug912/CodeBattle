import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useFocusMode } from '../context/FocusContext';
import { BarChart3, Briefcase, CheckCircle2, Circle, Code2, PenSquare, Plus, Swords, Trophy, User } from 'lucide-react';

/** Subsequence fuzzy match: "lis" matches "Longest Increasing Subsequence". Lower score = better. */
function score(text, query) {
  const t = text.toLowerCase();
  const q = query.toLowerCase().trim();
  if (!q) return 0;
  const direct = t.indexOf(q);
  if (direct >= 0) return direct;
  let ti = 0;
  let gaps = 0;
  for (const ch of q) {
    const at = t.indexOf(ch, ti);
    if (at < 0) return -1;
    gaps += at - ti;
    ti = at + 1;
  }
  return 100 + gaps;
}

/** ⌘/Ctrl + K: jump to any page or problem (interactive UI). Disabled during proctored contests. */
export default function CommandPalette() {
  const { user } = useAuth();
  const { focus } = useFocusMode();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [problems, setProblems] = useState(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!user || focus) return;
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [user, focus]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    if (!problems) api.problems().then(({ problems }) => setProblems(problems)).catch(() => setProblems([]));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (focus) setOpen(false);
  }, [focus]);

  const items = useMemo(() => {
    const pages = [
      ['Lobby', '/', Swords],
      ['Practice problems', '/problems', Code2],
      ['Contests', '/contests', Trophy],
      ['Create a contest', '/contests/new', Plus],
      ['My challenges', '/challenges', PenSquare],
      ['Write a new challenge', '/challenges/new', Plus],
      ['Leaderboard', '/leaderboard', BarChart3],
      ['Hiring: my assessments', '/hiring', Briefcase],
      ['New hiring assessment', '/hiring/new', Plus],
      ['My profile', user ? `/u/${user.username}` : '/', User],
    ].map(([label, to, icon]) => ({ label, to, icon, group: 'Pages' }));
    const probs = (problems ?? []).map((p) => ({
      label: p.title,
      to: `/problems/${p.slug}`,
      icon: p.status === 'solved' ? CheckCircle2 : Circle,
      group: 'Problems',
      hint: `${p.difficulty}${p.tags.length ? ` · ${p.tags.slice(0, 2).join(', ')}` : ''}`,
    }));
    return [...pages, ...probs]
      .map((it) => ({ it, s: Math.min(...[it.label, it.hint ?? ''].map((t) => score(t, query)).filter((x) => x >= 0), Infinity) }))
      .filter(({ s }) => s !== Infinity)
      .sort((a, b) => (query ? a.s - b.s : 0))
      .slice(0, 50)
      .map(({ it }) => it);
  }, [problems, query, user]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  if (!open) return null;

  const go = (it) => {
    setOpen(false);
    navigate(it.to);
  };
  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(items.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' && items[active]) {
      go(items[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/60 p-4 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setOpen(false)}>
      <div className="page-enter w-full max-w-xl overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="Command palette">
        <input
          ref={inputRef}
          autoFocus // focus on the very first render so fast typists don't lose keystrokes
          className="w-full border-b border-zinc-800 bg-transparent px-4 py-3 text-base outline-none"
          placeholder="Jump to a page or problem…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          aria-label="Search"
        />
        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto py-1" role="listbox">
          {items.length === 0 && <li className="px-4 py-6 text-center text-sm text-zinc-500">Nothing matches "{query}"</li>}
          {items.map((it, i) => (
            <li
              key={`${it.group}-${it.to}`}
              data-index={i}
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => go(it)}
              className={`flex cursor-pointer items-center gap-3 px-4 py-2 text-sm ${i === active ? 'bg-emerald-500/15 text-white' : 'text-zinc-300'}`}
            >
              <it.icon size={16} className={`shrink-0 ${it.icon === CheckCircle2 ? 'text-emerald-400' : 'text-zinc-500'}`} />
              <span className="flex-1 truncate">{it.label}</span>
              {it.hint && <span className="text-xs capitalize text-zinc-500">{it.hint}</span>}
              <span className="text-[10px] uppercase tracking-wide text-zinc-600">{it.group}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-4 border-t border-zinc-800 px-4 py-2 text-[11px] text-zinc-500">
          <span><kbd className="kbd">↑↓</kbd> move</span>
          <span><kbd className="kbd">↵</kbd> open</span>
          <span><kbd className="kbd">esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
