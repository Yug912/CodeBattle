import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({ api: { remixContests: vi.fn() } }));
const { api } = await import('../src/lib/api');
const { default: RemixPanel } = await import('../src/components/RemixPanel');

describe('Remix LeetCode contests panel', () => {
  it('sends the contests, shows the new problems with their (host-only) source, and hands them to the editor', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<MemoryRouter><RemixPanel room={10} onAdd={onAdd} /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: /remix leetcode contests/i }));

    const remix = screen.getByRole('button', { name: 'Remix' });
    fireEvent.change(screen.getByLabelText('LeetCode contests, one per line'), { target: { value: 'weekly-contest-400' } });
    expect(remix).toBeDisabled(); // needs at least 2

    const problems = [
      { slug: 'lantern-row-ab12', title: 'Lantern Row', difficulty: 'easy', tests: 12, from: { title: 'Minimum Chairs', contest: 'weekly-contest-400' } },
      { slug: 'river-tolls-cd34', title: 'River Tolls', difficulty: 'hard', tests: 11, from: { title: 'Closest OR', contest: 'weekly-contest-401' } },
    ];
    api.remixContests.mockResolvedValue({ problems, failed: [{ from: { title: 'Q3' }, reason: 'the generated solution does not compile' }], poolSize: 8 });
    fireEvent.change(screen.getByLabelText('LeetCode contests, one per line'), { target: { value: 'weekly-contest-400\nhttps://leetcode.com/contest/weekly-contest-401/' } });
    await user.selectOptions(screen.getByLabelText('Number of problems'), '2');
    await user.click(remix);

    expect(api.remixContests).toHaveBeenCalledWith(['weekly-contest-400', 'https://leetcode.com/contest/weekly-contest-401/'], 2);
    const box = await screen.findByTestId('remix-result');
    expect(box).toHaveTextContent('Lantern Row');
    expect(box).toHaveTextContent('from “Minimum Chairs” (weekly-contest-400)');
    expect(box).toHaveTextContent('Skipped “Q3”: the generated solution does not compile (replaced with another question)');
    expect(onAdd).toHaveBeenCalledWith(problems);
  });

  it('can only ask for as many problems as the contest has room for', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><RemixPanel room={3} onAdd={() => {}} /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: /remix leetcode contests/i }));
    expect([...screen.getByLabelText('Number of problems').options].map((o) => o.value)).toEqual(['2', '3']);
  });
});
