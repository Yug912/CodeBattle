import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { SkeletonLine, SkeletonRows } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import RatingChart from '../components/RatingChart';
import { CalendarDays, CheckCircle2, FileCode2, Gauge, History, KeyRound, LineChart, Lock, Mail, Pencil, Plus, Swords, Target, Trophy, Users } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import Avatar, { TierBadge } from '../components/Avatar';
import BotBadge from '../components/BotBadge';
import { plural } from '../lib/format';
import { usePageTitle } from '../hooks/usePageTitle';

const RESULT_CLS = { win: 'bg-emerald-500/10 text-emerald-300', loss: 'bg-rose-500/10 text-rose-300', draw: 'bg-zinc-500/10 text-zinc-300' };

const STATUS = {
  running: ['Live', 'bg-emerald-500/15 text-emerald-300'],
  upcoming: ['Upcoming', 'bg-sky-500/15 text-sky-300'],
  ended: ['Ended', 'bg-white/[0.07] text-zinc-400'],
};
const fmtDate = (d) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Contests this user hosted, or contributed problems to: totals plus a filterable list */
function HostedContests({ hosting, isSelf }) {
  const [filter, setFilter] = useState('all');
  if (!hosting) return null;
  const list = hosting.contests.filter((c) => filter === 'all' || (filter === 'host' ? c.role === 'host' : c.role === 'contributor'));
  const none = hosting.hosted === 0 && hosting.contributed === 0;
  return (
    <section className="card mt-4" aria-labelledby="hosted-h">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="hosted-h" className="flex items-center gap-2 font-semibold"><Trophy size={17} className="text-brand-400" /> Contests hosted</h2>
        {isSelf && (
          <Link to="/contests/new" className="btn-secondary ml-auto h-8 px-3 py-0 text-xs"><Plus size={14} /> Host a contest</Link>
        )}
      </div>

      {none ? (
        <p className="mt-4 rounded-lg bg-white/[0.04] px-4 py-6 text-center text-sm text-zinc-400">
          {isSelf ? 'Contests you host, and contests that use problems you wrote, will be counted here.' : 'No contests hosted yet.'}
        </p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Hosted', hosting.hosted, `${hosting.completed} completed`],
              ['Contributed', hosting.contributed, 'used your problems'],
              ['Participants', hosting.participants, 'across your contests'],
              ['Problems set', hosting.problemsSet, `${plural(hosting.problemsAuthored, 'problem')} written`],
            ].map(([label, value, sub]) => (
              <div key={label} className="rounded-lg bg-white/[0.04] px-3 py-2.5">
                <div className="text-xs text-zinc-400">{label}</div>
                <div className="mt-0.5 text-xl font-semibold tabular">{value}</div>
                <div className="text-[11px] text-zinc-500">{sub}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 flex gap-1" role="tablist" aria-label="Filter contests">
            {[
              ['all', `All (${hosting.contests.length})`],
              ['host', 'Hosted'],
              ['contributor', 'Contributed'],
            ].map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={filter === id}
                onClick={() => setFilter(id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${filter === id ? 'bg-white/[0.1] text-white' : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {list.length === 0 ? (
            <p className="mt-3 px-1 text-sm text-zinc-500">Nothing here{isSelf ? '' : ' that is public'}.</p>
          ) : (
            <ul className="mt-2">
              {list.map((c) => {
                const [statusLabel, statusCls] = STATUS[c.status];
                return (
                  <li key={c.slug} className="rounded-lg odd:bg-white/[0.035]">
                    <Link to={`/contests/${c.slug}`} className="group flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-sm hover:bg-white/[0.06]">
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 font-medium text-zinc-100 group-hover:text-brand-300">
                          {c.visibility === 'private' && <Lock size={12} className="text-zinc-500" aria-label="Private" />}
                          <span className="truncate">{c.title}</span>
                        </span>
                        <span className="text-xs text-zinc-500">
                          {c.role === 'host'
                            ? `Host · ${plural(c.problems, 'problem')}`
                            : `Contributor · ${plural(c.problemsUsed, 'of your problems', 'of your problems')}${c.host ? ` · hosted by ${c.host}` : ''}`}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 text-xs text-zinc-400 tabular" title="Participants"><Users size={13} /> {c.participants}</span>
                      <span className="w-24 text-right text-xs text-zinc-500">{fmtDate(c.startsAt)}</span>
                      <span className={`w-20 rounded-full px-2 py-0.5 text-center text-[11px] font-medium ${statusCls}`}>{statusLabel}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Stat({ icon: Icon, label, value, sub }) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-400"><Icon size={14} /> {label}</div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-zinc-400">{sub}</div>}
    </div>
  );
}

/** Only on your own profile: your email, how you sign in, and changing your username */
function MyAccount({ me }) {
  const { updateUsername } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.username);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    const next = name.trim();
    if (next === me.username) return setEditing(false);
    setBusy(true);
    setError(null);
    try {
      const user = await updateUsername(next);
      toast.success(`Your username is now ${user.username}`);
      setEditing(false);
      navigate(`/u/${user.username}`, { replace: true });
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  const signIn = [me.google && 'Google', me.hasPassword && 'email and password'].filter(Boolean);
  return (
    <div className="space-y-2 border-t border-line pt-4 text-sm" data-testid="my-account">
      {editing ? (
        <form onSubmit={save} className="space-y-2">
          <label className="label" htmlFor="new-username">Username</label>
          <input
            id="new-username"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={20}
            pattern="[A-Za-z0-9_]{3,20}"
            title="3-20 letters, numbers or _"
            required
            autoFocus
          />
          <p className={`text-xs ${error ? 'text-rose-400' : 'text-zinc-500'}`}>{error ?? '3-20 letters, numbers or _. Old links to your profile stop working.'}</p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary py-1.5" onClick={() => { setEditing(false); setName(me.username); setError(null); }}>Cancel</button>
            <button className="btn-primary py-1.5" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
      ) : (
        <button type="button" className="inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300" onClick={() => setEditing(true)}>
          <Pencil size={13} /> Edit username
        </button>
      )}
      <p className="flex items-center gap-1.5 break-all text-zinc-300" title="Only you can see this">
        <Mail size={14} className="shrink-0 text-zinc-400" /> {me.email}
      </p>
      {signIn.length > 0 && <p className="text-xs text-zinc-500">Signs in with {signIn.join(' or ')}</p>}
      <p className="text-xs text-zinc-500">Only you can see your email.</p>
      <PasswordForm hasPassword={!!me.hasPassword} />
    </div>
  );
}

/** Set a first password (Google accounts) or change it (needs the current one) */
function PasswordForm({ hasPassword }) {
  const { setPassword } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  function close() {
    setOpen(false);
    setCurrent('');
    setNext('');
    setAgain('');
    setError(null);
  }

  async function save(e) {
    e.preventDefault();
    if (next !== again) return setError("The new passwords don't match");
    setBusy(true);
    setError(null);
    try {
      await setPassword(next, hasPassword ? current : undefined);
      toast.success(hasPassword ? 'Password changed' : 'Password set. You can now also log in with your email and password.');
      close();
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300" onClick={() => setOpen(true)}>
        <KeyRound size={13} /> {hasPassword ? 'Change password' : 'Set a password'}
      </button>
    );
  }
  return (
    <form onSubmit={save} className="space-y-2" data-testid="password-form">
      {!hasPassword && <p className="text-xs text-zinc-500">Lets you also log in with your email and password, e.g. where Google sign-in isn't available.</p>}
      {hasPassword && (
        <>
          <label className="label" htmlFor="current-password">Current password</label>
          <input id="current-password" type="password" className="input" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
        </>
      )}
      <label className="label" htmlFor="new-password">New password</label>
      <input id="new-password" type="password" className="input" value={next} onChange={(e) => setNext(e.target.value)} minLength={6} maxLength={128} autoComplete="new-password" placeholder="At least 6 characters" required />
      <label className="label" htmlFor="new-password-again">New password again</label>
      <input id="new-password-again" type="password" className="input" value={again} onChange={(e) => setAgain(e.target.value)} minLength={6} maxLength={128} autoComplete="new-password" required />
      {error && <p className="text-xs text-rose-400">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-secondary py-1.5" onClick={close}>Cancel</button>
        <button className="btn-primary py-1.5" disabled={busy}>{busy ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}</button>
      </div>
    </form>
  );
}

export default function Profile() {
  const { username } = useParams();
  const { user: me } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  usePageTitle(username);
  useEffect(() => {
    setData(null);
    setError(null);
    api.profile(username).then(setData).catch((e) => setError(e.message));
  }, [username]);

  if (error) return <div className="mx-auto max-w-4xl px-4 py-8 text-rose-400">{error}</div>;

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <SkeletonLine className="h-9 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => <SkeletonLine key={i} className="h-24" />)}
        </div>
        <SkeletonLine className="h-36" />
        <SkeletonRows rows={4} />
      </div>
    );
  }

  const { user, stats, recentMatches, ratingHistory, hosting } = data;
  const isSelf = me?.username?.toLowerCase() === user.username.toLowerCase();
  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-8 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* Left: profile card (LeetCode-style) */}
      <aside className="card h-fit space-y-5 lg:sticky lg:top-16">
        <div className="flex items-center gap-4">
          <Avatar name={user.username} size="xl" />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight">{user.username}</h1>
            <div className="mt-1"><TierBadge rating={user.rating} /></div>
          </div>
        </div>
        <div className="text-sm">
          <span className="text-zinc-400">Rank </span><span className="font-semibold tabular">{stats.rank.toLocaleString()}</span>
        </div>
        {isSelf && <MyAccount me={me} />}
        <p className="flex items-center gap-1.5 text-sm text-zinc-400">
          <CalendarDays size={14} /> Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
        </p>
        {hosting && (hosting.hosted > 0 || hosting.contributed > 0 || hosting.problemsAuthored > 0) && (
          <div className="border-t border-line pt-4">
            <div className="mb-2.5 text-sm font-semibold">Community</div>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2 text-zinc-300"><Trophy size={15} className="text-brand-400" /> Hosted <b className="ml-auto tabular">{hosting.hosted}</b></li>
              <li className="flex items-center gap-2 text-zinc-300"><Users size={15} className="text-sky-400" /> Participants reached <b className="ml-auto tabular">{hosting.participants}</b></li>
              <li className="flex items-center gap-2 text-zinc-300"><FileCode2 size={15} className="text-emerald-400" /> Problems written <b className="ml-auto tabular">{hosting.problemsAuthored}</b></li>
            </ul>
          </div>
        )}
      </aside>

      <main className="min-w-0">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={Gauge} label="Rating" value={user.rating} sub={`Rank #${stats.rank}`} />
        <Stat icon={Swords} label="Record" value={`${user.wins}-${user.losses}-${user.draws}`} sub="W-L-D" />
        <Stat icon={Target} label="Win rate" value={stats.matches ? `${stats.winRate}%` : '—'} sub={plural(stats.matches, 'battle')} />
        <Stat icon={CheckCircle2} label="Solved" value={stats.solved} sub="unique problems" />
      </div>

      <div className="card mt-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><LineChart size={17} className="text-zinc-400" /> Rating history</h2>
        <RatingChart points={ratingHistory} />
      </div>

      <HostedContests hosting={hosting} isSelf={isSelf} />

      <div className="mt-6">
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><History size={17} className="text-zinc-400" /> Recent battles</h2>
        {recentMatches.length === 0 ? (
          <EmptyState icon={Swords} title="No battles yet">Head to the lobby and press Quick match.</EmptyState>
        ) : (
          <ul className="card space-y-0.5 p-2 text-sm">
            {recentMatches.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-3 py-2.5 odd:bg-white/[0.035]">
                <span className={`w-12 rounded-md py-0.5 text-center text-xs font-semibold capitalize ${RESULT_CLS[m.result]}`}>{m.result}</span>
                <span>
                  vs{' '}
                  {m.opponent?.bot ? (
                    <span className="inline-flex items-center gap-1.5 font-medium"><Avatar name={m.opponent.username} size="xs" />{m.opponent.username} <BotBadge /></span>
                  ) : m.opponent ? (
                    <Link className="inline-flex items-center gap-1.5 font-medium hover:text-brand-300" to={`/u/${m.opponent.username}`}><Avatar name={m.opponent.username} size="xs" />{m.opponent.username}</Link>
                  ) : '—'}
                </span>
                <Link to={`/problems/${m.problemSlug}`} className="text-zinc-400 hover:text-zinc-200">{m.problemSlug}</Link>
                <span className="text-xs text-zinc-500">{m.unranked ? `${m.reason} · unranked` : m.reason}</span>
                <span className="ml-auto flex items-center gap-3">
                  {m.ratingDelta != null && (
                    <span className={`font-mono tabular ${m.ratingDelta > 0 ? 'text-emerald-400' : m.ratingDelta < 0 ? 'text-rose-400' : 'text-zinc-400'}`}>
                      {m.ratingDelta > 0 ? '+' : ''}{m.ratingDelta}
                    </span>
                  )}
                  <span className="text-xs text-zinc-500">{new Date(m.endedAt).toLocaleDateString()}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      </main>
    </div>
  );
}
