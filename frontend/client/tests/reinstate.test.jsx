import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({ api: { reinstateParticipant: vi.fn(async () => ({ reinstated: true })), reportViolation: vi.fn() } }));
const { api } = await import('../src/lib/api');
const { default: ContestLeaderboard } = await import('../src/pages/contest/ContestLeaderboard');
const { useProctor } = await import('../src/hooks/useProctor');

const board = {
  problems: [],
  rows: [
    { rank: 1, user: { id: 'u1', username: 'amy' }, score: 100, timeMs: 1000, warnings: 0 },
    { rank: null, disqualified: true, removedFor: 'warnings', user: { id: 'u2', username: 'bob' }, score: 40, timeMs: 2000, warnings: 3 },
  ],
};

describe('host lets a removed participant back in', () => {
  it('only the host sees "Let back in", and picks how many warnings they keep', async () => {
    const user = userEvent.setup();
    const onChanged = vi.fn();
    const { rerender } = render(<MemoryRouter><ContestLeaderboard data={board} meId="x" /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Let back in' })).not.toBeInTheDocument();
    rerender(<MemoryRouter><ContestLeaderboard data={board} meId="x" host={{ slug: 'cup', maxWarnings: 3, onChanged }} /></MemoryRouter>);
    expect(screen.getAllByRole('button', { name: 'Let back in' })).toHaveLength(1); // only the removed row
    await user.click(screen.getByRole('button', { name: 'Let back in' }));
    const select = screen.getByLabelText('Warnings for bob');
    expect([...select.options].map((o) => o.value)).toEqual(['0', '1', '2']); // never the limit itself
    await user.selectOptions(select, '1');
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(api.reinstateParticipant).toHaveBeenCalledWith('cup', 'u2', 1);
    expect(onChanged).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('bob is back in with 1 warning');
  });
});

describe('the removed participant is let back in', () => {
  it('clears the removal and starts again from the warnings the host chose', () => {
    let hook;
    function Probe(props) {
      hook = useProctor({ slug: 'cup', maxWarnings: 3, active: false, ...props });
      return null;
    }
    const { rerender } = render(<Probe initialWarnings={3} reinstatedAt={null} />);
    act(() => hook.report && null);
    expect(hook.warnings).toBe(3);
    rerender(<Probe initialWarnings={1} reinstatedAt="2026-12-28T10:00:00Z" />);
    expect(hook.warnings).toBe(1);
    expect(hook.disqualified).toBe(false);
  });
});
