import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
let me = { id: 'u1', username: 'amy', email: 'amy@example.com', google: true, hasPassword: false };
const updateUsername = vi.fn();
const setPassword = vi.fn(async () => ({ ...me, hasPassword: true }));
vi.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: me, updateUsername, setPassword }) }));
const profileFor = (username) => ({
  user: { id: 'u1', username, rating: 1200, createdAt: '2026-01-01T00:00:00Z' },
  stats: { rank: 5, wins: 0, losses: 0, draws: 0, matches: 0 },
  recentMatches: [],
  ratingHistory: [],
});
vi.mock('../src/lib/api', () => ({ api: { profile: vi.fn(async (u) => profileFor(u)) } }));
vi.mock('../src/components/RatingChart', () => ({ default: () => null }));
const { default: Profile } = await import('../src/pages/Profile');

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/u/:username" element={<Profile />} />
      </Routes>
    </MemoryRouter>,
  );

describe('your own profile', () => {
  it('shows your email and how you sign in; other profiles do not', async () => {
    const { unmount } = show('/u/amy');
    const box = await screen.findByTestId('my-account');
    expect(box).toHaveTextContent('amy@example.com');
    expect(box).toHaveTextContent('Signs in with Google');
    expect(box).toHaveTextContent('Only you can see your email.');
    unmount();
    show('/u/bob');
    await screen.findByRole('heading', { name: 'bob' });
    expect(screen.queryByTestId('my-account')).toBeNull();
    expect(screen.queryByText('amy@example.com')).toBeNull();
  });

  it('changes your username and moves to the new profile address', async () => {
    const user = userEvent.setup();
    updateUsername.mockImplementationOnce(async () => {
      throw Object.assign(new Error('Username already taken'), { status: 409 });
    });
    updateUsername.mockImplementationOnce(async (name) => {
      me = { ...me, username: name };
      return me;
    });
    show('/u/amy');
    await user.click(await screen.findByRole('button', { name: /Edit username/ }));
    const input = screen.getByLabelText('Username');
    await user.clear(input);
    await user.type(input, 'bob');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Username already taken')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'Amy_Codes');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateUsername).toHaveBeenLastCalledWith('Amy_Codes');
    expect(toast.success).toHaveBeenCalledWith('Your username is now Amy_Codes');
    expect(await screen.findByRole('heading', { name: 'Amy_Codes' })).toBeInTheDocument();
  });

  it('sets a first password without asking for a current one, and checks the two match', async () => {
    me = { ...me, username: 'amy', hasPassword: false };
    show('/u/amy');
    await userEvent.click(await screen.findByRole('button', { name: 'Set a password' }));
    expect(screen.queryByLabelText('Current password')).toBeNull();
    await userEvent.type(screen.getByLabelText('New password'), 'newpass1');
    await userEvent.type(screen.getByLabelText('New password again'), 'different');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(await screen.findByText("The new passwords don't match")).toBeInTheDocument();
    expect(setPassword).not.toHaveBeenCalled();
    await userEvent.clear(screen.getByLabelText('New password again'));
    await userEvent.type(screen.getByLabelText('New password again'), 'newpass1');
    await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
    expect(setPassword).toHaveBeenCalledWith('newpass1', undefined);
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/Password set/));
  });

  it('asks for the current password to change it', async () => {
    me = { ...me, username: 'amy', hasPassword: true };
    setPassword.mockClear();
    show('/u/amy');
    await userEvent.click(await screen.findByRole('button', { name: 'Change password' }));
    await userEvent.type(screen.getByLabelText('Current password'), 'oldpass1');
    await userEvent.type(screen.getByLabelText('New password'), 'newpass2');
    await userEvent.type(screen.getByLabelText('New password again'), 'newpass2');
    await userEvent.click(screen.getAllByRole('button', { name: 'Change password' }).at(-1));
    expect(setPassword).toHaveBeenCalledWith('newpass2', 'oldpass1');
  });
});

