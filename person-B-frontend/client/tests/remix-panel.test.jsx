import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({ api: { planRemix: vi.fn(), remixContests: vi.fn(), challenge: vi.fn() } }));
vi.mock('../src/lib/testZip', () => ({
  writeTestZip: vi.fn(async () => 'zip-one'),
  writeMultiTestZip: vi.fn(async () => 'zip-all'),
  downloadBlob: vi.fn(),
  slugName: (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
}));
const { api } = await import('../src/lib/api');
const zipLib = await import('../src/lib/testZip');
const { default: RemixPanel } = await import('../src/components/RemixPanel');

const lc = (slug, title, difficulty) => ({ site: 'leetcode', ref: { titleSlug: slug }, title, difficulty, contest: 'weekly-contest-400', url: `https://leetcode.com/problems/${slug}/` });
const cf = (index, difficulty) => ({ site: 'codeforces', ref: { contestId: 2000, index }, title: `2000${index}. Task`, difficulty, contest: 'Codeforces 2000', url: `https://codeforces.com/contest/2000/problem/${index}`, needsStatement: true });
const problems = [
  { slug: 'lantern-row-ab12', title: 'Lantern Row', difficulty: 'easy', tests: 12, from: { title: 'Minimum Chairs', contest: 'weekly-contest-400' } },
  { slug: 'river-tolls-cd34', title: 'River Tolls', difficulty: 'hard', tests: 11, from: { title: 'Closest OR', contest: 'weekly-contest-401' } },
];

async function openPanel(room = 10) {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(<MemoryRouter><RemixPanel room={room} onAdd={onAdd} /></MemoryRouter>);
  await user.click(screen.getByRole('button', { name: /remix contests/i }));
  return { user, onAdd };
}

describe('Remix contests panel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('picks, builds, shows the new problems with their (host-only) source, and offers the tests as ZIPs', async () => {
    const { user, onAdd } = await openPanel();
    const remix = screen.getByRole('button', { name: 'Remix' });
    fireEvent.change(screen.getByLabelText('Contests, one per line'), { target: { value: 'weekly-contest-400' } });
    expect(remix).toBeDisabled(); // needs at least 2

    const picks = [lc('a', 'Minimum Chairs', 'easy'), lc('b', 'Closest OR', 'hard'), lc('c', 'Backup', 'medium')];
    api.planRemix.mockResolvedValue({ picks, poolSize: 8 });
    api.remixContests.mockResolvedValue({ problems, failed: [{ from: { title: 'Q3' }, reason: 'the generated solution does not compile' }], poolSize: 8 });
    fireEvent.change(screen.getByLabelText('Contests, one per line'), { target: { value: 'weekly-contest-400\nSTART150D' } });
    await user.selectOptions(screen.getByLabelText('Number of problems'), '2');
    await user.click(remix);

    expect(api.planRemix).toHaveBeenCalledWith(['weekly-contest-400', 'START150D'], 2);
    expect(api.remixContests).toHaveBeenCalledWith(['weekly-contest-400', 'START150D'], 2, picks, 8); // no Codeforces: straight to building
    const box = await screen.findByTestId('remix-result');
    expect(box).toHaveTextContent('Lantern Row');
    expect(box).toHaveTextContent('from “Minimum Chairs” (weekly-contest-400)');
    expect(box).toHaveTextContent('Skipped “Q3”: the generated solution does not compile (replaced with another question)');
    expect(onAdd).toHaveBeenCalledWith(problems);

    // tests as ZIPs: one problem, then all of them
    api.challenge.mockImplementation(async (slug) => ({ challenge: { title: slug === 'lantern-row-ab12' ? 'Lantern Row' : 'River Tolls', hiddenTests: [{ input: '1\n', output: '2\n' }] } }));
    await user.click(screen.getAllByRole('button', { name: '⬇ tests.zip' })[0]);
    expect(zipLib.writeTestZip).toHaveBeenCalledWith([{ input: '1\n', output: '2\n' }]);
    expect(zipLib.downloadBlob).toHaveBeenCalledWith('zip-one', 'lantern-row-tests.zip');
    await user.click(screen.getByRole('button', { name: /download all tests/i }));
    expect(zipLib.writeMultiTestZip).toHaveBeenCalledWith([{ name: 'Lantern Row', tests: expect.any(Array) }, { name: 'River Tolls', tests: expect.any(Array) }]);
    expect(zipLib.downloadBlob).toHaveBeenLastCalledWith('zip-all', 'remixed-contest-tests.zip');
  });

  it('asks the host to paste the statements of picked Codeforces problems', async () => {
    const { user } = await openPanel();
    const picks = [cf('A', 'easy'), lc('b', 'Closest OR', 'hard'), cf('C', 'medium')];
    api.planRemix.mockResolvedValue({ picks, poolSize: 11 });
    api.remixContests.mockResolvedValue({ problems, failed: [], poolSize: 11 });
    fireEvent.change(screen.getByLabelText('Contests, one per line'), { target: { value: 'cf2000\nweekly-contest-400' } });
    await user.selectOptions(screen.getByLabelText('Number of problems'), '2');
    await user.click(screen.getByRole('button', { name: 'Remix' }));

    const paste = await screen.findByTestId('paste-statements');
    expect(api.remixContests).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: /open on codeforces/i })).toHaveAttribute('href', 'https://codeforces.com/contest/2000/problem/A');
    expect(paste.querySelectorAll('textarea')).toHaveLength(1); // only the picked one (2000C is a backup)
    fireEvent.change(screen.getByLabelText('Statement of 2000A. Task'), { target: { value: 'Given n, print n + 1.' } });
    await user.click(screen.getByRole('button', { name: 'Build the contest problems' }));

    const sent = api.remixContests.mock.calls[0][2];
    expect(sent[0]).toMatchObject({ site: 'codeforces', statement: 'Given n, print n + 1.' });
    expect(sent[2].statement).toBeUndefined();
    expect(await screen.findByTestId('remix-result')).toHaveTextContent('River Tolls');
  });

  it('can only ask for as many problems as the contest has room for', async () => {
    await openPanel(3);
    expect([...screen.getByLabelText('Number of problems').options].map((o) => o.value)).toEqual(['2', '3']);
  });
});
