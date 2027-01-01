import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useNow } from '../hooks/useNow';
import { usePageTitle } from '../hooks/usePageTitle';
import { KeyRound } from 'lucide-react';

const RESEND_SEC = 60;

/** Forgot password: 1) email → a 6-digit code is emailed, 2) code + new password → logged in */
export default function ForgotPassword() {
  usePageTitle('Reset password');
  const { user, resetPassword } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email ?? '');
  const [step, setStep] = useState('email'); // 'email' | 'code'
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  // the day's emails are used up: { google } says whether Google sign-in is on offer instead
  const [mailLimit, setMailLimit] = useState(null);
  const [sentAt, setSentAt] = useState(0);
  const now = useNow(1000, step === 'code');
  const wait = Math.max(0, RESEND_SEC - Math.floor((now - sentAt) / 1000));

  if (user) return <Navigate to="/" replace />;

  async function sendCode(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setMailLimit(null);
    try {
      const { message } = await api.forgotPassword(email.trim());
      setNotice(message);
      setSentAt(Date.now());
      setStep('code');
    } catch (err) {
      const limit = err.details?.find?.((d) => d.code === 'mail_limit');
      if (limit) setMailLimit(limit);
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(e) {
    e.preventDefault();
    if (password !== confirm) return setError("The two passwords don't match");
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email.trim(), code.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-sm flex-col justify-center px-4 py-10">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface-2 text-emerald-300">
        <KeyRound size={18} />
      </span>
      <h1 className="mt-4 text-2xl font-bold tracking-tight">Reset your password</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {step === 'email' ? "Enter your account's email. We'll send you a 6-digit code." : `Enter the code sent to ${email.trim()} and choose a new password.`}
      </p>

      {step === 'email' ? (
        <form onSubmit={sendCode} className="card mt-6 space-y-4 p-6">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" required />
          </div>
          {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
          {mailLimit?.google && (
            <Link to="/login" className="btn-secondary block w-full py-2.5 text-center" data-testid="use-google">
              Log in with Google instead
            </Link>
          )}
          <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      ) : (
        <form onSubmit={reset} className="card mt-6 space-y-4 p-6">
          {notice && <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200" role="status">{notice}</p>}
          <div>
            <label className="label" htmlFor="code">6-digit code</label>
            <input
              id="code"
              className="input font-mono text-lg tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              pattern="\d{6}"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="new-password">New password</label>
            <input id="new-password" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={6} placeholder="At least 6 characters" required />
          </div>
          <div>
            <label className="label" htmlFor="confirm-password">Confirm new password</label>
            <input id="confirm-password" type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={6} required />
          </div>
          {error && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">{error}</p>}
          <button className="btn-primary w-full py-2.5" disabled={busy}>{busy ? 'Please wait…' : 'Reset password and log in'}</button>
          <div className="flex justify-between text-xs">
            <button type="button" className="text-zinc-400 hover:text-white" onClick={() => { setStep('email'); setError(null); setCode(''); }}>
              Use another email
            </button>
            <button type="button" className="text-brand-400 hover:text-brand-300 disabled:text-zinc-500" onClick={() => sendCode()} disabled={busy || wait > 0}>
              {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}
      <p className="mt-5 text-center text-sm text-zinc-400">
        Remembered it? <Link className="font-medium text-brand-400 hover:text-brand-300" to="/login">Log in</Link>
      </p>
    </div>
  );
}
