import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';

// Monaco doesn't run in jsdom: a textarea stands in for it
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange, language }) => (
    <textarea data-testid="monaco" data-language={language} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({ api: { generateTests: vi.fn(), autoTests: vi.fn() } }));

const { api } = await import('../src/lib/api');
const { default: ChallengeEditor } = await import('../src/pages/ChallengeEditor');
const { generatorTemplate } = await import('../src/lib/generatorTemplates');

// a data router: the editor uses useBlocker to ask about drafts before leaving
const renderEditor = () => {
  const router = createMemoryRouter(
    [
      { path: '/challenges/new', element: <ChallengeEditor /> },
      { path: '/challenges', element: <div>My challenges page</div> },
    ],
    { initialEntries: ['/challenges/new'] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe('Generate tests (generator + accepted solution)', () => {
  it('needs an accepted solution, then generates tests and replaces the hidden tests', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));

    // step 1 asks for the accepted code right in the panel; step 2 is the generator (C++ array template)
    const [acceptedEditor, genEditor, refEditor] = screen.getAllByTestId('monaco');
    expect(screen.getByTestId('gen-accepted')).toHaveTextContent('1. Your accepted solution');
    expect(genEditor).toHaveValue(generatorTemplate('array', 'cpp'));

    // no accepted solution yet → warn, don't call the API
    await user.click(screen.getByRole('button', { name: /^generate 10 tests from my generator$/i }));
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/accepted solution/));
    expect(api.generateTests).not.toHaveBeenCalled();

    // pasting into the panel's box fills the Reference solution too (same code)
    fireEvent.change(acceptedEditor, { target: { value: 'int main(){}' } });
    expect(refEditor).toHaveValue('int main(){}');
    fireEvent.change(screen.getByLabelText('Number of tests to generate'), { target: { value: '3' } });
    api.generateTests.mockResolvedValue({
      tests: [
        { n: 1, input: '1\n5\n', output: '5\n', timeMs: 3 },
        { n: 2, input: '2\n1 2\n', output: '3\n', timeMs: 4 },
      ],
      skipped: [{ n: 3, reason: 'generator crashed' }],
      duplicates: 1,
      requested: 3,
      maxTimeMs: 4,
    });
    await user.click(screen.getByRole('button', { name: /^generate 3 tests from my generator$/i }));

    expect(api.generateTests).toHaveBeenCalledWith(
      expect.objectContaining({
        solution: { language: 'cpp', code: 'int main(){}' },
        generator: { language: 'cpp', code: generatorTemplate('array', 'cpp') },
        count: 3,
        samples: [], // the empty sample row isn't sent
      }),
    );
    const box = await screen.findByTestId('generated');
    expect(box).toHaveTextContent('2 of 3 tests ready');
    expect(box).toHaveTextContent('every output checked twice');
    expect(box).toHaveTextContent('1 duplicate dropped');
    expect(box).toHaveTextContent('Input #3 left out: generator crashed');

    await user.click(screen.getByRole('button', { name: 'Replace hidden tests' }));
    await waitFor(() => expect(screen.getByText('Hidden tests (2/50)')).toBeInTheDocument());
    expect(screen.getByLabelText('Test 2 input')).toHaveValue('2\n1 2\n');
    expect(screen.getByTestId('tests-size')).toHaveTextContent('All tests together: 1 KB of 8 MB');
    expect(screen.queryByTestId('generated')).not.toBeInTheDocument();
  });

  it('switching language swaps an untouched template but keeps the author’s own code', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));
    const lang = screen.getByLabelText('Generator language');

    await user.selectOptions(lang, 'python');
    expect(screen.getAllByTestId('monaco')[1]).toHaveValue(generatorTemplate('array', 'python'));

    await user.selectOptions(screen.getByLabelText('Generator template'), 'string');
    expect(screen.getAllByTestId('monaco')[1]).toHaveValue(generatorTemplate('string', 'python'));

    fireEvent.change(screen.getAllByTestId('monaco')[1], { target: { value: 'print(7)' } });
    await user.selectOptions(lang, 'cpp');
    expect(screen.getAllByTestId('monaco')[1]).toHaveValue('print(7)');
  });

  it('offers no tests when the solution crashed, and says how to fix the generator', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));
    fireEvent.change(screen.getAllByTestId('monaco')[0], { target: { value: 'int main(){}' } });
    api.generateTests.mockResolvedValue({
      tests: [],
      skipped: [{ n: 5, reason: 'your solution crashed (0 ms)' }],
      duplicates: 0,
      requested: 10,
      crashed: 1,
      unstable: 0,
      untrusted: true,
      maxTimeMs: 0,
    });
    await user.click(screen.getByRole('button', { name: /^generate 10 tests from my generator$/i }));
    const warn = await screen.findByTestId('untrusted');
    expect(warn).toHaveTextContent('No tests added: your solution crashed on 1 generated input');
    expect(warn).toHaveTextContent('LIMITS');
    expect(screen.queryByRole('button', { name: 'Replace hidden tests' })).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/No tests added/));
  });

  it('every template has a LIMITS block to set', () => {
    for (const lang of ['cpp', 'python', 'java', 'javascript']) {
      expect(generatorTemplate('array', lang)).toMatch(/LIMITS/);
    }
    for (const kind of ['pair', 'string', 'grid', 'tree']) {
      expect(generatorTemplate(kind, 'cpp')).toMatch(/LIMITS/);
      expect(generatorTemplate(kind, 'python')).toMatch(/LIMITS/);
    }
  });

  it('caps the number of tests at 50', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));
    fireEvent.change(screen.getByLabelText('Number of tests to generate'), { target: { value: '100' } });
    expect(screen.getByLabelText('Number of tests to generate')).toHaveValue(50);
    expect(screen.getByRole('button', { name: /^generate 50 tests from my generator$/i })).toBeInTheDocument();
  });

  describe('drafts', () => {
    it('Save draft keeps the form; leaving with changes asks to save or delete; a saved draft can be restored', async () => {
      localStorage.clear();
      const user = userEvent.setup();
      renderEditor();
      const title = () => screen.getByLabelText(/^title/i);
      await user.type(title(), 'Lantern row');
      expect(screen.getByTestId('draft-status')).toHaveTextContent('Unsaved changes');

      // leaving asks first; Stay keeps you here
      await user.click(screen.getByRole('link', { name: 'Cancel' }));
      expect(await screen.findByRole('dialog', { name: 'Unsaved changes' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Stay' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      // Save draft and leave
      await user.click(screen.getByRole('link', { name: 'Cancel' }));
      await user.click(await screen.findByRole('button', { name: 'Save draft and leave' }));
      expect(await screen.findByText('My challenges page')).toBeInTheDocument();
    });

    it('offers the saved draft when you come back, and Restore fills the form', async () => {
      const user = userEvent.setup();
      const { challengeDrafts } = await import('../src/lib/challengeDrafts');
      challengeDrafts.save(undefined, undefined, { ...(await import('../src/pages/ChallengeEditor')).EMPTY_FOR_TESTS, title: 'Lantern row' });
      renderEditor();
      const banner = await screen.findByTestId('draft-found');
      await user.click(within(banner).getByRole('button', { name: 'Restore draft' }));
      expect(screen.getByLabelText(/^title/i)).toHaveValue('Lantern row');
      // nothing changed since the draft: leaving doesn't ask
      await user.click(screen.getByRole('link', { name: 'Cancel' }));
      expect(await screen.findByText('My challenges page')).toBeInTheDocument();
    });

    it('Delete changes and leave removes the draft', async () => {
      const user = userEvent.setup();
      const { challengeDrafts } = await import('../src/lib/challengeDrafts');
      challengeDrafts.save(undefined, undefined, { ...(await import('../src/pages/ChallengeEditor')).EMPTY_FOR_TESTS, title: 'Lantern row' });
      renderEditor();
      await user.click(within(await screen.findByTestId('draft-found')).getByRole('button', { name: 'Restore draft' }));
      await user.type(screen.getByLabelText(/^title/i), ' 2');
      await user.click(screen.getByRole('link', { name: 'Cancel' }));
      await user.click(await screen.findByRole('button', { name: 'Delete changes and leave' }));
      expect(await screen.findByText('My challenges page')).toBeInTheDocument();
      expect(Object.keys(localStorage).filter((k) => k.startsWith('cb_challenge_draft'))).toEqual([]);
    });

    it('the Save draft button saves without leaving', async () => {
      localStorage.clear();
      const user = userEvent.setup();
      renderEditor();
      await user.type(screen.getByLabelText(/^title/i), 'Quick');
      await user.click(screen.getByRole('button', { name: /save draft/i }));
      expect(screen.getByTestId('draft-status')).toHaveTextContent('Draft saved');
      expect(Object.keys(localStorage).some((k) => k.startsWith('cb_challenge_draft'))).toBe(true);
      await user.click(screen.getByRole('link', { name: 'Cancel' }));
      expect(await screen.findByText('My challenges page')).toBeInTheDocument(); // saved: no question
    });
  });

  describe('Generate with AI', () => {
    it('needs the accepted code and a statement, then sends both and keeps the AI generator', async () => {
      const user = userEvent.setup();
      renderEditor();
      await user.click(screen.getByRole('button', { name: /generate tests/i }));
      const aiButton = () => screen.getByRole('button', { name: /^generate 10 tests with ai$/i });

      await user.click(aiButton());
      expect(toast.warning).toHaveBeenLastCalledWith(expect.stringMatching(/accepted solution/));
      fireEvent.change(screen.getAllByTestId('monaco')[0], { target: { value: 'int main(){}' } });
      await user.click(aiButton());
      expect(toast.warning).toHaveBeenLastCalledWith(expect.stringMatching(/statement first/));
      expect(api.autoTests).not.toHaveBeenCalled();

      await user.type(screen.getByLabelText(/^title/i), 'Best streak');
      fireEvent.change(screen.getByLabelText(/^input format/i), { target: { value: 'n, then n integers' } });
      api.autoTests.mockResolvedValue({
        tests: [{ n: 1, input: '1\n5\n', output: '5\n', timeMs: 1 }],
        skipped: [{ n: 2, reason: "input breaks the problem's limits: n = 0" }],
        duplicates: 0, requested: 10, crashed: 0, unstable: 0, rejected: 1, untrusted: false, maxTimeMs: 1, attempts: 1,
        generator: { language: 'cpp', code: '// ai generator' },
        validator: { language: 'cpp', code: '// ai validator' },
      });
      await user.click(aiButton());
      expect(api.autoTests).toHaveBeenCalledWith(expect.objectContaining({
        solution: { language: 'cpp', code: 'int main(){}' },
        statement: expect.objectContaining({ title: 'Best streak', inputFormat: 'n, then n integers' }),
        count: 10,
      }));
      const box = await screen.findByTestId('generated');
      expect(box).toHaveTextContent('1 of 10 tests ready');
      expect(box).toHaveTextContent('every input checked against your limits (1 outside them dropped)');
      expect(box).toHaveTextContent("Input #2 left out: input breaks the problem's limits: n = 0");
      expect(screen.getAllByTestId('monaco')[1]).toHaveValue('// ai generator'); // kept for saving / editing
    });

    it('offers C++20 and C++23 for the accepted code', () => {
      renderEditor();
      fireEvent.click(screen.getByRole('button', { name: /generate tests/i }));
      const opts = [...screen.getByLabelText('Accepted solution language').options].map((o) => o.textContent);
      expect(opts).toEqual(expect.arrayContaining(['C++17', 'C++20', 'C++23']));
    });
  });
});
