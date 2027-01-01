import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../src/context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }) }));
const api = {
  languages: vi.fn(async () => ({ languages: [{ id: 'python', name: 'Python 3', monaco: 'python' }] })),
  dryRun: vi.fn(),
  startDryRun: vi.fn(),
  answerDryRun: vi.fn(),
  skipDryRun: vi.fn(),
};
vi.mock('../src/lib/api', () => ({ api }));
vi.mock('@monaco-editor/react', () => ({ default: () => <div data-testid="editor" /> }));

const { default: DryRunPanel } = await import('../src/components/DryRunPanel');
const { default: DryRunSettings, dryRunShortfall, DRY_RUN_DEFAULTS } = await import('../src/components/DryRunSettings');
const { default: ContestLeaderboard } = await import('../src/pages/contest/ContestLeaderboard');
const { default: Workspace } = await import('../src/components/Workspace');

const settings = { enabled: true, codeShare: 70, timerSec: 90, wrongRule: 'one_attempt' };
const running = (over = {}) => ({
  status: 'running',
  finishReason: null,
  deadline: new Date(Date.now() + 60_000).toISOString(),
  earnedPct: 0,
  totalPct: 70,
  wrongRule: 'one_attempt',
  slots: [
    { input: '5\n', state: 'pending', answer: null, retryInput: null },
    { input: '7\n', state: 'pending', answer: null, retryInput: null },
  ],
  ...over,
});
const panel = (props = {}) => render(<DryRunPanel slug="cup" problemSlug="double" solved {...props} />);

beforeEach(() => ['dryRun', 'startDryRun', 'answerDryRun', 'skipDryRun'].forEach((k) => api[k].mockReset()));

describe('Dry Run panel', () => {
  it('explains the rule before all tests pass', async () => {
    api.dryRun.mockResolvedValue({ settings, unlocked: false, attempt: null, serverNow: Date.now() });
    panel({ solved: false });
    expect(await screen.findByTestId('dry-run-locked')).toHaveTextContent('70% of the points');
  });

  it('shows "Partially submitted (70%)" and starts on the server', async () => {
    api.dryRun.mockResolvedValue({ settings, unlocked: true, attempt: null, serverNow: Date.now() });
    api.startDryRun.mockResolvedValue({ attempt: running(), serverNow: Date.now() });
    const onRunning = vi.fn();
    panel({ onRunning });
    expect(await screen.findByTestId('dry-run-partial')).toHaveTextContent('Partially submitted (70%)');
    await userEvent.click(screen.getByRole('button', { name: 'Start Dry Run' }));
    expect(api.startDryRun).toHaveBeenCalledWith('cup', 'double');
    expect(await screen.findByTestId('dry-run-running')).toHaveTextContent('5');
    expect(screen.getByTestId('dry-run-clock')).toHaveTextContent(/0[01]:\d\d/);
    await waitFor(() => expect(onRunning).toHaveBeenLastCalledWith(true));
  });

  it('uses the server deadline, so a refresh shows the same timer even with a wrong local clock', async () => {
    const serverNow = Date.now() + 10 * 60_000; // our clock is 10 minutes behind
    api.dryRun.mockResolvedValue({ settings, unlocked: true, attempt: running({ deadline: new Date(serverNow + 45_000).toISOString() }), serverNow });
    panel();
    expect(await screen.findByTestId('dry-run-clock')).toHaveTextContent(/00:4[4-6]/);
  });

  it('sends the typed answer and shows "Fully submitted" when both are done', async () => {
    api.dryRun.mockResolvedValue({ settings, unlocked: true, attempt: running(), serverNow: Date.now() });
    api.answerDryRun.mockResolvedValue({
      correct: true,
      attempt: running({ status: 'finished', finishReason: 'answered', totalPct: 100, slots: [{ input: '5\n', state: 'correct' }, { input: '7\n', state: 'correct' }] }),
      serverNow: Date.now(),
    });
    const onScored = vi.fn();
    panel({ onScored });
    await userEvent.type(await screen.findByLabelText('Output for input 1'), '10');
    await userEvent.click(screen.getAllByRole('button', { name: 'Check' })[0]);
    expect(api.answerDryRun).toHaveBeenCalledWith('cup', 'double', 0, '10');
    expect(await screen.findByTestId('dry-run-done')).toHaveTextContent('Fully submitted (100%)');
    expect(onScored).toHaveBeenCalled();
  });
});

