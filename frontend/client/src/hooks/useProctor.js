import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

export const fullscreenSupported = () => typeof document !== 'undefined' && !!document.fullscreenEnabled;
export const isFullscreen = () => !!document.fullscreenElement;
export const enterFullscreen = () => document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
export const exitFullscreen = () => (document.fullscreenElement ? document.exitFullscreen?.().catch(() => {}) : undefined);

const CLIPBOARD_EVENTS = ['copy', 'cut', 'paste', 'contextmenu', 'dragstart', 'drop'];
const MERGE_MS = 2000; // Esc fires fullscreenchange + blur + visibilitychange together: report once

/**
 * While `active`, block copy / cut / paste / right-click / drag-and-drop everywhere on the page.
 * `onBlocked(type)` is called at most once every 3 s so the user isn't spammed.
 * Used by proctoring, and on its own by every running contest (proctored or not).
 */
export function useClipboardBlock(active, onBlocked) {
  const cb = useRef(onBlocked);
  cb.current = onBlocked;
  const last = useRef(0);
  useEffect(() => {
    if (!active) return;
    const block = (e) => {
      // capture phase on window: stop the event before Monaco or any input sees it
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
      if (Date.now() - last.current > 3000) {
        last.current = Date.now();
        cb.current?.(e.type);
      }
    };
    CLIPBOARD_EVENTS.forEach((t) => window.addEventListener(t, block, true));
    return () => CLIPBOARD_EVENTS.forEach((t) => window.removeEventListener(t, block, true));
  }, [active]);
}

/**
 * Proctoring for a contest (Day 6). While `active`:
 *  - leaving full screen, hiding the tab, or switching to another window reports a violation
 *  - copy / cut / paste / right-click / drag-and-drop are blocked everywhere (reported, not counted)
 * Warnings only start counting once the user has entered full screen ("armed").
 * The server is the source of truth for warnings and disqualification.
 */
export function useProctor({ slug, active, initialWarnings = 0, maxWarnings = 3, onWarning, onBlocked, onDisqualified, reporter }) {
  // reporter(type, opts) → { warnings, disqualified, counted }. Defaults to the contest endpoint;
  // recruiter assessments pass their own.
  const send = useRef(reporter);
  send.current = reporter ?? ((type, opts) => api.reportViolation(slug, type, opts));
  const [full, setFull] = useState(() => typeof document !== 'undefined' && isFullscreen());
  const [warnings, setWarnings] = useState(initialWarnings);
  const [disqualified, setDisqualified] = useState(false);
  const armed = useRef(false);
  const lastCounted = useRef(0);
  const cb = useRef({ onWarning, onBlocked, onDisqualified });
  cb.current = { onWarning, onBlocked, onDisqualified };

  useEffect(() => setWarnings((w) => Math.max(w, initialWarnings)), [initialWarnings]);

  const report = useCallback(
    async (type, opts) => {
      if (type !== 'copy_paste') {
        if (Date.now() - lastCounted.current < MERGE_MS) return;
        lastCounted.current = Date.now();
      }
      try {
        const r = await send.current(type, opts);
        setWarnings(r.warnings);
        if (r.disqualified) {
          setDisqualified(true);
          armed.current = false;
          exitFullscreen();
          cb.current.onDisqualified?.(r);
        } else if (r.counted) {
          cb.current.onWarning?.({ type, warnings: r.warnings, maxWarnings: r.maxWarnings });
        }
      } catch {
        /* offline: the server-side state will catch up on the next report */
      }
    },
    [slug],
  );

  // ---- leaving full screen / tab / window ----
  useEffect(() => {
    if (!active) return;
    const onFs = () => {
      const now = isFullscreen();
      setFull(now);
      if (now) armed.current = true;
      else if (armed.current) report('fullscreen_exit');
    };
    const onVisibility = () => {
      if (armed.current && document.visibilityState === 'hidden') report('tab_hidden');
    };
    let blurTimer;
    const onBlur = () => {
      if (!armed.current) return;
      // a confirm() dialog or a click into devtools also blurs, so only count if focus doesn't come back quickly
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => !document.hasFocus() && report('window_blur'), 500);
    };
    const onBeforeUnload = (e) => {
      if (!armed.current) return;
      report('page_unload', { keepalive: true });
      e.preventDefault();
      e.returnValue = '';
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('beforeunload', onBeforeUnload);
    setFull(isFullscreen());
    if (isFullscreen()) armed.current = true;
    return () => {
      clearTimeout(blurTimer);
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [active, report]);

  // ---- no copy / paste / right-click / drag-and-drop ----
  useClipboardBlock(active, (type) => {
    cb.current.onBlocked?.(type);
    report('copy_paste');
  });

  const start = useCallback(async () => {
    try {
      await enterFullscreen();
      armed.current = true;
      setFull(true);
    } catch {
      /* the user refused, so the gate stays up */
    }
  }, []);

  return { full, warnings, maxWarnings, disqualified, armed, report, start };
}
