import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({
  api: {
    myChallenges: vi.fn(async () => ({ challenges: [] })),
    problems: vi.fn(async () => ({ problems: [] })),
    findRemixSession: vi.fn(),
    remixSession: vi.fn(),
    aiStatus: vi.fn(),
    createContest: vi.fn(),
    linkRemixSession: vi.fn(async () => ({})),
    dryRunCounts: vi.fn(async () => ({ counts: {} })),
  },
}));
const { api } = await import('../src/lib/api');
const { default: ContestEditor } = await import('../src/pages/contest/ContestEditor');

const session = {
  id: 's9',
  contestSlug: null,
  count: 1,
  build: { status: 'idle' },
  chat: [],
  left: { easy: { ready: 1 }, medium: { ready: 2 }, hard: { ready: 0 } },
  pool: [{ index: 0, title: 'Original Q', difficulty: 'easy', contest: 'weekly-contest-400', state: 'in_use', problemSlug: 'lantern-row' }],
  built: { 'lantern-row': { title: 'Lantern Row', difficulty: 'easy', tests: 12, checks: { compiles: true } } },
};

describe('Contest editor with a saved remix', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reopens the host\'s unfinished remix from the server, labels the AI-made problem, asks before publishing it unchecked, and links the session', async () => {
    const user = userEvent.setup();
    api.findRemixSession.mockResolvedValue({ session });
    api.aiStatus.mockResolvedValue({ problems: { 'lantern-row': { title: 'Lantern Row', checks: { compiles: true }, hostCheck: null, source: { title: 'Original Q' } } } });
    api.createContest.mockResolvedValue({ contest: { slug: 'remix-cup' } });
    render(
      <MemoryRouter initialEntries={['/contests/new']}>
        <Routes>
          <Route path="/contests/new" element={<ContestEditor />} />
          <Route path="/contests/:slug" element={<p>contest page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    // the built problem came back into the list (tab closed and reopened), with its yellow label and the assistant beside it
    const chosen = await screen.findByText('Lantern Row', { selector: 'a' });
    expect(chosen).toHaveAttribute('href', '/problems/lantern-row'); // opens the problem in a new tab
    expect(chosen).toHaveAttribute('target', '_blank');
    expect(api.findRemixSession).toHaveBeenCalledWith(undefined); // from the server, not this browser's storage
    expect(await screen.findByTestId('ai-label')).toHaveTextContent('AI-made: not checked by you yet');
    expect(screen.getByTestId('contest-assistant')).toBeInTheDocument();
    expect(screen.getByTestId('assistant-warning')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/title/i, { selector: 'input' }), 'Remix Cup');
    await user.click(screen.getByRole('button', { name: 'Create contest' }));
    const dialog = await screen.findByTestId('unchecked-dialog');
    expect(within(dialog).getByRole('link', { name: 'Lantern Row ↗' })).toHaveAttribute('href', '/challenges/lantern-row/edit');
    expect(api.createContest).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: 'Publish anyway' }));
    await waitFor(() => expect(api.createContest).toHaveBeenCalledTimes(1));
    expect(api.createContest.mock.calls[0][0].problems).toEqual([{ slug: 'lantern-row', points: 100 }]);
    await waitFor(() => expect(api.linkRemixSession).toHaveBeenCalledWith('s9', 'remix-cup'));
  });

  it('opens a problem from the picker list in a new tab, so the contest form is kept', async () => {
    api.findRemixSession.mockResolvedValue({ session: null });
    api.problems.mockResolvedValueOnce({ problems: [{ slug: 'coin-staircase', title: 'Coin Staircase', difficulty: 'easy', official: true }] });
    render(
      <MemoryRouter initialEntries={['/contests/new']}>
        <Routes>
          <Route path="/contests/new" element={<ContestEditor />} />
        </Routes>
      </MemoryRouter>,
    );
    const link = await screen.findByRole('link', { name: 'Coin Staircase' });
    expect(link).toHaveAttribute('href', '/problems/coin-staircase');
    expect(link).toHaveAttribute('target', '_blank');
  });
});
