import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, RouterProvider, createMemoryRouter } from 'react-router-dom';
import { useState } from 'react';

vi.mock('@monaco-editor/react', () => ({ default: ({ value, onChange }) => <textarea data-testid="monaco" value={value} onChange={(e) => onChange(e.target.value)} /> }));
const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({
  api: { remixChat: vi.fn(), remixUse: vi.fn(), remixKeepOld: vi.fn(), remixTryAnother: vi.fn(), challenge: vi.fn(), hostCheck: vi.fn() },
}));
const { api } = await import('../src/lib/api');
const { default: ContestAssistant, ASSISTANT_WARNING } = await import('../src/components/ContestAssistant');
const { default: ChallengeEditor } = await import('../src/pages/ChallengeEditor');

const left = { easy: { ready: 1 }, medium: { ready: 4 }, hard: { ready: 0 } };
const base = (o) => ({
  id: 's1',
  build: { status: 'idle' },
  left,
  chat: [],
  pool: [
    { index: 0, title: 'Q0', difficulty: 'easy', state: 'in_use', problemSlug: 'old-one' },
    { index: 1, title: 'Q1', difficulty: 'easy', state: 'offered', problemSlug: 'new-one', replaces: 'old-one' },
  ],
  ...o,
});
const problems = [{ slug: 'old-one', title: 'Old One', difficulty: 'easy' }];

function Harness({ initial, onUse = vi.fn(), locked = false }) {
  const [s, setS] = useState(initial);
  return (
    <MemoryRouter>
      <ContestAssistant session={s} onSession={setS} problems={problems} onUse={onUse} locked={locked} />
    </MemoryRouter>
  );
}

describe('Contest Assistant', () => {
  beforeEach(() => vi.clearAllMocks());

  it('always shows the warning and the real counts from the server', () => {
    render(<Harness initial={base()} />);
    expect(screen.getByTestId('assistant-warning')).toHaveTextContent(ASSISTANT_WARNING);
    expect(ASSISTANT_WARNING).toBe('This assistant is here to help and can make mistakes. Please check every problem before your contest starts.');
    expect(screen.getByTestId('assistant-left')).toHaveTextContent('Left: 1 easy · 4 medium · 0 hard');
  });

  it('sends the message with the contest problems, and shows the server reply', async () => {
    const user = userEvent.setup();
    render(<Harness initial={base()} />);
    api.remixChat.mockResolvedValue({ session: base({ chat: [{ role: 'host', text: 'what is left?' }, { role: 'assistant', kind: 'info', text: 'Left to use: 1 easy, 4 medium and 0 hard.' }] }) });
    await user.type(screen.getByLabelText('Message to the Contest Assistant'), 'what is left?');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(api.remixChat).toHaveBeenCalledWith('s1', 'what is left?', ['old-one']);
    expect(await screen.findByText('Left to use: 1 easy, 4 medium and 0 hard.')).toBeInTheDocument();
    expect(screen.getByLabelText('Message to the Contest Assistant')).toHaveValue('');
  });

  it('keeps the old problem until "Use this", then swaps once; buttons go away', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    const chat = [{ role: 'assistant', kind: 'preview', item: 1, text: 'Here’s a replacement for “Old One”.' }];
    render(<Harness initial={base({ chat })} onUse={onUse} />);
    expect(screen.getByRole('link', { name: 'Open ↗' })).toHaveAttribute('href', '/challenges/new-one/edit');

    let resolve;
    api.remixUse.mockReturnValue(new Promise((r) => (resolve = r)));
    const use = screen.getByRole('button', { name: 'Use this' });
    await user.click(use);
    expect(use).toBeDisabled(); // no second click while the first is on its way
    resolve({
      add: { slug: 'new-one', title: 'New One', difficulty: 'easy' },
      remove: 'old-one',
      session: base({ chat, pool: [{ index: 0, state: 'rejected', problemSlug: 'old-one' }, { index: 1, state: 'in_use', problemSlug: 'new-one' }] }),
    });
    await waitFor(() => expect(onUse).toHaveBeenCalledTimes(1));
    expect(onUse).toHaveBeenCalledWith({ add: { slug: 'new-one', title: 'New One', difficulty: 'easy' }, remove: 'old-one' });
    expect(api.remixUse).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Use this' })).not.toBeInTheDocument());
  });

  it('can keep the old one or try another', async () => {
    const user = userEvent.setup();
    const chat = [{ role: 'assistant', kind: 'preview', item: 1, text: 'preview' }];
    render(<Harness initial={base({ chat })} />);
    api.remixTryAnother.mockResolvedValue({ session: base({ chat }) });
    await user.click(screen.getByRole('button', { name: 'Try another' }));
    expect(api.remixTryAnother).toHaveBeenCalledWith('s1', 1);
    api.remixKeepOld.mockResolvedValue({ session: base({ chat, pool: [{ index: 0, state: 'in_use' }, { index: 1, state: 'rejected', problemSlug: 'new-one' }] }) });
    await user.click(screen.getByRole('button', { name: 'Keep the old one' }));
    expect(api.remixKeepOld).toHaveBeenCalledWith('s1', 1);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Keep the old one' })).not.toBeInTheDocument());
  });

  it('is read-only once the contest has started', () => {
    render(<Harness initial={base({ chat: [{ role: 'assistant', kind: 'preview', item: 1, text: 'preview' }] })} locked />);
    expect(screen.getByLabelText('Message to the Contest Assistant')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Use this' })).toBeDisabled();
  });
});

