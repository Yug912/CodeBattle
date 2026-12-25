import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

// Monaco doesn't run in jsdom: a textarea stands in for it
vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange, language }) => (
    <textarea data-testid="monaco" data-language={language} value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
const toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
vi.mock('../src/context/ToastContext', () => ({ useToast: () => toast }));
vi.mock('../src/lib/api', () => ({ api: { generateTests: vi.fn() } }));

const { api } = await import('../src/lib/api');
const { default: ChallengeEditor } = await import('../src/pages/ChallengeEditor');
const { generatorTemplate } = await import('../src/lib/generatorTemplates');

const renderEditor = () =>
  render(
    <MemoryRouter initialEntries={['/challenges/new']}>
      <Routes>
        <Route path="/challenges/new" element={<ChallengeEditor />} />
      </Routes>
    </MemoryRouter>,
  );

describe('Generate tests (generator + accepted solution)', () => {
  it('needs an accepted solution, then generates tests and replaces the hidden tests', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));

    // C++ first: the generator starts from the C++ array template
    const [genEditor, refEditor] = screen.getAllByTestId('monaco');
    expect(genEditor).toHaveValue(generatorTemplate('array', 'cpp'));

    // no accepted solution yet → warn, don't call the API
    await user.click(screen.getByRole('button', { name: /^generate 10 tests$/i }));
    expect(toast.warning).toHaveBeenCalledWith(expect.stringMatching(/accepted solution/));
    expect(api.generateTests).not.toHaveBeenCalled();

    fireEvent.change(refEditor, { target: { value: 'int main(){}' } });
    fireEvent.change(screen.getByLabelText('Number of tests to generate'), { target: { value: '3' } });
    api.generateTests.mockResolvedValue({
      tests: [
        { n: 1, input: '1\n5\n', output: '5\n', timeMs: 3 },
        { n: 2, input: '2\n1 2\n', output: '3\n', timeMs: 4 },
      ],
      skipped: [{ n: 3, reason: 'generator crashed' }],
      duplicates: 1,
      maxTimeMs: 4,
    });
    await user.click(screen.getByRole('button', { name: /^generate 3 tests$/i }));

    expect(api.generateTests).toHaveBeenCalledWith(
      expect.objectContaining({
        solution: { language: 'cpp', code: 'int main(){}' },
        generator: { language: 'cpp', code: generatorTemplate('array', 'cpp') },
        count: 3,
        samples: [], // the empty sample row isn't sent
      }),
    );
    const box = await screen.findByTestId('generated');
    expect(box).toHaveTextContent('2 tests ready');
    expect(box).toHaveTextContent('1 duplicate dropped');
    expect(box).toHaveTextContent('Test #3 skipped: generator crashed');

    await user.click(screen.getByRole('button', { name: 'Replace hidden tests' }));
    await waitFor(() => expect(screen.getByText('Hidden tests (2/50)')).toBeInTheDocument());
    expect(screen.getByLabelText('Test 2 input')).toHaveValue('2\n1 2\n');
    expect(screen.queryByTestId('generated')).not.toBeInTheDocument();
  });

  it('switching language swaps an untouched template but keeps the author’s own code', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.click(screen.getByRole('button', { name: /generate tests/i }));
    const lang = screen.getByLabelText('Generator language');

    await user.selectOptions(lang, 'python');
    expect(screen.getAllByTestId('monaco')[0]).toHaveValue(generatorTemplate('array', 'python'));

    await user.selectOptions(screen.getByLabelText('Generator template'), 'string');
    expect(screen.getAllByTestId('monaco')[0]).toHaveValue(generatorTemplate('string', 'python'));

    fireEvent.change(screen.getAllByTestId('monaco')[0], { target: { value: 'print(7)' } });
    await user.selectOptions(lang, 'cpp');
    expect(screen.getAllByTestId('monaco')[0]).toHaveValue('print(7)');
  });
});
