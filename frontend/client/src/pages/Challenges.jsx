import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import DifficultyBadge from '../components/DifficultyBadge';
import EmptyState from '../components/EmptyState';
import { SkeletonRows } from '../components/Skeleton';
import { PenSquare, Plus } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';

/** Day 6: the challenges I've written */
export default function Challenges() {
  usePageTitle('My challenges');
  const toast = useToast();
  const [list, setList] = useState(null);

  const load = () => api.myChallenges().then(({ challenges }) => setList(challenges)).catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function remove(c) {
    if (!confirm(`Delete "${c.title}"? This can't be undone.`)) return;
    try {
      await api.deleteChallenge(c.slug);
      toast.success('Challenge deleted');
      load();
    } catch (e) {
      toast.error(e.message);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold">My challenges</h1>
          <p className="mt-1 text-sm text-zinc-400">Write your own problems. Publish them to Practice, or keep them unlisted for your contests.</p>
        </div>
        <Link to="/challenges/new" className="btn-primary ml-auto"><Plus size={16} /> Create challenge</Link>
      </div>

      <div className="mt-6">
        {!list && <SkeletonRows rows={4} className="h-16" />}
        {list?.length === 0 && (
          <EmptyState icon={PenSquare} title="You haven't written a challenge yet" action={<Link to="/challenges/new" className="btn-primary"><Plus size={16} /> Write a challenge</Link>}>
            Write a statement, add tests (or generate them) and share it. It takes about five minutes.
          </EmptyState>
        )}
        {list?.length > 0 && (
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800">
            {list.map((c) => (
              <li key={c.slug} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{c.title}</span>
                    <DifficultyBadge difficulty={c.difficulty} />
                    <span className={`rounded-full px-2 py-0.5 text-xs ${c.visibility === 'public' ? 'bg-sky-500/10 text-sky-300' : 'bg-zinc-800 text-zinc-400'}`}>
                      {c.visibility === 'public' ? 'Public' : 'Unlisted'}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-zinc-500">
                    {c.tests} tests · used in {c.contests} contest{c.contests === 1 ? '' : 's'} · updated {new Date(c.updatedAt).toLocaleDateString()}
                  </div>
                </div>
                <div className="ml-auto flex gap-2 text-sm">
                  <Link to={`/problems/${c.slug}`} className="btn-secondary py-1.5">Try it</Link>
                  <Link to={`/challenges/${c.slug}/edit`} className="btn-secondary py-1.5">Edit</Link>
                  <button onClick={() => remove(c)} className="btn py-1.5 text-rose-400 hover:bg-rose-500/10">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
