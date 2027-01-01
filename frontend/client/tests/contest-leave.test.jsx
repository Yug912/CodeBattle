import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/context/FocusContext', () => ({ useFocusMode: () => ({ setFocus: () => {} }) }));
const running = {
  slug: 'cup',
  title: 'Cup',
  status: 'running',
  startsAt: new Date(Date.now() - 60_000).toISOString(),
  endsAt: new Date(Date.now() + 3600_000).toISOString(),
  serverNow: Date.now(),
  proctored: false,
  maxWarnings: 3,
  maxAwaySec: 0,
  joined: true,
  isOwner: false,
  me: { warnings: 0, disqualified: false, removedFor: null, finishedAt: null },
};
vi.mock('../src/lib/api', () => ({
  api: {
    contest: vi.fn(async () => ({ contest: running })),
    finishContest: vi.fn(async () => ({ finishedAt: new Date().toISOString(), score: 150 })),
  },
}));
const { api } = await import('../src/lib/api');
const { default: ContestShell } = await import('../src/pages/contest/ContestShell');

describe('Submit and leave', () => {
  it('asks first, then makes the score final and goes back to the contest page', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/contests/cup/problems/p1']}>
        <Routes>
          <Route path="/contests/:slug" element={<ContestShell />}>
            <Route index element={<p>contest home</p>} />
            <Route path="problems/:problemSlug" element={<p>problem page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await user.click(await screen.findByRole('button', { name: 'Submit and leave' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Submit and leave' });
    expect(dialog).toHaveTextContent("Code you haven't submitted doesn't count");
    await user.click(screen.getByRole('button', { name: 'Keep going' }));
    expect(api.finishContest).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Submit and leave' }));
    await user.click(screen.getAllByRole('button', { name: 'Submit and leave' }).at(-1));
    expect(api.finishContest).toHaveBeenCalledWith('cup');
    expect(toast.success).toHaveBeenCalledWith("You've left the contest. Your final score is 150.");
    expect(await screen.findByText('contest home')).toBeInTheDocument();
  });
});
