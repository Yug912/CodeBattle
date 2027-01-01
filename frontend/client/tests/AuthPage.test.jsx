import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { ToastProvider } from '../src/context/ToastContext';
import AuthPage from '../src/pages/AuthPage';

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<div>HOME PAGE</div>} />
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/register" element={<AuthPage mode="register" />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

const respond = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
const user = { id: 'u1', username: 'alice', rating: 1200 };

describe('AuthPage', () => {
  it('registers, stores the token and goes home', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => respond(201, { token: 'tok123', user }));
    renderAt('/register');
    await userEvent.type(screen.getByLabelText('Username'), 'alice');
    await userEvent.type(screen.getByLabelText('Email'), 'alice@test.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));

    expect(await screen.findByText('HOME PAGE')).toBeInTheDocument();
    expect(localStorage.getItem('cb_token')).toBe('tok123');
    const [url, opts] = fetchMock.mock.calls.find(([u]) => /\/auth\/register$/.test(u));
    expect(url).toMatch(/\/auth\/register$/);
    expect(JSON.parse(opts.body)).toEqual({ username: 'alice', email: 'alice@test.dev', password: 'secret123' });
  });

  it('shows per-field errors from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() =>
      respond(400, { error: { message: 'Invalid', details: [{ path: 'username', message: 'Username must be 3-20 letters' }] } }),
    );
    renderAt('/register');
    await userEvent.type(screen.getByLabelText('Username'), 'abc');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'secret123');
    await userEvent.click(screen.getByRole('button', { name: 'Sign up' }));
    expect(await screen.findByText('Username must be 3-20 letters')).toBeInTheDocument();
    expect(screen.queryByText('HOME PAGE')).not.toBeInTheDocument();
  });

  it('shows the login error message', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => respond(401, { error: { message: 'Invalid email or password' } }));
    renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();
    expect(localStorage.getItem('cb_token')).toBeNull();
  });

  it('shows a friendly message when the API is down', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    renderAt('/login');
    await userEvent.type(screen.getByLabelText('Email'), 'a@b.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText(/Cannot reach the server/)).toBeInTheDocument();
  });

  it('hides "Continue with Google" when the server has no Google client ID', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => respond(200, String(url).includes('/auth/providers') ? { google: null } : {}));
    renderAt('/login');
    await screen.findByLabelText('Email');
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.getByTestId('google-signin')).toHaveClass('hidden');
  });

  it('logs in with Google: the server checks the Google token and the user goes home', async () => {
    let googleCallback;
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn((cfg) => {
            googleCallback = cfg.callback;
          }),
          renderButton: vi.fn((el) => {
            el.innerHTML = '<button type="button">Continue with Google</button>';
          }),
        },
      },
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url) =>
      String(url).includes('/auth/providers')
        ? respond(200, { google: { clientId: 'cid.apps.googleusercontent.com' } })
        : respond(200, { token: 'gtok', user, created: false }),
    );
    renderAt('/login');
    await waitFor(() => expect(screen.getByTestId('google-signin')).not.toHaveClass('hidden'));
    expect(window.google.accounts.id.initialize).toHaveBeenCalledWith(expect.objectContaining({ client_id: 'cid.apps.googleusercontent.com' }));
    await act(async () => googleCallback({ credential: 'google-id-token' }));
    expect(await screen.findByText('HOME PAGE')).toBeInTheDocument();
    expect(localStorage.getItem('cb_token')).toBe('gtok');
    const [, opts] = fetchMock.mock.calls.find(([u]) => /\/auth\/google$/.test(u));
    expect(JSON.parse(opts.body)).toEqual({ credential: 'google-id-token' });
    delete window.google;
  });

  it('asks a new Google user to choose a username before creating the account', async () => {
    let googleCallback;
    window.google = {
      accounts: { id: { initialize: vi.fn((cfg) => { googleCallback = cfg.callback; }), renderButton: vi.fn() } },
    };
    const bodies = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, opts) => {
      if (String(url).includes('/auth/providers')) return respond(200, { google: { clientId: 'cid' } });
      const body = JSON.parse(opts.body);
      bodies.push(body);
      if (!body.username) return respond(200, { needsUsername: true, suggestedUsername: 'priya_sharma', email: 'priya@gmail.com' });
      if (body.username === 'taken_one') return respond(409, { error: { message: 'Username already taken' } });
      return respond(201, { token: 'newtok', user: { ...user, username: body.username }, created: true });
    });
    renderAt('/register');
    await waitFor(() => expect(googleCallback).toBeTypeOf('function'));
    await act(async () => googleCallback({ credential: 'google-id-token' }));

    const box = await screen.findByLabelText('Username', { selector: '#google-username' });
    expect(box).toHaveValue('priya_sharma'); // a suggestion, which they can change
    expect(screen.getByText('priya@gmail.com')).toBeInTheDocument();
    expect(localStorage.getItem('cb_token')).toBeNull(); // no account yet

    await userEvent.clear(box);
    await userEvent.type(box, 'taken_one');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Username already taken')).toBeInTheDocument();

    await userEvent.clear(box);
    await userEvent.type(box, 'PriyaCodes');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('HOME PAGE')).toBeInTheDocument();
    expect(localStorage.getItem('cb_token')).toBe('newtok');
    expect(bodies.at(-1)).toEqual({ credential: 'google-id-token', username: 'PriyaCodes' });
    delete window.google;
  });

  it('signs up only with Google when the server says so, with an optional password', async () => {
    let googleCallback;
    window.google = {
      accounts: { id: { initialize: vi.fn((cfg) => { googleCallback = cfg.callback; }), renderButton: vi.fn() } },
    };
    const bodies = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, opts) => {
      if (String(url).includes('/auth/providers')) return respond(200, { google: { clientId: 'cid' }, emailSignup: false });
      const body = JSON.parse(opts.body);
      bodies.push(body);
      if (!body.username) return respond(200, { needsUsername: true, suggestedUsername: 'priya', email: 'priya@gmail.com' });
      return respond(201, { token: 'pwtok', user: { ...user, username: body.username }, created: true });
    });
    renderAt('/register');
    expect(await screen.findByTestId('google-only-note')).toHaveTextContent('sign up with Google');
    expect(screen.queryByLabelText('Email')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign up' })).toBeNull();

    await waitFor(() => expect(googleCallback).toBeTypeOf('function'));
    await act(async () => googleCallback({ credential: 'google-id-token' }));
    await userEvent.type(await screen.findByLabelText(/Password/, { selector: '#google-password' }), 'chosen123');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('HOME PAGE')).toBeInTheDocument();
    expect(bodies.at(-1)).toEqual({ credential: 'google-id-token', username: 'priya', password: 'chosen123' });
    delete window.google;
  });

  it('still shows the email form on the login page when sign-up is Google-only', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => respond(200, { google: null, emailSignup: false }));
    renderAt('/login');
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled());
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });
});

