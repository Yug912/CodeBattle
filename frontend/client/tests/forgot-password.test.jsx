import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const resetPassword = vi.fn();
vi.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: null, resetPassword }) }));
vi.mock('../src/lib/api', () => ({ api: { forgotPassword: vi.fn() } }));
const { api } = await import('../src/lib/api');
const { default: ForgotPassword } = await import('../src/pages/ForgotPassword');

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/forgot-password', state: { email: 'me@example.com' } }]}>
      <Routes>
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/" element={<p>home page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('Forgot password', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends a code, then resets with it and logs in', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByLabelText('Email')).toHaveValue('me@example.com'); // carried over from the login form
    api.forgotPassword.mockResolvedValue({ message: 'If an account uses that email, we sent it a 6-digit code. It works for 10 minutes.' });
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(api.forgotPassword).toHaveBeenCalledWith('me@example.com');
    expect(await screen.findByRole('status')).toHaveTextContent(/we sent it a 6-digit code/);
    expect(screen.getByRole('button', { name: /Resend code in \d+s/ })).toBeDisabled();

    await user.type(screen.getByLabelText('6-digit code'), '12a3456789');
    expect(screen.getByLabelText('6-digit code')).toHaveValue('123456'); // digits only, at most 6
    await user.type(screen.getByLabelText('New password'), 'newpass1');
    await user.type(screen.getByLabelText('Confirm new password'), 'newpass2');
    await user.click(screen.getByRole('button', { name: 'Reset password and log in' }));
    expect(screen.getByText("The two passwords don't match")).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Confirm new password'));
    await user.type(screen.getByLabelText('Confirm new password'), 'newpass1');
    resetPassword.mockResolvedValue({ id: 'u1' });
    await user.click(screen.getByRole('button', { name: 'Reset password and log in' }));
    expect(resetPassword).toHaveBeenCalledWith('me@example.com', '123456', 'newpass1');
    expect(await screen.findByText('home page')).toBeInTheDocument();
  });

  it('shows the server error for a wrong code', async () => {
    const user = userEvent.setup();
    renderPage();
    api.forgotPassword.mockResolvedValue({ message: 'sent' });
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    await user.type(await screen.findByLabelText('6-digit code'), '000000');
    await user.type(screen.getByLabelText('New password'), 'newpass1');
    await user.type(screen.getByLabelText('Confirm new password'), 'newpass1');
    resetPassword.mockRejectedValue(new Error('That code is wrong. 4 tries left.'));
    await user.click(screen.getByRole('button', { name: 'Reset password and log in' }));
    await waitFor(() => expect(screen.getByText('That code is wrong. 4 tries left.')).toBeInTheDocument());
  });

  it("points to Google sign-in when the day's emails are used up", async () => {
    const user = userEvent.setup();
    renderPage();
    const msg = "We've sent too many emails today, so we can't send a code right now. Log in with Continue with Google instead.";
    api.forgotPassword.mockRejectedValue(Object.assign(new Error(msg), { status: 503, details: [{ code: 'mail_limit', google: true }] }));
    await user.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(msg)).toBeInTheDocument();
    expect(screen.getByTestId('use-google')).toHaveAttribute('href', '/login');
    expect(screen.queryByLabelText('6-digit code')).toBeNull(); // still on the email step
  });
});