describe('No timer and unlimited attempts', () => {
  it('shows "No time limit" instead of a clock, and keeps an unlimited-rule input open after a wrong answer', async () => {
    const st = { ...settings, timerSec: 0, wrongRule: 'unlimited' };
    const end = new Date(Date.now() + 3600_000).toISOString();
    api.dryRun.mockResolvedValue({ settings: st, unlocked: true, attempt: running({ noTimer: true, deadline: end, wrongRule: 'unlimited' }), serverNow: Date.now() });
    api.answerDryRun.mockResolvedValue({
      correct: false,
      tryAgain: true,
      attempt: running({ noTimer: true, deadline: end, wrongRule: 'unlimited', slots: [{ input: '5\n', state: 'pending', wrongTries: 1 }, { input: '7\n', state: 'pending', wrongTries: 0 }] }),
      serverNow: Date.now(),
    });
    panel();
    expect(await screen.findByTestId('dry-run-clock')).toHaveTextContent('No time limit');
    await userEvent.type(screen.getByLabelText('Output for input 1'), '3');
    await userEvent.click(screen.getAllByRole('button', { name: 'Check' })[0]);
    expect(await screen.findByText('1 wrong try so far')).toBeInTheDocument();
    expect(screen.getByLabelText('Output for input 1')).toBeInTheDocument(); // still open for another try
  });

  it('settings: 80% by default, a "No timer" box, and an "Unlimited attempts" rule', async () => {
    expect(DRY_RUN_DEFAULTS.codeShare).toBe(80);
    api.dryRunCounts = vi.fn(async () => ({ counts: {}, limits: { input: 80, output: 40 } }));
    const onChange = vi.fn();
    const { rerender } = render(<DryRunSettings dryRun={{ ...DRY_RUN_DEFAULTS, enabled: true }} inputs={[]} problems={[]} counts={{}} onCounts={() => {}} onChange={onChange} onInputs={() => {}} />);
    expect(screen.getByLabelText('Code share percent')).toHaveValue(80);
    expect(screen.getByRole('option', { name: 'Unlimited attempts, same input' })).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('No timer'));
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ timerSec: 0 }));
    rerender(<DryRunSettings dryRun={{ ...DRY_RUN_DEFAULTS, enabled: true, timerSec: 0 }} inputs={[]} problems={[]} counts={{}} onCounts={() => {}} onChange={onChange} onInputs={() => {}} />);
    expect(screen.queryByLabelText('Timer in seconds')).not.toBeInTheDocument();
    expect(screen.getByLabelText('No timer')).toBeChecked();
  });
});

describe('Dry Run in the editor and the standings', () => {
  it('lists problems without enough inputs (4 with retry)', () => {
    const problems = [{ slug: 'a', title: 'A' }, { slug: 'b', title: 'B' }];
    const counts = { a: { smallHidden: 3 }, b: { smallHidden: 1 } };
    expect(dryRunShortfall({ enabled: true, wrongRule: 'one_attempt' }, [{ slug: 'b', input: '4' }], problems, counts)).toEqual([]);
    expect(dryRunShortfall({ enabled: true, wrongRule: 'retry' }, [], problems, counts).map((p) => [p.slug, p.have])).toEqual([['a', 3], ['b', 1]]);
    expect(dryRunShortfall({ enabled: false }, [], problems, counts)).toEqual([]);
  });

  it('marks partial cells yellow and full cells green', () => {
    const row = (id, dryRun) => ({ rank: 1, user: { id, username: id }, score: 1, solved: 1, timeMs: 1, problems: { p: { score: 70, attempts: 1, solved: true, dryRun } } });
    render(
      <MemoryRouter>
        <ContestLeaderboard data={{ problems: [{ slug: 'p', points: 100 }], rows: [row('u1', { state: 'partial', pct: 70 }), row('u2', { state: 'full', pct: 85 })] }} />
      </MemoryRouter>,
    );
    const marks = screen.getAllByTestId('dry-run-mark');
    expect(marks[0]).toHaveClass('bg-amber-400');
    expect(marks[0]).toHaveAttribute('title', 'Partially submitted (70%)');
    expect(marks[1]).toHaveClass('bg-emerald-400');
  });
});

describe('Run and Submit during a Dry Run', () => {
  const problem = { slug: 'double', samples: [{ input: '2\n', output: '4\n' }], starterCode: {} };
  it('are disabled with a short reason, and enabled again afterwards', () => {
    const { rerender } = render(<Workspace problem={problem} lockedReason="Locked during your Dry Run" />);
    expect(screen.getByTestId('run-locked')).toHaveTextContent('Locked during your Dry Run');
    for (const name of ['Run', 'Submit', /Samples/]) expect(screen.getByRole('button', { name })).toBeDisabled();
    rerender(<Workspace problem={problem} />);
    expect(screen.queryByTestId('run-locked')).toBeNull();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();
  });
});
