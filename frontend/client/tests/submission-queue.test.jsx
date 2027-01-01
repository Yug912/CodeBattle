import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
const api = {
  languages: vi.fn(async () => ({ languages: [{ id: 'python', name: 'Python 3', monaco: 'python' }] })),
  submit: vi.fn(),
  getSubmission: vi.fn(),
};
vi.mock('../src/lib/api', () => ({ api }));
vi.mock('@monaco-editor/react', () => ({ default: () => <div data-testid="editor" /> }));
vi.mock('../src/lib/sound', () => ({ play: vi.fn() }));

const { default: Workspace } = await import('../src/components/Workspace');
const { default: ContestLeaderboard } = await import('../src/pages/contest/ContestLeaderboard');

const problem = { slug: 'double', samples: [{ input: '2\n', output: '4\n' }], starterCode: {} };
const at = '2026-12-29T10:59:58Z';

describe('a queued contest submission', () => {
  it('shows its place in line, then the result when it has been judged', async () => {
    const user = userEvent.setup();
    const onSubmitted = vi.fn();
    api.submit.mockResolvedValueOnce({ submission: { id: 's1', state: 'queued', position: 37, createdAt: at } });
    api.getSubmission
      .mockResolvedValueOnce({ submission: { id: 's1', state: 'running', position: null, createdAt: at } })
      .mockResolvedValueOnce({ submission: { id: 's1', state: 'done', verdict: 'AC', passed: 12, total: 12, score: 100, createdAt: at } });

    render(<Workspace problem={problem} contestSlug="cup" onSubmitted={onSubmitted} />);
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(await screen.findByTestId('submission-queued')).toHaveTextContent('In queue · #37');
    expect(screen.getByTestId('submission-queued')).toHaveTextContent("That's the time that counts");
    expect(toast.success).toHaveBeenCalledWith('Submitted. In queue (#37).');
    expect(onSubmitted).not.toHaveBeenCalled(); // not scored yet

    await waitFor(() => expect(screen.getByTestId('submission-queued')).toHaveTextContent('Running your code…'), { timeout: 3000 });
    await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(expect.objectContaining({ verdict: 'AC', score: 100 })), { timeout: 4000 });
    expect(screen.queryByTestId('submission-queued')).toBeNull();
    expect(screen.getByText('12 / 12 testcases passed')).toBeInTheDocument();
  });

  it('asks to submit again if the server could not judge it', async () => {
    const user = userEvent.setup();
    api.submit.mockResolvedValueOnce({ submission: { id: 's2', state: 'queued', position: 1, createdAt: at } });
    api.getSubmission.mockResolvedValueOnce({ submission: { id: 's2', state: 'error', createdAt: at } });
    render(<Workspace problem={problem} contestSlug="cup" />);
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByText(/couldn't be judged because of a server problem/, {}, { timeout: 3000 })).toBeInTheDocument();
  });
});

describe('leaderboard while submissions are being judged', () => {
  const rows = [{ rank: 1, user: { id: 'u1', username: 'amy' }, score: 100, timeMs: 1000 }];
  const show = (data) => render(<MemoryRouter><ContestLeaderboard data={{ problems: [], rows, ...data }} meId="u1" /></MemoryRouter>);

  it('says results are not final until the queue is empty after the end', () => {
    show({ status: 'ended', judging: 12 });
    expect(screen.getByTestId('judging-banner')).toHaveTextContent("Judging the remaining 12 submissions… results aren't final yet.");
  });

  it('says "Final results" once everything is judged', () => {
    show({ status: 'ended', judging: 0 });
    expect(screen.getByTestId('judging-banner')).toHaveTextContent('Final results.');
  });

  it('shows nothing extra during the contest when the queue is empty', () => {
    show({ status: 'running', judging: 0 });
    expect(screen.queryByTestId('judging-banner')).toBeNull();
  });
});
