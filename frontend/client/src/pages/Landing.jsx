import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { ArrowRight, Box, LineChart, PenSquare, ShieldCheck, Swords, Trophy } from 'lucide-react';
import Footer from '../components/Footer';
import { usePageTitle } from '../hooks/usePageTitle';

const SNIPPETS = [
  ['cpp', 'int main() {\n  long long a, b; cin >> a >> b;\n  cout << a + b;\n}'],
  ['python', 'a, b = map(int, input().split())\nprint(a + b)'],
  ['javascript', "const [a, b] = require('fs')\n  .readFileSync(0, 'utf8').split(' ').map(Number);\nconsole.log(a + b);"],
];

/** Types code out character by character, then moves to the next snippet */
function TypingCode() {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [lang, code] = SNIPPETS[i];
  useEffect(() => {
    const done = n >= code.length;
    const t = setTimeout(() => {
      if (!done) setN((x) => x + 1);
      else {
        setI((x) => (x + 1) % SNIPPETS.length);
        setN(0);
      }
    }, done ? 1800 : 28 + Math.random() * 40);
    return () => clearTimeout(t);
  }, [n, code.length]);
  return (
    <div className="card float overflow-hidden p-0 shadow-2xl shadow-emerald-500/10">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-4 py-2 text-xs text-zinc-500">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
        <span className="ml-2 font-mono">main.{lang === 'python' ? 'py' : lang === 'cpp' ? 'cpp' : 'js'}</span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-0.5 text-emerald-300"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> live battle · 04:12</span>
      </div>
      <pre className="min-h-[150px] p-4 font-mono text-sm leading-6 text-zinc-200">
        {code.slice(0, n)}
        <span className="caret text-emerald-400">▍</span>
      </pre>
      <div className="flex items-center gap-3 border-t border-zinc-800 px-4 py-2 text-xs">
        <span className="text-zinc-500">you</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full bg-emerald-400 transition-all duration-500" style={{ width: `${Math.round((n / code.length) * 100)}%` }} />
        </div>
        <span className="text-zinc-500">opponent</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full bg-sky-400 transition-all duration-700" style={{ width: `${Math.min(100, Math.round((n / code.length) * 80 + 10))}%` }} />
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  [Swords, '1v1 battles', 'Same problem, live opponent progress, Elo rating on the line.'],
  [Trophy, 'Contests', 'Host timed rounds with partial credit and a live leaderboard.'],
  [ShieldCheck, 'Proctored mode', 'Full screen enforced, warnings, no copy-paste.'],
  [PenSquare, 'Write challenges', 'Statement, tests, ZIP import, reference-solution checker.'],
  [Box, 'Sandboxed judge', 'Python, JavaScript, C++ and Java in locked-down containers.'],
  [LineChart, 'Track progress', 'Solved stats, rating history, submission history.'],
];

export default function Landing() {
  const [count, setCount] = useState(null);
  usePageTitle(null);
  useEffect(() => {
    api.problems().then(({ problems }) => setCount(problems.length)).catch(() => {});
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4">
      <section className="grid items-center gap-10 py-16 lg:grid-cols-2 lg:py-24">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {count ? `${count} problems · 4 languages` : 'Real-time competitive coding'}
          </span>
          <h1 className="mt-6 text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
            Code fast.<br />
            <span className="bg-gradient-to-r from-emerald-300 to-sky-400 bg-clip-text text-transparent">Beat them live.</span>
          </h1>
          <p className="mt-4 max-w-md text-lg text-zinc-400">
            Duel other programmers in real time, run contests with friends, and practise with an instant judge.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="btn-primary px-6 py-3 text-base">Start battling, it's free <ArrowRight size={18} /></Link>
            <Link to="/login" className="btn-secondary px-6 py-3 text-base">Log in</Link>
          </div>
        </div>
        <TypingCode />
      </section>

      <section className="mb-16 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
        {[
          [count ?? '150+', 'practice problems'],
          ['4', 'languages'],
          ['Every Sunday', 'weekly contest'],
          ['Sandboxed', 'Docker judge'],
        ].map(([v, l]) => (
          <div key={l} className="bg-surface-0 px-6 py-6 text-center">
            <div className="text-2xl font-semibold tracking-tight">{v}</div>
            <div className="mt-1 text-xs uppercase tracking-wide text-zinc-400">{l}</div>
          </div>
        ))}
      </section>

      <div className="mb-8 text-center">
        <h2 className="text-3xl font-bold tracking-tight">Everything you need to compete</h2>
        <p className="mt-2 text-zinc-400">Battle, practise, host contests and run hiring tests, all on one platform.</p>
      </div>
      <section className="grid gap-4 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(([Icon, title, text], i) => (
          <div key={title} className="card card-hover page-enter" style={{ animationDelay: `${i * 60}ms` }}>
            <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-2 text-emerald-300"><Icon size={19} strokeWidth={1.8} /></span>
            <h3 className="mt-4 font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-zinc-400">{text}</p>
          </div>
        ))}
      </section>

      <section className="relative mb-20 overflow-hidden rounded-2xl border border-line bg-surface-1 px-8 py-12 text-center">
        <div className="pointer-events-none absolute left-1/2 top-0 h-40 w-[480px] -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />
        <h2 className="relative text-3xl font-bold tracking-tight">Ready for your first battle?</h2>
        <p className="relative mt-2 text-zinc-400">Create an account in seconds. No credit card, no setup.</p>
        <Link to="/register" className="btn-primary relative mt-6 px-6 py-3 text-base">Create free account <ArrowRight size={18} /></Link>
      </section>
      <Footer />
    </div>
  );
}
