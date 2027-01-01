import { useCallback, useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { api } from '../lib/api';
import { drafts } from '../lib/drafts';
import { useToast } from '../context/ToastContext';
import ResultPanel from './ResultPanel';
import { useResizableHeight } from './SplitPane';
import { play } from '../lib/sound';
import { defineEditorTheme, useEditorTheme } from '../lib/editorTheme';
import { CloudUpload, Code2, FlaskConical, Minus, Play, Plus, RotateCcw, SquareTerminal } from 'lucide-react';
import Panel from './Panel';

// C++ is the preferred/default language
const FALLBACK_LANGS = [
  { id: 'cpp', name: 'C++17 (g++)', monaco: 'cpp' },
  { id: 'cpp20', name: 'C++20 (g++)', monaco: 'cpp' },
  { id: 'cpp23', name: 'C++23 (g++)', monaco: 'cpp' },
  { id: 'python', name: 'Python 3', monaco: 'python' },
  { id: 'java', name: 'Java 21', monaco: 'java' },
  { id: 'javascript', name: 'JavaScript (Node.js)', monaco: 'javascript' },
];
let languagesCache = null;
// C++20/C++23 use the C++ starter code
const starterFor = (problem, language) => problem.starterCode?.[language] ?? problem.starterCode?.[language.startsWith('cpp') ? 'cpp' : language] ?? '';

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

export default function Workspace({ problem, scope = 'practice', roomId, contestSlug, assessmentToken, points, disabled, lockedReason, noClipboard, onSubmitted, loadRequest, dryRun }) {
  const editorTheme = useEditorTheme();
  const noClipboardRef = useRef(noClipboard);
  noClipboardRef.current = noClipboard;
  const toast = useToast();
  const [languages, setLanguages] = useState(languagesCache ?? FALLBACK_LANGS);
  const [language, setLanguage] = useState(() => drafts.lastLanguage.get() ?? 'cpp'); // C++ first; your last pick is remembered
  const [code, setCode] = useState('');
  const [input, setInput] = useState(problem.samples[0]?.input ?? '');
  const [tab, setTab] = useState('input'); // LeetCode opens on the testcase
  const [caseIdx, setCaseIdx] = useState(0); // which sample is loaded into the input (-1: edited)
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
    setCode(saved ?? starterFor(problem, language));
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
    setCode(starterFor(problem, language));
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

  // Contest submissions are accepted at once and judged in a queue: poll until the result is in
  const pollRef = useRef(null);
  useEffect(() => () => clearTimeout(pollRef.current?.timer), []);

  const finishSubmit = useCallback(
    (submission) => {
      setResult({ kind: 'submit', ...submission });
      if (submission.verdict === 'AC') toast.success('Accepted! All tests passed.');
      if (!roomId) play(submission.verdict === 'AC' ? 'pass' : 'fail'); // in battles the result modal plays instead
      else if (submission.verdict !== 'AC') play('fail');
      onSubmitted?.(submission);
    },
    [roomId, toast, onSubmitted],
  );

  const waitForResult = useCallback(
    (id) => {
      clearTimeout(pollRef.current?.timer);
      const poll = { id, timer: null, fails: 0 };
      pollRef.current = poll;
      const tick = async () => {
        if (pollRef.current !== poll) return; // a newer submission took over
        try {
          const { submission } = await api.getSubmission(id);
          if (pollRef.current !== poll) return;
          if (submission.state === 'done') return finishSubmit(submission);
          if (submission.state === 'error') {
            setResult({ kind: 'error', message: "This submission couldn't be judged because of a server problem. Please submit again." });
            return;
          }
          setResult({ kind: 'queued', ...submission });
          poll.fails = 0;
        } catch {
          poll.fails += 1; // network blip: keep trying, a little slower
        }
        poll.timer = setTimeout(tick, Math.min(1500 * (1 + poll.fails), 10_000));
      };
      poll.timer = setTimeout(tick, 1000);
    },
    [finishSubmit],
  );

  const submit = useCallback(async () => {
    flushDraft();
    setBusy('submit');
    setTab('result');
    try {
      const { submission } = await api.submit({ problemSlug: problem.slug, language, code, roomId, contestSlug, assessmentToken });
      if (submission.state === 'queued' || submission.state === 'running') {
        setResult({ kind: 'queued', ...submission });
        toast.success(`Submitted. In queue${submission.position ? ` (#${submission.position})` : ''}.`);
        waitForResult(submission.id);
      } else {
        finishSubmit(submission);
      }
    } catch (err) {
      setResult({ kind: 'error', message: err.message });
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  }, [problem.slug, language, code, roomId, contestSlug, assessmentToken, toast, flushDraft, waitForResult, finishSubmit]);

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

  const locked = !!busy || disabled || !!lockedReason;
  const samples = problem.samples ?? [];
  const pickCase = (i) => {
    setCaseIdx(i);
    setInput(samples[i]?.input ?? '');
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Panel
        className="flex-1"
        tabs={[['code', 'Code', Code2]]}
        actions={
          <>
            {lockedReason && <span className="hidden text-xs text-amber-300 md:inline" data-testid="run-locked">{lockedReason}</span>}
            {samples.length > 0 && (
              <button className="btn-secondary h-7 px-2.5 py-0 text-xs" onClick={runSamples} disabled={locked} title="Run your code on every example and compare">
                {busy === 'samples' ? 'Testing…' : <><FlaskConical size={14} /> Samples ({samples.length})</>}
              </button>
            )}
            <button id="cb-run" className="btn-secondary h-7 px-2.5 py-0 text-xs" onClick={run} disabled={locked} title="Run with the testcase input · Ctrl/⌘ + Enter">
              {busy === 'run' ? 'Running…' : <><Play size={13} className="fill-current" /> Run</>}
            </button>
            <button id="cb-submit" className="btn-accept h-7 px-3 py-0 text-xs" onClick={submit} disabled={locked} title="Ctrl/⌘ + Shift + Enter">
              {busy === 'submit' ? 'Judging…' : <><CloudUpload size={14} /> Submit</>}
            </button>
          </>
        }
        bodyClassName="flex flex-col"
      >
        {/* Toolbar: language, font size, reset */}
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2">
          <select
            className="cursor-pointer rounded-md bg-transparent py-1 pl-2 pr-1 text-[13px] text-zinc-300 outline-none hover:bg-white/[0.06] focus-visible:ring-2 focus-visible:ring-brand-400/60"
            value={language}
            onChange={(e) => changeLanguage(e.target.value)}
            disabled={disabled}
            aria-label="Language"
          >
            {languages.map((l) => (
              <option key={l.id} value={l.id} className="bg-surface-1">{l.name}</option>
            ))}
          </select>
          <span className="ml-auto hidden items-center text-zinc-400 sm:flex" role="group" aria-label="Font size">
            <button className="rounded p-1 hover:bg-white/[0.06] hover:text-white" onClick={() => changeFont(-1)} aria-label="Smaller font"><Minus size={14} /></button>
            <span className="w-7 text-center font-mono text-xs tabular">{fontSize}</span>
            <button className="rounded p-1 hover:bg-white/[0.06] hover:text-white" onClick={() => changeFont(1)} aria-label="Larger font"><Plus size={14} /></button>
          </span>
          <button className="ml-1 rounded p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-white sm:ml-2" onClick={resetCode} disabled={disabled} title="Reset to starter code" aria-label="Reset code">
            <RotateCcw size={14} />
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <Editor
            theme={editorTheme} beforeMount={defineEditorTheme}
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
              padding: { top: 10 },
              contextmenu: !noClipboard,
              dragAndDrop: !noClipboard,
              dropIntoEditor: { enabled: !noClipboard },
            }}
          />
        </div>
      </Panel>

      {/* Drag the gap to resize the console (LeetCode-style handle) */}
      <div {...handleProps} className="group relative h-2 shrink-0 cursor-row-resize">
        <span className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-transparent transition-colors group-hover:bg-brand-400/70" />
      </div>

      <Panel
        className="shrink-0"
        style={{ height: consoleHeight }}
        tabs={[
          ['input', 'Testcase', SquareTerminal],
          ['result', 'Test Result', FlaskConical],
        ]}
        active={tab}
        onTab={setTab}
        bodyClassName="overflow-auto"
      >
        {tab === 'input' ? (
          <div className="flex h-full flex-col gap-3 p-3">
            {samples.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {samples.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => pickCase(i)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition ${caseIdx === i ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'}`}
                  >
                    Case {i + 1}
                  </button>
                ))}
                {caseIdx === -1 && <span className="rounded-md bg-white/[0.12] px-3 py-1 text-xs font-medium text-white">Custom</span>}
              </div>
            )}
            <label className="flex min-h-0 flex-1 flex-col gap-1.5">
              <span className="text-xs text-zinc-400">Input <span className="text-zinc-500">· used by Run</span></span>
              <textarea
                className="min-h-16 flex-1 resize-none rounded-lg bg-white/[0.06] p-3 font-mono text-[13px] leading-relaxed text-zinc-100 outline-none focus:ring-2 focus:ring-brand-500/30"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setCaseIdx(-1);
                }}
                placeholder="stdin for Run"
                spellCheck={false}
              />
            </label>
          </div>
        ) : (
          <ResultPanel result={result} busy={busy === 'submit' || busy === 'samples' || busy === 'run'} points={points} dryRun={dryRun} />
        )}
      </Panel>
    </div>
  );
}
