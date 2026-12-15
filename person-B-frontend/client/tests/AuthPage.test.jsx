import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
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
    const [url, opts] = fetchMock.mock.calls[0];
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
});
