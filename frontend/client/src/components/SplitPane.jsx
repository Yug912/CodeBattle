import { useCallback, useEffect, useRef, useState } from 'react';

const read = (key, fallback) => {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
};

/**
 * Draggable split view (interactive UI). Side-by-side on large screens, stacked on small ones.
 * The ratio is remembered per `storageKey`. Double-click the divider to reset it.
 */
export function SplitPane({ left, right, storageKey = 'cb_split', initial = 0.45, min = 0.25, max = 0.75, className = '' }) {
  const box = useRef(null);
  const [ratio, setRatio] = useState(() => read(storageKey, initial));
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(ratio));
    } catch {
      /* ignore */
    }
  }, [ratio, storageKey]);

  const onPointerDown = (e) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = useCallback(
    (e) => {
      if (!dragging || !box.current) return;
      const rect = box.current.getBoundingClientRect();
      setRatio(Math.min(max, Math.max(min, (e.clientX - rect.left) / rect.width)));
    },
    [dragging, min, max],
  );
  const onKey = (e) => {
    if (e.key === 'ArrowLeft') setRatio((r) => Math.max(min, r - 0.02));
    if (e.key === 'ArrowRight') setRatio((r) => Math.min(max, r + 0.02));
  };

  return (
    <div
      ref={box}
      className={`flex min-h-0 flex-col lg:flex-row ${dragging ? 'cursor-col-resize select-none' : ''} ${className}`}
      style={{ '--split': `${ratio * 100}%` }}
    >
      <div className="min-h-0 min-w-0 lg:w-[var(--split)] lg:shrink-0">{left}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={Math.round(ratio * 100)}
        tabIndex={0}
        title="Drag to resize · double-click to reset"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => setDragging(false)}
        onDoubleClick={() => setRatio(initial)}
        onKeyDown={onKey}
        className={`group relative hidden w-1.5 shrink-0 cursor-col-resize bg-zinc-800 transition-colors hover:bg-emerald-500/60 focus:bg-emerald-500/60 focus:outline-none lg:block ${dragging ? 'bg-emerald-500' : ''}`}
      >
        <span className="absolute left-1/2 top-1/2 h-8 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded bg-zinc-500 group-hover:bg-white" />
      </div>
      <div className="min-h-0 min-w-0 flex-1">{right}</div>
    </div>
  );
}

/** Vertical drag handle that resizes the element below it (used for the console under the editor). */
export function useResizableHeight(storageKey, initial = 224, min = 120, max = 600) {
  const [height, setHeight] = useState(() => read(storageKey, initial));
  const start = useRef(null);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(height));
    } catch {
      /* ignore */
    }
  }, [height, storageKey]);
  const handleProps = {
    role: 'separator',
    'aria-orientation': 'horizontal',
    title: 'Drag to resize the console',
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      start.current = { y: e.clientY, h: height };
    },
    onPointerMove: (e) => {
      if (!start.current) return;
      setHeight(Math.min(max, Math.max(min, start.current.h + (start.current.y - e.clientY))));
    },
    onPointerUp: () => (start.current = null),
    onDoubleClick: () => setHeight(initial),
  };
  return { height, handleProps };
}
