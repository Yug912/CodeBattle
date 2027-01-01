import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({
  api: {
    myChallenges: vi.fn(async () => ({ challenges: [] })),
    problems: vi.fn(async () => ({ problems: [{ slug: 'sum-of-two', title: 'Sum of Two', difficulty: 'easy', official: true }] })),
    findRemixSession: vi.fn(async () => ({ session: null })),
    aiStatus: vi.fn(async () => ({ problems: {} })),
    createContest: vi.fn(async () => ({ contest: { slug: 'cup' } })),
    updateContest: vi.fn(async () => ({ contest: { slug: 'cup' } })),
    contest: vi.fn(),
    profile: vi.fn(),
    dryRunCounts: vi.fn(async () => ({ counts: {} })),
  },
}));
const { api } = await import('../src/lib/api');
const { default: ContestEditor } = await import('../src/pages/contest/ContestEditor');

const show = (path = '/contests/new') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/contests/new" element={<ContestEditor />} />
        <Route path="/contests/:slug/edit" element={<ContestEditor />} />
        <Route path="/contests/:slug" element={<p>contest page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const section = (name) => document.querySelector(`[data-step="${name}"]`);
const current = () => screen.getByRole('button', { current: 'step' });

describe('HackerRank-style contest steps', () => {
  beforeEach(() => vi.clearAllMocks());

  it('walks through Details → Challenges → Moderators → Settings', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByLabelText(/title/i, { selector: 'input' });
    expect(current()).toHaveTextContent('Details');
    expect(section('details')).not.toHaveClass('hidden');
    expect(section('challenges')).toHaveClass('hidden');

    await user.click(screen.getByRole('button', { name: 'Next: Challenges →' }));
    expect(current()).toHaveTextContent('Challenges');
    expect(section('challenges')).not.toHaveClass('hidden');
    expect(section('details')).toHaveClass('hidden');

    await user.click(screen.getByRole('button', { name: 'Next: Moderators →' }));
    await user.click(screen.getByRole('button', { name: 'Next: Settings →' }));
    expect(current()).toHaveTextContent('Settings');
    expect(screen.queryByRole('button', { name: /^Next:/ })).toBeNull();
    expect(screen.getByTestId('step-progress')).toHaveStyle({ width: '100%' });

    await user.click(screen.getByRole('button', { name: '← Back' }));
    expect(current()).toHaveTextContent('Moderators');
    await user.click(screen.getByRole('button', { name: /Details/ }));
    expect(current()).toHaveTextContent('Details');
  });

  it('sends you to the step that is missing something', async () => {
    const user = userEvent.setup();
    show();
    await screen.findByLabelText(/title/i, { selector: 'input' });
    await user.type(screen.getByLabelText(/title/i, { selector: 'input' }), 'College Cup');
    await user.click(screen.getByRole('button', { name: 'Create contest' }));
    expect(toast.warning).toHaveBeenCalledWith('Add at least one problem');
    expect(current()).toHaveTextContent('Challenges');
    expect(api.createContest).not.toHaveBeenCalled();
  });

  it('adds moderators by username and creates the contest with them', async () => {
    const user = userEvent.setup();
    api.profile.mockImplementation(async (name) => {
      if (name === 'ghost') throw new Error('User not found');
      return { user: { username: name === 'riya' ? 'Riya' : name } };
    });
    show();
    await user.type(await screen.findByLabelText(/title/i, { selector: 'input' }), 'College Cup');
    await user.click(screen.getByRole('button', { name: 'Next: Challenges →' }));
    await user.click(await screen.findByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Next: Moderators →' }));

    await user.type(screen.getByLabelText('Moderator username'), 'riya');
    await user.click(screen.getByRole('button', { name: /Add moderator/ }));
    await user.type(screen.getByLabelText('Moderator username'), 'ghost{Enter}');
    expect(toast.error).toHaveBeenCalledWith('No user called "ghost"');
    const list = await screen.findByTestId('moderator-list');
    expect(within(list).getByText('Riya')).toBeInTheDocument();
    expect(screen.getByLabelText('Moderator username')).toHaveValue('ghost'); // kept, so it can be fixed
    await user.clear(screen.getByLabelText('Moderator username'));
    await user.type(screen.getByLabelText('Moderator username'), 'riya');
    await user.click(screen.getByRole('button', { name: /Add moderator/ }));
    expect(toast.info).toHaveBeenCalledWith('riya is already a moderator');

    await user.click(screen.getByRole('button', { name: 'Create contest' }));
    await waitFor(() => expect(api.createContest).toHaveBeenCalled());
    expect(api.createContest.mock.calls[0][0]).toMatchObject({ title: 'College Cup', moderators: ['Riya'], problems: [{ slug: 'sum-of-two', points: 100 }] });
  });

  it("lets a moderator edit, but not change the moderator list", async () => {
    const user = userEvent.setup();
    api.contest.mockResolvedValue({
      contest: {
        slug: 'cup',
        title: 'College Cup',
        status: 'upcoming',
        startsAt: new Date(Date.now() + 3600_000).toISOString(),
        endsAt: new Date(Date.now() + 7200_000).toISOString(),
        visibility: 'public',
        isOwner: false,
        isModerator: true,
        canManage: true,
        moderators: [{ id: 'm1', username: 'me_mod' }],
        problems: [{ slug: 'sum-of-two', title: 'Sum of Two', difficulty: 'easy', points: 100 }],
        dryRun: { enabled: false },
        dryRunInputs: [],
      },
    });
    show('/contests/cup/edit');
    await user.click(await screen.findByRole('button', { name: /Moderators/ }));
    expect(screen.getByText(/Only the host can change this list/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Moderator username')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove me_mod' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.updateContest).toHaveBeenCalled());
    expect(api.updateContest.mock.calls[0][1]).not.toHaveProperty('moderators');
  });

  it("keeps people who aren't on the host team out of the editor", async () => {
    api.contest.mockResolvedValue({ contest: { slug: 'cup', canManage: false, isOwner: false } });
    show('/contests/cup/edit');
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Only the host and moderators can edit this contest'));
  });
});