describe('Host checking in the challenge editor', () => {
  beforeEach(() => vi.clearAllMocks());

  const challenge = (o) => ({
    slug: 'lantern-row', title: 'Lantern Row', difficulty: 'easy', tags: ['math'], description: 'Print twice the number.', inputFormat: 'x', outputFormat: 'y', constraints: '',
    samples: [{ input: '3\n', output: '6\n', explanation: '' }], hiddenTests: [{ input: '1\n', output: '2\n' }], timeLimitMs: 2000, memoryLimitMb: 256, visibility: 'unlisted',
    referenceSolution: { language: 'python', code: 'print(int(input())*2)' }, generator: null,
    remixedFrom: { site: 'leetcode', url: 'https://leetcode.com/problems/x/', title: 'Original X', contest: 'weekly-contest-400' },
    aiChecks: { compiles: true, originalExamples: { passed: 2, total: 2 }, bruteAgreement: { inputs: 30 }, singleAnswer: true, tests: 12, slowestMs: 20, timeLimitMs: 2000, attempts: 1 },
    hostCheck: null,
    ...o,
  });
  const renderEditor = () =>
    render(
      // a data router: the editor uses useBlocker to ask about drafts before leaving
      <RouterProvider router={createMemoryRouter([{ path: '/challenges/:slug/edit', element: <ChallengeEditor /> }], { initialEntries: ['/challenges/lantern-row/edit'] })} />,
    );

  it('starts yellow with the real checks, and turns green after "I’ve checked this"', async () => {
    const user = userEvent.setup();
    api.challenge.mockResolvedValue({ challenge: challenge() });
    renderEditor();
    const box = await screen.findByTestId('ai-review');
    expect(screen.getByTestId('ai-label')).toHaveTextContent('AI-made: not checked by you yet');
    expect(box).toHaveTextContent('Agrees with a separately written brute-force solution on 30 small inputs');
    expect(box).toHaveTextContent('Made from “Original X” ↗ (weekly-contest-400). Only you see this.');

    api.hostCheck.mockResolvedValue({ challenge: challenge({ hostCheck: { by: 'u1', at: '2026-12-25T10:00:00.000Z' } }) });
    await user.click(screen.getByRole('button', { name: 'I’ve checked this' }));
    expect(api.hostCheck).toHaveBeenCalledWith('lantern-row');
    await waitFor(() => expect(screen.getByTestId('ai-label')).toHaveTextContent('Checked by host'));
    expect(box).toHaveTextContent(/Saving a change to the statement, samples, tests, limits or solution resets it/);
    expect(screen.queryByRole('button', { name: 'I’ve checked this' })).not.toBeInTheDocument();
  });

  it('shows nothing extra for a problem a person wrote', async () => {
    api.challenge.mockResolvedValue({ challenge: challenge({ aiChecks: null, remixedFrom: null }) });
    renderEditor();
    await screen.findByDisplayValue('Lantern Row');
    expect(screen.queryByTestId('ai-review')).not.toBeInTheDocument();
    fireEvent.click(document.body);
  });
});
