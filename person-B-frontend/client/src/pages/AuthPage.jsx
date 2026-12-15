import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/** Login and Register share one form. mode = 'login' | 'register' */
export default function AuthPage({ mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ username: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const isRegister = mode === 'register';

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

  const field = (name, label, props) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} className="input" value={form[name]} onChange={set(name)} required {...props} />
      {fieldErrors[name] && <p className="mt-1 text-xs text-rose-400">{fieldErrors[name]}</p>}
    </div>
  );

  return (
    <div className="mx-auto mt-16 max-w-sm px-4">
      <h1 className="text-2xl font-bold">{isRegister ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mt-1 text-sm text-zinc-400">
        {isRegister ? 'Duel other coders in real time.' : 'Log in to find a match.'}
      </p>
      <form onSubmit={onSubmit} className="card mt-6 space-y-4">
        {isRegister && field('username', 'Username', { autoComplete: 'username', minLength: 3, maxLength: 20 })}
        {field('email', 'Email', { type: 'email', autoComplete: 'email' })}
        {field('password', 'Password', {
          type: 'password',
          autoComplete: isRegister ? 'new-password' : 'current-password',
          minLength: isRegister ? 6 : 1,
        })}
        {error && !Object.keys(fieldErrors).length && <p className="text-sm text-rose-400">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Please wait…' : isRegister ? 'Sign up' : 'Log in'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-zinc-400">
        {isRegister ? (
          <>Already have an account? <Link className="text-emerald-400" to="/login">Log in</Link></>
        ) : (
          <>New here? <Link className="text-emerald-400" to="/register">Create an account</Link></>
        )}
      </p>
    </div>
  );
}
