import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';

vi.mock('../src/lib/api', () => ({ api: { reportViolation: vi.fn() } }));
const { api } = await import('../src/lib/api');
const { useProctor, useClipboardBlock } = await import('../src/hooks/useProctor');

// --- fake Fullscreen API (jsdom has none)
let fsElement = null;
beforeEach(() => {
  fsElement = null;
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fsElement });
  document.documentElement.requestFullscreen = vi.fn(async () => {
    fsElement = document.documentElement;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  document.exitFullscreen = vi.fn(async () => {
    fsElement = null;
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  api.reportViolation.mockReset();
});
afterEach(() => vi.useRealTimers());

const leaveFullscreen = () => act(() => {
  fsElement = null;
  document.dispatchEvent(new Event('fullscreenchange'));
});
const hideTab = () => act(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
});

let hook;
function Probe(props) {
  hook = useProctor({ slug: 'c1', maxWarnings: 3, ...props });
  return (
    <div>
      <span data-testid="full">{String(hook.full)}</span>
      <span data-testid="warnings">{hook.warnings}</span>
      <textarea data-testid="box" onPaste={props.onInnerPaste} />
    </div>
  );
}

describe('useProctor', () => {
  it('does nothing when inactive', async () => {
    render(<Probe active={false} />);
    leaveFullscreen();
    hideTab();
    const ev = new Event('paste', { bubbles: true, cancelable: true });
    screen.getByTestId('box').dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(api.reportViolation).not.toHaveBeenCalled();
  });

  it('blocks copy/paste before anything reaches the editor, and logs it (not counted)', async () => {
    api.reportViolation.mockResolvedValue({ warnings: 0, maxWarnings: 3, counted: false, disqualified: false });
    const onInnerPaste = vi.fn();
    const onBlocked = vi.fn();
    render(<Probe active onInnerPaste={onInnerPaste} onBlocked={onBlocked} />);
    for (const type of ['paste', 'copy', 'cut', 'contextmenu', 'drop']) {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      screen.getByTestId('box').dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    }
    expect(onInnerPaste).not.toHaveBeenCalled();
    expect(onBlocked).toHaveBeenCalledTimes(1); // toast is throttled
    expect(api.reportViolation).toHaveBeenCalledWith('c1', 'copy_paste', undefined);
  });

  it('only counts once armed (after entering full screen), then reports leaving it', async () => {
    api.reportViolation.mockResolvedValue({ warnings: 1, maxWarnings: 3, counted: true, disqualified: false });
    const onWarning = vi.fn();
    render(<Probe active onWarning={onWarning} />);
    hideTab(); // not armed yet
    expect(api.reportViolation).not.toHaveBeenCalled();

    await act(() => hook.start());
    expect(document.documentElement.requestFullscreen).toHaveBeenCalled();
    expect(screen.getByTestId('full').textContent).toBe('true');

    leaveFullscreen();
    await act(async () => {});
    expect(api.reportViolation).toHaveBeenCalledWith('c1', 'fullscreen_exit', undefined);
    expect(onWarning).toHaveBeenCalledWith({ type: 'fullscreen_exit', warnings: 1, maxWarnings: 3 });
    expect(screen.getByTestId('warnings').textContent).toBe('1');
    expect(screen.getByTestId('full').textContent).toBe('false');
  });

  it('merges a burst of events (Esc = fullscreenchange + visibilitychange) into one report', async () => {
    api.reportViolation.mockResolvedValue({ warnings: 1, maxWarnings: 3, counted: true, disqualified: false });
    render(<Probe active />);
    await act(() => hook.start());
    leaveFullscreen();
    hideTab();
    await act(async () => {});
    expect(api.reportViolation).toHaveBeenCalledTimes(1);
  });

  it('on disqualification: leaves full screen and calls onDisqualified', async () => {
    api.reportViolation.mockResolvedValue({ warnings: 3, maxWarnings: 3, counted: true, disqualified: true });
    const onDisqualified = vi.fn();
    render(<Probe active initialWarnings={2} onDisqualified={onDisqualified} />);
    expect(screen.getByTestId('warnings').textContent).toBe('2');
    await act(() => hook.start());
    hideTab();
    await act(async () => {});
    expect(onDisqualified).toHaveBeenCalled();
    expect(hook.disqualified).toBe(true);
    expect(document.exitFullscreen).toHaveBeenCalled();
  });
});

describe('useClipboardBlock (every running contest, proctored or not)', () => {
  function Box({ active, onBlocked, onInnerPaste }) {
    useClipboardBlock(active, onBlocked);
    return <textarea data-testid="cbox" onPaste={onInnerPaste} />;
  }
  const fire = (type) => {
    const ev = new Event(type, { bubbles: true, cancelable: true });
    screen.getByTestId('cbox').dispatchEvent(ev);
    return ev;
  };

  it('blocks copy, cut, paste and right-click without reporting a violation', () => {
    const onBlocked = vi.fn();
    const inner = vi.fn();
    render(<Box active onBlocked={onBlocked} onInnerPaste={inner} />);
    for (const t of ['paste', 'copy', 'cut', 'contextmenu']) expect(fire(t).defaultPrevented).toBe(true);
    expect(inner).not.toHaveBeenCalled();
    expect(onBlocked).toHaveBeenCalledTimes(1); // throttled
    expect(api.reportViolation).not.toHaveBeenCalled();
  });

  it('allows everything when inactive (host, or contest not running)', () => {
    const onBlocked = vi.fn();
    render(<Box active={false} onBlocked={onBlocked} />);
    expect(fire('paste').defaultPrevented).toBe(false);
    expect(onBlocked).not.toHaveBeenCalled();
  });
});
