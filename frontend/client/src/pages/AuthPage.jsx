import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import GoogleButton from '../components/GoogleButton';
import { CalendarPlus, Code2, Swords, Trophy } from 'lucide-react';
import Logo from '../components/Logo';
import { usePageTitle } from '../hooks/usePageTitle';
import { api } from '../lib/api';

/** Login and Register share one form. mode = 'login' | 'register' */
export default function AuthPage({ mode }) {
  const { user, login, register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [googleNew, setGoogleNew] = useState(null); // first Google sign-in: { credential, email, username, password }
  // false when new accounts must sign up with Google (so every email is real)
  const [emailSignup, setEmailSignup] = useState(true);
  const isRegister = mode === 'register';
  usePageTitle(isRegister ? 'Sign up' : 'Log in');

  useEffect(() => {
    let alive = true;
    api.authProviders().then((p) => alive && setEmailSignup(p?.emailSignup !== false)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      if (isRegister) await register(form.username.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err.message);
      if (Array.isArray(err.details)) {
        setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      }
    } finally {
      setBusy(false);
    }
  }

  async function onGoogle(credential) {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const r = await loginWithGoogle(credential);
      if (r?.needsUsername) return setGoogleNew({ credential, email: r.email, username: r.suggestedUsername ?? '', password: '' });
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // first Google sign-in: create the account with the username they chose
  async function finishGoogle(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await loginWithGoogle(googleNew.credential, googleNew.username.trim(), googleNew.password || undefined);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      if (Array.isArray(err.details)) setFieldErrors(Object.fromEntries(err.details.map((d) => [d.path, d.message])));
      setError(err.message);
      // the Google sign-in is good for about an hour; after that, start again
      if (err.status === 401) setGoogleNew(null);
    } finally {
      setBusy(false);
    }
  }

  const field = (name, label, props) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} className="input" value={form[name]} onChange={set(name)} required {...props} />
      {fieldErrors[name] && <p className="mt-1 text-xs text-rose-400">{fieldErrors[name]}</p>}
    </div>
  );

  return (
    <div className="mx-auto grid min-h-[calc(100vh-3rem)] max-w-6xl items-center gap-12 px-4 py-10 lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden rounded-2xl border border-line bg-surface-1 p-10 lg:block">
        <div className="pointer-events-none absolute -left-20 -top-20 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-sky-500/10 blur-3xl" />
        <div className="relative">
          <Logo size={34} />
          <h2 className="mt-10 text-3xl font-bold leading-tight tracking-tight">
            Code fast.<br />
            <span className="bg-gradient-to-r from-emerald-300 to-sky-400 bg-clip-text text-transparent">Beat them live.</span>
          </h2>
          <ul className="mt-8 space-y-5 text-sm">
            {PERKS.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface-2 text-emerald-300">
                  <Icon size={16} />
                </span>
                <span>
                  <span className="block font-medium text-zinc-100">{title}</span>
                  <span className="text-zinc-400">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="mx-auto w-full max-w-sm">
        <h1 className="text-2xl font-bold tracking-tight">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
        <p className="mt-1 text-sm text-zinc-400">
          {isRegister ? 'Free forever. Your first battle is a click away.' : 'Log in to find a match.'}
        </p>
        {googleNew && (
          <form onSubmit={finishGoogle} className="card mt-6 space-y-4 p-6" data-testid="google-username">
            <div>
              <h2 className="font-semibold">Choose your username</h2>
              <p className="mt-1 text-sm text-zinc-400">Signing up as <span className="text-zinc-200">{googleNew.email}</span> with Google. This is the name others see in battles and leaderboards.</p>
            </div>
            <div>
              <label className="label" htmlFor="google-username">Username</label>
              <input
                id="google-username"
                className="input"
                value={googleNew.username}
                onChange={(e) => setGoogleNew((g) => ({ ...g, username: e.target.value }))}
                minLength={3}
                maxLength={20}
                pattern="[A-Za-z0-9_]{3,20}"
                title="3-20 letters, numbers or _"
                autoComplete="username"
                required
                autoFocus
              />
              <p className={`mt-1 text-xs ${fieldErrors.username ? 'text-rose-400' : 'text-zinc-500'}`}>{fieldErrors.username ?? '3-20 letters, numbers or _'}</p>
            </div>
            <div>
              <label className="label" htmlFor="google-password">Password <span className="font-normal text-zinc-500">(optional)</span></label>
              <input
                id="google-password"
                type="password"
                className="input"
                value={googleNew.password}
                onChange={(e) => setGoogleNew((g) => ({ ...g, password: e.target.value }))}
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                placeholder="At least 6 characters"
              />
              <p className={`mt-1 text-xs ${fieldErrors.password ? 'text-rose-400' : 'text-zinc-500'}`}>
                {fieldErrors.password ?? 'Add one to also log in with your email and password, e.g. where Google sign-in isn\'t available. You can set it later on your profile.'}
              </p>
            </div>
            {error && !fieldErrors.username && !fieldErrors.password && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
            <div className="flex gap-2">
              <button type="button" className="btn-secondary" onClick={() => { setGoogleNew(null); setError(null); }}>Cancel</button>
              <button className="btn-primary flex-1" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
            </div>
          </form>
        )}
        <form onSubmit={onSubmit} className={`card mt-6 space-y-4 p-6 ${googleNew ? 'hidden' : ''}`}>
          <GoogleButton onCredential={onGoogle} text={isRegister ? 'signup_with' : 'continue_with'} />
          {isRegister && !emailSignup ? (
            <p className="text-sm text-zinc-400" data-testid="google-only-note">
              New accounts sign up with Google, so every account has a real email. After signing up you can add a password to log in with your email too.
              <span className="mt-2 block text-xs text-zinc-500">No Google button? Google sign-in needs internet. Ask the organiser for help.</span>
            </p>
          ) : (
            <>
              {isRegister && field('username', 'Username', { autoComplete: 'username', minLength: 3, maxLength: 20 })}
              {field('email', 'Email', { type: 'email', autoComplete: 'email', placeholder: 'you@example.com' })}
              {field('password', 'Password', {
                type: 'password',
                autoComplete: isRegister ? 'new-password' : 'current-password',
                minLength: isRegister ? 6 : 1,
                placeholder: isRegister ? 'At least 6 characters' : '',
              })}
            </>
          )}
          {!isRegister && (
            <p className="-mt-2 text-right text-xs">
              <Link to="/forgot-password" state={{ email: form.email.trim() }} className="text-brand-400 hover:text-brand-300">Forgot password?</Link>
            </p>
          )}
          {error && !googleNew && !Object.keys(fieldErrors).length && (
            <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>
          )}
          {!(isRegister && !emailSignup) && (
            <button className="btn-primary w-full py-2.5" disabled={busy}>
              {busy ? 'Please wait…' : isRegister ? 'Sign up' : 'Log in'}
            </button>
          )}
        </form>
        <p className="mt-5 text-center text-sm text-zinc-400">
          {isRegister ? (
            <>Already have an account? <Link className="font-medium text-brand-400 hover:text-brand-300" to="/login">Log in</Link></>
          ) : (
            <>New here? <Link className="font-medium text-brand-400 hover:text-brand-300" to="/register">Create an account</Link></>
          )}
        </p>
      </div>
    </div>
  );
}

const PERKS = [
  [Swords, '1v1 battles in real time', 'Same problem, live opponent progress, Elo on the line.'],
  [Trophy, 'Weekly contests', 'A new contest every Sunday, open to everyone.'],
  [CalendarPlus, 'Host your own contests', 'Pick problems, write your own, or remix past LeetCode, Codeforces and CodeChef rounds.'],
  [Code2, '250+ problems', 'C++, Python, Java and JavaScript with an instant judge.'],
];
