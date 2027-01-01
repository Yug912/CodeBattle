import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'h1', username: 'host' } }) }));

const start = Date.now() - 30 * 60_000;
let live;
const refresh = vi.fn();
vi.mock('../src/hooks/useContestLive', () => ({ useContestLive: () => live }));
vi.mock('../src/pages/contest/ContestShell', () => ({ useContestShell: () => ({ proctor: { disqualified: false } }) }));
vi.mock('../src/lib/api', () => ({
  api: { updateContest: vi.fn(async (_slug, body) => ({ contest: { endsAt: new Date(start + body.durationMinutes * 60_000).toISOString() } })) },
}));
const { api } = await import('../src/lib/api');
const { default: Contest } = await import('../src/pages/contest/Contest');

const contest = (over = {}) => ({
  slug: 'cup',
  title: 'College Cup',
  description: '',
  startsAt: new Date(start).toISOString(),
  endsAt: new Date(start + 90 * 60_000).toISOString(),
  serverNow: Date.now(),
  problems: [],
  canManage: true,
  isOwner: true,
  owner: { username: 'host' },
  ...over,
});

const show = () =>
  render(
    <MemoryRouter initialEntries={['/contests/cup']}>
      <Routes>
        <Route path="/contests/:slug" element={<Contest />} />
      </Routes>
    </MemoryRouter>,
  );

describe('extending a running contest', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lets the host team add time for everyone in one click', async () => {
    live = { contest: contest(), board: { rows: [] }, error: null, refresh, skewMs: 0 };
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    show();
    await userEvent.click(await screen.findByRole('button', { name: '+10 min' }));
    expect(window.confirm).toHaveBeenCalledWith('Add 10 minutes to the contest for everyone?');
    expect(api.updateContest).toHaveBeenCalledWith('cup', { durationMinutes: 100 });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Extended by 10 minutes/)));
    expect(refresh).toHaveBeenCalled();
  });

  it('does nothing if the host cancels, and is not shown to participants', async () => {
    live = { contest: contest(), board: { rows: [] }, error: null, refresh, skewMs: 0 };
    api.updateContest.mockClear();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { unmount } = show();
    await userEvent.click(await screen.findByRole('button', { name: '+5 min' }));
    expect(api.updateContest).not.toHaveBeenCalled();
    unmount();
    live = { contest: contest({ canManage: false, isOwner: false }), board: { rows: [] }, error: null, refresh, skewMs: 0 };
    show();
    await screen.findByText('College Cup');
    expect(screen.queryByTestId('extend-time')).toBeNull();
  });
});
