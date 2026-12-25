import { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { api } from '../lib/api';
import { drafts } from '../lib/drafts';
import { useToast } from '../context/ToastContext';
import ResultPanel from './ResultPanel';
import { useResizableHeight } from './SplitPane';
import { play } from '../lib/sound';
import { EDITOR_THEME, defineEditorTheme } from '../lib/editorTheme';
import { Play } from 'lucide-react';

// C++ is the preferred/default language
const FALLBACK_LANGS = [
  { id: 'cpp', name: 'C++17 (g++)', monaco: 'cpp' },
  { id: 'python', name: 'Python 3', monaco: 'python' },
  { id: 'java', name: 'Java 21', monaco: 'java' },
  { id: 'javascript', name: 'JavaScript (Node.js)', monaco: 'javascript' },
];
let languagesCache = null;

/**
 * Editor + Run/Submit + results. Used by Practice and Battle.
 * - scope: 'practice' or a roomId (keeps drafts separate per battle)
 * - roomId: sent with submissions during a battle
 * - disabled: lock the editor (e.g. after the battle ends)
 * - lockedReason: lock only Run and Submit, with a short reason shown (e.g. during a contest Dry Run)
 */
const FONT_KEY = 'cb_font';
const readFont = () => {
  try {
    return Number(localStorage.getItem(FONT_KEY)) || 14;
  } catch {
    return 14;
  }
};

export default function Workspace({ problem, scope = 'practice', roomId, contestSlug, assessmentToken, points, disabled, lockedReason, noClipboard, onSubmitted, loadRequest }) {
  const noClipboardRef = useRef(noClipboard);
  noClipboardRef.current = noClipboard;
  const toast = useToast();
  const [languages, setLanguages] = useState(languagesCache ?? FALLBACK_LANGS);
  const [language, setLanguage] = useState(() => drafts.lastLanguage.get() ?? 'cpp'); // C++ first; your last pick is remembered
  const [code, setCode] = useState('');
  const [input, setInput] = useState(problem.samples[0]?.input ?? '');
  const [tab, setTab] = useState('result');
  const [busy, setBusy] = useState(null); // 'run' | 'submit' | null
  const [result, setResult] = useState(null);
  const [fontSize, setFontSize] = useState(readFont);
  const { height: consoleHeight, handleProps } = useResizableHeight('cb_console_h', 224);
  const changeFont = (d) =>
    setFontSize((f) => {
      const next = Math.min(24, Math.max(11, f + d));
      try {
        localStorage.setItem(FONT_KEY, String(next));
      } catch {
        /* ignore */
      }
      return next;
    });

  // "Load this code" from the submissions history
  useEffect(() => {
    if (!loadRequest) return;
    if (loadRequest.language && loadRequest.language !== language) setLanguage(loadRequest.language);
    // wait for the language switch to load its draft, then overwrite with the requested code
    const id = setTimeout(() => {
      setCode(loadRequest.code);
      drafts.save(scope, problem.slug, loadRequest.language ?? language, loadRequest.code);
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadRequest]);
  const saveTimer = useRef();

  useEffect(() => {
    if (languagesCache) return;
    api.languages().then(({ languages }) => {
      languagesCache = languages;
      setLanguages(languages);
    }).catch(() => {});
  }, []);

  // Load the draft (or the starter code) whenever the problem or language changes
  useEffect(() => {
    const saved = drafts.load(scope, problem.slug, language);
    setCode(saved ?? problem.starterCode?.[language] ?? '');
  }, [scope, problem.slug, language, problem.starterCode]);

  const onChange = (value = '') => {
    setCode(value);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => drafts.save(scope, problem.slug, language, value), 400);
  };
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const changeLanguage = (l) => {
    drafts.save(scope, problem.slug, language, code);
    drafts.lastLanguage.set(l);
    setLanguage(l);
  };

  const resetCode = () => {
    if (!confirm('Reset to starter code? Your draft for this language will be lost.')) return;
    drafts.clear(scope, problem.slug, language);
    setCode(problem.starterCode?.[language] ?? '');
  };

  const flushDraft = useCallback(() => {
    clearTimeout(saveTimer.current);
    drafts.save(scope, problem.slug, language, code);
  }, [scope, problem.slug, language, code]);

  // Save on tab close / refresh too
  useEffect(() => {
    window.addEventListener('beforeunload', flushDraft);
    return () => window.removeEventListener('beforeunload', flushDraft);
  }, [flushDraft]);

  const run = useCallback(async () => {
    flushDraft();
    setBusy('run');
    setTab('result');
    try {
      const res = await api.run({ language, code, input });
      setResult({ kind: 'run', ...res });
    } catch (err) {
      setResult({ kind: 'error', message: err.message });
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }, [language, code, input, toast, flushDraft]);

  const runSamples = useCallback(async () => {
    flushDraft();
    setBusy('samples');
    setTab('result');
    try {
      const res = await api.runSamples({ problemSlug: problem.slug, language, code });
      setResult({ kind: 'samples', ...res });
      if (!res.compileError) {
        if (res.passed === res.total) toast.success(`All ${res.total} samples pass. Ready to submit?`);
        play(res.passed === res.total ? 'pass' : 'fail');
      }
    } catch (err) {
      setResult({ kind: 'error', message: err.message });
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }, [problem.slug, language, code, toast, flushDraft]);

  const submit = useCallback(async () => {
    flushDraft();
    setBusy('submit');
    setTab('result');
    try {
      const { submission } = await api.submit({ problemSlug: problem.slug, language, code, roomId, contestSlug, assessmentToken });
      setResult({ kind: 'submit', ...submission });
      if (submission.verdict === 'AC') toast.success('Accepted! All tests passed.');
      if (!roomId) play(submission.verdict === 'AC' ? 'pass' : 'fail'); // in battles the result modal plays instead
      else if (submission.verdict !== 'AC') play('fail');
      onSubmitted?.(submission);
    } catch (err) {
      setResult({ kind: 'error', message: err.message });
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }, [problem.slug, language, code, roomId, contestSlug, assessmentToken, toast, onSubmitted, flushDraft]);

  // Ctrl/Cmd+Enter = run, Ctrl/Cmd+Shift+Enter = submit
  const handleMount = (editor, monaco) => {
    // Proctored contests (Day 6): belt and braces on top of the window-level clipboard block
    editor.onKeyDown((e) => {
      if (!noClipboardRef.current) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.keyCode;
      if ((mod && (k === monaco.KeyCode.KeyC || k === monaco.KeyCode.KeyV || k === monaco.KeyCode.KeyX)) || (e.shiftKey && k === monaco.KeyCode.Insert)) {
        e.preventDefault();
        e.stopPropagation();
      }
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => document.getElementById('cb-run')?.click());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () =>
      document.getElementById('cb-submit')?.click(),
    );
  };

  const monacoLang = languages.find((l) => l.id === language)?.monaco ?? language;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
        <select className="input w-auto py-1" value={language} onChange={(e) => changeLanguage(e.target.value)} disabled={disabled}>
          {languages.map((l) => (
            <option key={l.id} value={l.id}>{l.name}</option>
          ))}
        </select>
        <button className="text-xs text-zinc-500 hover:text-zinc-300" onClick={resetCode} disabled={disabled}>
          Reset
        </button>
        <span className="ml-1 hidden items-center gap-0.5 rounded-md border border-zinc-800 text-xs text-zinc-400 sm:flex" role="group" aria-label="Font size">
          <button className="px-1.5 py-1 hover:text-white" onClick={() => changeFont(-1)} aria-label="Smaller font">A−</button>
          <span className="w-6 text-center font-mono">{fontSize}</span>
          <button className="px-1.5 py-1 hover:text-white" onClick={() => changeFont(1)} aria-label="Larger font">A+</button>
        </span>
        <div className="ml-auto flex items-center gap-2">
          {lockedReason && <span className="hidden text-xs text-amber-300 md:inline" data-testid="run-locked">{lockedReason}</span>}
          {problem.samples?.length > 0 && (
            <button className="btn-secondary py-1.5" onClick={runSamples} disabled={!!busy || disabled || !!lockedReason} title="Run your code on every example and compare">
              {busy === 'samples' ? 'Testing…' : <><Play size={13} className="fill-current" /> Samples ({problem.samples.length})</>}
            </button>
          )}
          <button id="cb-run" className="btn-secondary py-1.5" onClick={run} disabled={!!busy || disabled || !!lockedReason} title="Run with custom input · Ctrl/⌘ + Enter">
            {busy === 'run' ? 'Running…' : 'Run'}
          </button>
          <button id="cb-submit" className="btn-primary py-1.5" onClick={submit} disabled={!!busy || disabled || !!lockedReason} title="Ctrl/⌘ + Shift + Enter">
            {busy === 'submit' ? 'Judging…' : 'Submit'}
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1">
        <Editor
          theme={EDITOR_THEME} beforeMount={defineEditorTheme}
          language={monacoLang}
          value={code}
          onChange={onChange}
          onMount={handleMount}
          options={{
            fontSize,
            smoothScrolling: true,
            cursorSmoothCaretAnimation: 'on',
            bracketPairColorization: { enabled: true },
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            readOnly: disabled,
            tabSize: 4,
            automaticLayout: true,
            contextmenu: !noClipboard,
            dragAndDrop: !noClipboard,
            dropIntoEditor: { enabled: !noClipboard },
          }}
        />
      </div>

      <div
        {...handleProps}
        className="h-1.5 shrink-0 cursor-row-resize border-t border-zinc-800 bg-zinc-900 transition-colors hover:bg-emerald-500/60"
      />
      <div className="shrink-0" style={{ height: consoleHeight }}>
        <div className="flex gap-1 border-b border-zinc-800 px-2 pt-1 text-xs">
          {['result', 'input'].map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-t px-3 py-1.5 capitalize ${tab === t ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              {t === 'input' ? 'Custom input' : 'Result'}
            </button>
          ))}
        </div>
        <div className="h-[calc(100%-2rem)] overflow-auto">
          {tab === 'input' ? (
            <textarea
              className="h-full w-full resize-none bg-transparent p-3 font-mono text-xs outline-none"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="stdin for Run"
              spellCheck={false}
            />
          ) : (
            <ResultPanel result={result} busy={busy === 'submit' || busy === 'samples'} points={points} />
          )}
        </div>
      </div>
    </div>
  );
}
