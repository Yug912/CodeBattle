import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({
  api: { createRemixSession: vi.fn(), dismissRemix: vi.fn(async () => {}), buildRemix: vi.fn(), setRemixStatement: vi.fn(), retryRemix: vi.fn(), challenge: vi.fn() },
}));
vi.mock('../src/lib/testZip', () => ({
  writeTestZip: vi.fn(async () => 'zip-one'),
  writeMultiTestZip: vi.fn(async () => 'zip-all'),
  downloadBlob: vi.fn(),
  slugName: (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
}));
const { api } = await import('../src/lib/api');
const zipLib = await import('../src/lib/testZip');
const { default: RemixPanel } = await import('../src/components/RemixPanel');

const item = (index, o) => ({ index, site: 'leetcode', title: `Q${index}`, difficulty: 'easy', contest: 'weekly-contest-400', url: `https://leetcode.com/problems/q${index}/`, state: 'unused', ...o });
const session = (o) => ({ id: 's1', count: 2, pool: [], built: {}, build: { status: 'idle' }, chat: [], left: {}, ...o });
const checks = { compiles: true, originalExamples: { passed: 3, total: 3 }, bruteAgreement: { inputs: 32 }, singleAnswer: true, tests: 12, slowestMs: 41, timeLimitMs: 2000, dryRunInputs: 6, attempts: 2 };

function Harness({ initial = null, room = 10 }) {
  const [s, setS] = useState(initial);
  return (
    <MemoryRouter>
      <RemixPanel room={room} session={s} onSession={setS} />
    </MemoryRouter>
  );
}

describe('Remix contests panel (saved sessions)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts a saved session and builds it in the background when nothing needs pasting', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: /remix contests/i }));
    const remix = screen.getByRole('button', { name: 'Remix' });
    fireEvent.change(screen.getByLabelText('Contests, one per line'), { target: { value: 'weekly-contest-400' } });
    expect(remix).toBeDisabled(); // needs at least 2

    const created = session({ pool: [item(0), item(1, { difficulty: 'hard' }), item(2)] });
    api.createRemixSession.mockResolvedValue({ session: created });
    api.buildRemix.mockResolvedValue({
      session: session({ build: { status: 'running' }, pool: [item(0, { state: 'building', step: 'checking against a separate brute force' }), item(1, { state: 'queued', difficulty: 'hard' }), item(2)] }),
    });
    fireEvent.change(screen.getByLabelText('Contests, one per line'), { target: { value: 'weekly-contest-400\nSTART150D' } });
    await user.selectOptions(screen.getByLabelText('Number of problems'), '2');
    await user.click(remix);

    expect(api.createRemixSession).toHaveBeenCalledWith(['weekly-contest-400', 'START150D'], 2, undefined);
    expect(api.buildRemix).toHaveBeenCalledWith('s1');
    const progress = await screen.findByTestId('remix-progress');
    expect(progress).toHaveTextContent('Q0');
    expect(progress).toHaveTextContent('checking against a separate brute force…');
    expect(progress).toHaveTextContent('waiting');
    expect(screen.getByRole('status')).toHaveTextContent(/close this tab and come back/);
  });

  it('shows built problems with the checks the server measured, and their tests as ZIPs', async () => {
    const user = userEvent.setup();
    const s = session({
      pool: [item(0, { state: 'in_use', problemSlug: 'lantern-row' }), item(1, { state: 'in_use', problemSlug: 'river-tolls', difficulty: 'hard' }), item(2, { state: 'failed', reason: 'failed a check twice: wrong answer' })],
      built: { 'lantern-row': { title: 'Lantern Row', difficulty: 'easy', tests: 12, checks }, 'river-tolls': { title: 'River Tolls', difficulty: 'hard', tests: 11, checks: null } },
    });
    render(<Harness initial={s} />);
    const box = screen.getByTestId('remix-result');
    expect(box).toHaveTextContent('Lantern Row');
    expect(box).toHaveTextContent('12 tests · from “Q0” (weekly-contest-400)');
    expect(screen.getByTestId('remix-progress')).toHaveTextContent('skipped: failed a check twice: wrong answer');
    const [c] = screen.getAllByTestId('ai-checks');
    expect(screen.getAllByTestId('ai-checks')).toHaveLength(1);
    expect(c).toHaveTextContent('Gives the original answers on 3 of 3 original examples');
    expect(c).toHaveTextContent('Agrees with a separately written brute-force solution on 32 small inputs');
    expect(c).toHaveTextContent('Passed on the second try');

    api.challenge.mockImplementation(async (slug) => ({ challenge: { title: slug === 'lantern-row' ? 'Lantern Row' : 'River Tolls', hiddenTests: [{ input: '1\n', output: '2\n' }] } }));
    await user.click(screen.getAllByRole('button', { name: '⬇ tests.zip' })[0]);
    expect(zipLib.downloadBlob).toHaveBeenCalledWith('zip-one', 'lantern-row-tests.zip');
    await user.click(screen.getByRole('button', { name: /download all tests/i }));
    expect(zipLib.writeMultiTestZip).toHaveBeenCalledWith([{ name: 'Lantern Row', tests: expect.any(Array) }, { name: 'River Tolls', tests: expect.any(Array) }]);
  });

  it('asks for the statements and examples of picked Codeforces problems before building', async () => {
    const user = userEvent.setup();
    const cf = (index, o) => item(index, { site: 'codeforces', title: `2000${'ABC'[index]}. Task`, url: `https://codeforces.com/contest/2000/problem/${'ABC'[index]}`, needsStatement: true, ...o });
    render(<Harness initial={session({ pool: [cf(0), item(1, { difficulty: 'hard' }), cf(2)] })} />);

    const paste = screen.getByTestId('paste-statements');
    expect(screen.getAllByLabelText(/^Statement of/)).toHaveLength(1); // only the picked one (2000C is a backup)
    expect(paste).toHaveTextContent(/checked against those examples/);
    fireEvent.change(screen.getByLabelText('Statement of 2000A. Task'), { target: { value: 'Given n, print n + 1. The only line has n.' } });
    fireEvent.change(screen.getByLabelText('Example 1 input of 2000A. Task'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Example 1 output of 2000A. Task'), { target: { value: '5' } });
    await user.click(screen.getByRole('button', { name: '+ another example' }));
    fireEvent.change(screen.getByLabelText('Example 2 input of 2000A. Task'), { target: { value: '9' } }); // no output: not sent
    api.setRemixStatement.mockResolvedValue({});
    api.buildRemix.mockResolvedValue({ session: session({ build: { status: 'running' }, pool: [cf(0, { state: 'queued' }), item(1, { state: 'queued' }), cf(2)] }) });
    await user.click(screen.getByRole('button', { name: 'Build the contest problems' }));

    expect(api.setRemixStatement).toHaveBeenCalledWith('s1', 0, 'Given n, print n + 1. The only line has n.', [{ input: '4', output: '5' }]);
    expect(api.buildRemix).toHaveBeenCalledWith('s1');
    expect(await screen.findByTestId('remix-progress')).toBeInTheDocument();
  });

  it('offers a retry for work a server restart interrupted', async () => {
    const user = userEvent.setup();
    render(<Harness initial={session({ build: { status: 'interrupted' }, pool: [item(0, { state: 'interrupted' }), item(1, { state: 'in_use', problemSlug: 'x' })] })} />);
    expect(screen.getByTestId('remix-progress')).toHaveTextContent('interrupted by a server restart');
    api.retryRemix.mockResolvedValue({ session: session({ build: { status: 'running' }, pool: [item(0, { state: 'queued' })] }) });
    await user.click(screen.getByRole('button', { name: /retry the interrupted work/i }));
    expect(api.retryRemix).toHaveBeenCalledWith('s1');
  });

  it('"Start a new remix" dismisses the old one on the server and shows the form again', async () => {
    const user = userEvent.setup();
    render(<Harness initial={session({ pool: [item(0, { state: 'in_use', problemSlug: 'x' })], built: { x: { title: 'X', difficulty: 'easy', tests: 3 } } })} />);
    await user.click(screen.getByRole('button', { name: 'Start a new remix' }));
    expect(api.dismissRemix).toHaveBeenCalledWith('s1');
    expect(screen.getByRole('button', { name: /remix contests/i })).toBeInTheDocument();
  });

  it('can only ask for as many problems as the contest has room for', async () => {
    const user = userEvent.setup();
    render(<Harness room={3} />);
    await user.click(screen.getByRole('button', { name: /remix contests/i }));
    expect([...screen.getByLabelText('Number of problems').options].map((o) => o.value)).toEqual(['2', '3']);
  });
});
