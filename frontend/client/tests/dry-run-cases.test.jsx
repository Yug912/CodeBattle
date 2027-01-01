import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DryRunCases from '../src/components/DryRunCases';
import ResultPanel from '../src/components/ResultPanel';

const settings = { enabled: true, codeShare: 80, timerSec: 90, wrongRule: 'one_attempt' };

describe('Dry Run cases under the examples', () => {
  it('shows 2 locked, blurred cases with their weight before all tests pass, and never the real inputs', () => {
    render(<DryRunCases settings={settings} points={100} unlocked={false} attempt={null} onGo={() => {}} />);
    for (const n of [1, 2]) {
      const card = screen.getByTestId(`dry-run-case-${n}`);
      expect(card).toHaveTextContent(`Dry Run case ${n}`);
      expect(card).toHaveTextContent('10% · 10 pts');
      expect(card).toHaveTextContent('Locked until all tests pass');
      expect(card.querySelector('[aria-hidden="true"]').className).toMatch(/blur/);
    }
    expect(screen.getByTestId('dry-run-cases')).toHaveTextContent('Passing every test gives 80% of the points');
  });

  it('once unlocked, "go to the Dry Run" takes the user there; answered cases show their result', async () => {
    const onGo = vi.fn();
    const { rerender } = render(<DryRunCases settings={settings} points={200} unlocked attempt={null} onGo={onGo} />);
    expect(screen.getByTestId('dry-run-case-1')).toHaveTextContent('10% · 20 pts');
    await userEvent.click(screen.getAllByRole('button', { name: /go to the Dry Run/ })[0]);
    expect(onGo).toHaveBeenCalled();
    rerender(<DryRunCases settings={settings} points={200} unlocked attempt={{ status: 'running', slots: [{ state: 'correct' }, { state: 'pending' }] }} onGo={onGo} />);
    expect(screen.getByTestId('dry-run-case-1')).toHaveTextContent('Solved');
    expect(screen.getByTestId('dry-run-case-2')).toHaveTextContent('Answer it in the Dry Run');
  });

  it('shows nothing when the contest has no Dry Run', () => {
    const { container } = render(<DryRunCases settings={{ enabled: false }} points={100} onGo={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Submit result in a Dry Run contest', () => {
  const ac = { kind: 'submit', verdict: 'AC', passed: 12, total: 12, score: 80, timeMs: 40 };
  it('says "Partially submitted", the points earned, and links to the Dry Run', async () => {
    const onGo = vi.fn();
    render(<ResultPanel result={ac} points={100} dryRun={{ codeShare: 80, onGo }} />);
    const box = screen.getByTestId('dry-run-partial-result');
    expect(box).toHaveTextContent('Partially submitted');
    expect(box).toHaveTextContent('You earned 80 / 100 pts (80%). The remaining 20% comes from the Dry Run.');
    await userEvent.click(screen.getByRole('button', { name: 'Go to the Dry Run →' }));
    expect(onGo).toHaveBeenCalled();
  });
  it('is not shown without a Dry Run, or when not all tests pass', () => {
    const { rerender } = render(<ResultPanel result={ac} points={100} />);
    expect(screen.queryByTestId('dry-run-partial-result')).not.toBeInTheDocument();
    rerender(<ResultPanel result={{ ...ac, verdict: 'WA', passed: 5, score: 33 }} points={100} dryRun={{ codeShare: 80, onGo: () => {} }} />);
    expect(screen.queryByTestId('dry-run-partial-result')).not.toBeInTheDocument();
  });
});
