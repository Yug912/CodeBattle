import { useEffect, useRef, useState } from 'react';
import AiLabel from '../components/AiLabel';
import AiChecks from '../components/AiChecks';
import { Link, useBlocker, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { api } from '../lib/api';
import { miniMarkdown, VERDICTS } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { challengeDrafts } from '../lib/challengeDrafts';
import Spinner from '../components/Spinner';
import { readTestZip, writeTestZip, downloadBlob, slugName } from '../lib/testZip';
import { GENERATOR_KINDS, generatorTemplate } from '../lib/generatorTemplates';
import { FileClock, Link2, Play, Plus, Save, TriangleAlert, Wand2 } from 'lucide-react';
import { usePageTitle } from '../hooks/usePageTitle';
import { defineEditorTheme, useEditorTheme } from '../lib/editorTheme';

/**
 * Day 6: create or edit a challenge (HackerRank-style problem setting).
 * Statement → samples → hidden tests → limits → reference solution (run it to check or generate outputs) → save.
 * Hidden tests can be typed, imported from a ZIP, or GENERATED: a generator program prints inputs and the
 * accepted (reference) solution produces the expected outputs.
 */
const EMPTY = {
  title: '',
  difficulty: 'easy',
  tags: '',
  description: '',
  inputFormat: '',
  outputFormat: '',
  constraints: '',
  samples: [{ input: '', output: '', explanation: '' }],
  hiddenTests: [{ input: '', output: '' }],
  timeLimitMs: 2000,
  memoryLimitMb: 256,
  visibility: 'public',
  refLanguage: 'cpp',
  refCode: '',
  genLanguage: 'cpp',
  genCode: generatorTemplate('array', 'cpp'),
  genCount: 10,
};
export const EMPTY_FOR_TESTS = EMPTY;

/** Is this code one of our untouched templates? (then switching language can swap it safely) */
const isTemplate = (code) =>
  ['cpp', 'python', 'java', 'javascript'].some((l) => GENERATOR_KINDS.some(([k]) => generatorTemplate(k, l) === code));
/** Monaco has one C++ mode for every standard */
const monacoLang = (l) => (l.startsWith('cpp') ? 'cpp' : l);
const LANGS = [
  ['cpp', 'C++17'],
  ['cpp20', 'C++20'],
  ['cpp23', 'C++23'],
  ['python', 'Python 3'],
  ['java', 'Java 21'],
  ['javascript', 'JavaScript'],
];

function Section({ title, hint, children }) {
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, error, children }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-rose-400">{error}</span>}
    </label>
  );
}

const mono = 'input min-h-[72px] resize-y font-mono text-xs';

export default function ChallengeEditor() {
  const editorTheme = useEditorTheme();
  usePageTitle('Challenge editor');
  const { slug } = useParams();
  const editing = !!slug;
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState(editing ? null : EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [validation, setValidation] = useState(null);
  const [validating, setValidating] = useState(false);
  const [zipImport, setZipImport] = useState(null); // { fileName, tests, warnings } waiting for Replace/Append
  const [zipBusy, setZipBusy] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(null); // { source, warnings }
  const zipInput = useRef(null);
  const refSection = useRef(null);
  const acceptedBox = useRef(null); // the accepted-solution box inside Generate tests
  const [genOpen, setGenOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(null); // { tests, skipped, duplicates, maxTimeMs } | { compileError, stage }
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!editing) return;
    api
      .challenge(slug)
      .then(({ challenge: c }) =>
        setForm({
          ...EMPTY,
          ...c,
          tags: c.tags.join(', '),
          samples: c.samples.map((s) => ({ input: s.input, output: s.output, explanation: s.explanation ?? '' })),
          hiddenTests: c.hiddenTests.map((t) => ({ input: t.input, output: t.output })),
          refLanguage: c.referenceSolution?.language ?? 'cpp',
          refCode: c.referenceSolution?.code ?? '',
          ...(c.generator && { genLanguage: c.generator.language, genCode: c.generator.code }),
        }),
      )
      .catch((e) => {
        toast.error(e.message);
        navigate('/challenges');
      });
  }, [editing, slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- drafts: "Save draft" keeps the form in this browser; leaving with unsaved changes asks to save or delete ----
  const { user } = useAuth() ?? {};
  const baseline = useRef(null); // the form as loaded, or as last saved (draft or challenge), as JSON
  const allowLeave = useRef(false); // set after a successful save, so navigating away isn't blocked
  const [draftFound, setDraftFound] = useState(null); // a saved draft waiting to be restored or deleted
  const [draftSavedAt, setDraftSavedAt] = useState(null);

  useEffect(() => {
    if (!form || baseline.current !== null) return;
    baseline.current = JSON.stringify(form);
    const d = challengeDrafts.load(user?.id, slug);
    if (d && JSON.stringify(d.form) !== baseline.current) setDraftFound(d);
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!form && baseline.current !== null && JSON.stringify(form) !== baseline.current;
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirtyRef.current && !allowLeave.current && currentLocation.pathname !== nextLocation.pathname,
  );

  // closing the tab or reloading: the browser shows its own "Leave site?" prompt
  useEffect(() => {
    if (!dirty) return undefined;
    const onUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    return () => window.removeEventListener('beforeunload', onUnload);
  }, [dirty]);

  function saveDraft() {
    const at = challengeDrafts.save(user?.id, slug, form);
    if (!at) {
      toast.error('Couldn’t save the draft in this browser');
      return false;
    }
    baseline.current = JSON.stringify(form);
    setDraftSavedAt(at);
    setDraftFound(null);
    toast.success('Draft saved in this browser');
    return true;
  }
  function restoreDraft() {
    baseline.current = JSON.stringify(draftFound.form);
    setForm(draftFound.form);
    setDraftFound(null);
    toast.success('Draft restored');
  }
  function deleteDraft() {
    challengeDrafts.clear(user?.id, slug);
    setDraftFound(null);
    toast.info('Draft deleted');
  }
  function leaveAndSave() {
    if (saveDraft()) blocker.proceed?.();
  }
  function leaveAndDelete() {
    challengeDrafts.clear(user?.id, slug);
    blocker.proceed?.();
  }

  if (!form) return <Spinner full label="Loading challenge…" />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setRow = (list, i, k) => (e) =>
    setForm((f) => ({ ...f, [list]: f[list].map((row, j) => (j === i ? { ...row, [k]: e.target.value } : row)) }));
  const addRow = (list, row) => setForm((f) => ({ ...f, [list]: [...f[list], row] }));
  const removeRow = (list, i) => setForm((f) => ({ ...f, [list]: f[list].filter((_, j) => j !== i) }));
  const err = (path) => errors[path];

  // All tests in one list: samples first (labelled), then hidden
  const allTests = [
    ...form.samples.map((t, i) => ({ list: 'samples', i, label: `Sample ${i + 1}`, ...t })),
    ...form.hiddenTests.map((t, i) => ({ list: 'hiddenTests', i, label: `Test ${i + 1}`, ...t })),
  ];

  async function runReference() {
    if (!form.refCode.trim()) return toast.warning('Write a reference solution first');
    setValidating(true);
    setValidation(null);
    try {
      const res = await api.validateChallenge({
        language: form.refLanguage,
        code: form.refCode,
        inputs: allTests.map((t) => t.input),
        expected: allTests.map((t) => (t.output.trim() ? t.output : null)),
        timeLimitMs: Number(form.timeLimitMs),
        memoryLimitMb: Number(form.memoryLimitMb),
      });
      setValidation(res);
      if (res.compileError) toast.error('Your reference solution does not compile');
      else if (res.allOk) toast.success('Reference solution passes every test with an expected output');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setValidating(false);
    }
  }

  /** Copy solution outputs into the tests. onlyEmpty = don't touch outputs the author already wrote. */
  function fillOutputs(onlyEmpty) {
    if (!validation?.results?.length) return;
    if (!onlyEmpty && !confirm('Overwrite every expected output with your solution’s output?')) return;
    // Build the next state from the current form (not inside the updater) so the count is known right away
    let n = 0;
    const next = { ...form, samples: [...form.samples], hiddenTests: [...form.hiddenTests] };
    allTests.forEach((t, k) => {
      const r = validation.results[k];
      if (!r || r.status !== 'OK' || r.truncated || r.tooLong) return;
      if (onlyEmpty && t.output.trim()) return;
      next[t.list][t.i] = { ...next[t.list][t.i], output: r.output };
      n++;
    });
    setForm(next);
    toast.success(`Filled ${n} expected output${n === 1 ? '' : 's'}. Run again to double-check.`);
    setValidation(null);
  }

  // ---- import a draft from LeetCode / Codeforces ----
  async function importFromLink(e) {
    e?.preventDefault();
    if (!importUrl.trim()) return;
    setImporting(true);
    try {
      const { draft, warnings } = await api.importChallenge(importUrl.trim());
      setForm({
        ...EMPTY,
        ...draft,
        tags: draft.tags.join(', '),
        samples: draft.samples.length ? draft.samples : EMPTY.samples,
        hiddenTests: draft.hiddenTests.length ? draft.hiddenTests : EMPTY.hiddenTests,
      });
      setImported({ source: draft.source, warnings });
      setValidation(null);
      toast.success(`Imported "${draft.title}". Review it, add hidden tests, then create.`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setImporting(false);
    }
  }

  // ---- test-case ZIP import / export ----
  async function onZipChosen(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow choosing the same file again
    if (!file) return;
    setZipBusy(true);
    try {
      const { tests, warnings } = await readTestZip(file);
      setZipImport({ fileName: file.name, tests, warnings });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setZipBusy(false);
    }
  }

  /** Put tests (from a ZIP or the generator) into the hidden tests: replace them or append. */
  function applyTests(tests, mode) {
    const incoming = tests.map(({ input, output }) => ({ input, output }));
    const existing = form.hiddenTests.filter((t) => t.input.trim() || t.output.trim()); // drop blank rows
    const merged = mode === 'replace' ? incoming : [...existing, ...incoming];
    const kept = merged.slice(0, 50);
    setForm((f) => ({ ...f, hiddenTests: kept.length ? kept : [{ input: '', output: '' }] }));
    setValidation(null);
    toast.success(
      `${mode === 'replace' ? 'Replaced hidden tests with' : 'Added'} ${incoming.length} test${incoming.length === 1 ? '' : 's'}` +
        (merged.length > 50 ? ` (trimmed to the 50-test limit)` : ''),
    );
  }

  function applyZip(mode) {
    applyTests(zipImport.tests, mode);
    setZipImport(null);
  }

  // ---- generate tests: generator prints inputs, the accepted solution gives the outputs ----
  async function generate() {
    if (!form.refCode.trim()) {
      toast.warning('Paste your accepted solution in step 1 first: it computes the expected outputs');
      acceptedBox.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!form.genCode.trim()) return toast.warning('Write a generator first (or pick a template)');
    setGenerating('own');
    setGenerated(null);
    try {
      const res = await api.generateTests({
        solution: { language: form.refLanguage, code: form.refCode },
        generator: { language: form.genLanguage, code: form.genCode },
        count: Math.min(50, Math.max(1, Number(form.genCount) || 10)),
        samples: form.samples.filter((t) => t.input.trim() && t.output.trim()).map(({ input, output }) => ({ input, output })),
        timeLimitMs: Number(form.timeLimitMs),
        memoryLimitMb: Number(form.memoryLimitMb),
      });
      setGenerated(res);
      if (res.compileError) toast.error(`Your ${res.stage === 'generator' ? 'generator' : 'solution'} does not compile`);
      else if (res.untrusted) toast.error('No tests added: your solution crashed or gave different answers. See below.');
      else if (!res.tests.length) toast.error('No tests were generated. See the reasons below.');
      else toast.success(`Generated ${res.tests.length} test${res.tests.length === 1 ? '' : 's'}. Review, then add them.`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setGenerating(false);
    }
  }

  /** "Generate tests with AI": the AI reads the statement + accepted code and writes the input maker and limits checker */
  async function generateWithAi() {
    if (!form.refCode.trim()) {
      toast.warning('Paste your accepted solution in step 1 first: it computes the expected outputs');
      acceptedBox.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!`${form.description}${form.inputFormat}${form.constraints}`.trim()) {
      toast.warning('Write the statement first (at least the input format and constraints): the AI reads it to make valid inputs');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setGenerating('ai');
    setGenerated(null);
    try {
      const res = await api.autoTests({
        solution: { language: form.refLanguage, code: form.refCode },
        statement: { title: form.title, description: form.description, inputFormat: form.inputFormat, outputFormat: form.outputFormat, constraints: form.constraints },
        count: Math.min(50, Math.max(1, Number(form.genCount) || 10)),
        samples: form.samples.filter((t) => t.input.trim() && t.output.trim()).map(({ input, output }) => ({ input, output })),
        timeLimitMs: Number(form.timeLimitMs),
        memoryLimitMb: Number(form.memoryLimitMb),
      });
      setGenerated(res);
      // keep the AI's generator (it is saved with the challenge and can be edited under "Advanced")
      if (res.generator?.code) setForm((f) => ({ ...f, genLanguage: res.generator.language, genCode: res.generator.code }));
      if (res.compileError) toast.error('Your accepted solution does not compile');
      else if (res.untrusted) toast.error('No tests added: your solution crashed or gave different answers on valid inputs. See below.');
      else if (!res.tests.length) toast.error('No tests were made. See the reason below.');
      else toast.success(`Generated ${res.tests.length} checked test${res.tests.length === 1 ? '' : 's'}. Review, then add them.`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setGenerating(false);
    }
  }

  function applyGenerated(mode) {
    applyTests(generated.tests, mode);
    setGenerated(null);
  }

  function setGenLanguage(e) {
    const language = e.target.value;
    // swap the template if the author hasn't changed it yet; never throw away their own code
    setForm((f) => ({ ...f, genLanguage: language, ...(isTemplate(f.genCode) && { genCode: generatorTemplate('array', language) }) }));
  }

  function applyTemplate(kind) {
    if (!kind) return;
    if (!isTemplate(form.genCode) && form.genCode.trim() && !confirm('Replace your generator code with this template?')) return;
    setForm((f) => ({ ...f, genCode: generatorTemplate(kind, f.genLanguage) }));
  }

  async function downloadZip(list = form.hiddenTests, suffix = 'tests') {
    const tests = list.filter((t) => t.input.trim() || t.output.trim());
    if (!tests.length) return toast.warning('No hidden tests to download yet');
    downloadBlob(await writeTestZip(tests), `${slugName(form.title || 'challenge')}-${suffix}.zip`);
  }

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    const body = {
      title: form.title,
      difficulty: form.difficulty,
      tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      description: form.description,
      inputFormat: form.inputFormat,
      outputFormat: form.outputFormat,
      constraints: form.constraints,
      samples: form.samples,
      hiddenTests: form.hiddenTests,
      timeLimitMs: Number(form.timeLimitMs),
      memoryLimitMb: Number(form.memoryLimitMb),
      visibility: form.visibility,
      referenceSolution: form.refCode.trim() ? { language: form.refLanguage, code: form.refCode } : null,
      generator: form.genCode.trim() && !isTemplate(form.genCode) ? { language: form.genLanguage, code: form.genCode } : null,
      ...(form.source?.url && { source: { site: form.source.site, url: form.source.url, title: form.source.title ?? '' } }),
    };
    try {
      if (editing) await api.updateChallenge(slug, body);
      else await api.createChallenge(body);
      toast.success(editing ? 'Challenge saved' : 'Challenge created');
      challengeDrafts.clear(user?.id, slug); // saved for real: the draft isn't needed any more
      allowLeave.current = true;
      navigate('/challenges');
    } catch (e2) {
      toast.error(e2.message);
      if (Array.isArray(e2.details)) setErrors(Object.fromEntries(e2.details.map((d) => [d.path, d.message])));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  }

  const errorList = Object.entries(errors);

  /** "I've checked this": the host confirms they read the AI-made problem (any later save that changes it resets this) */
  async function markChecked() {
    setChecking(true);
    try {
      const { challenge } = await api.hostCheck(slug);
      setForm((f) => ({ ...f, hostCheck: challenge.hostCheck }));
      toast.success('Marked as checked by you');
    } catch (e2) {
      toast.error(e2.message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <form onSubmit={save} className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/challenges" className="text-sm text-zinc-400 hover:text-white">← My challenges</Link>
        <h1 className="w-full text-2xl font-bold">{editing ? 'Edit challenge' : 'Create a challenge'}</h1>
      </div>

      {draftFound && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm" data-testid="draft-found">
          <FileClock size={16} className="text-sky-300" />
          <span className="flex-1">You have a draft saved {new Date(draftFound.savedAt).toLocaleString()}.</span>
          <button type="button" className="btn-primary py-1.5" onClick={restoreDraft}>Restore draft</button>
          <button type="button" className="btn-secondary py-1.5" onClick={deleteDraft}>Delete draft</button>
        </div>
      )}

      {blocker.state === 'blocked' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Unsaved changes">
          <div className="card w-full max-w-md space-y-4">
            <div>
              <h2 className="text-lg font-semibold">Save your changes as a draft?</h2>
              <p className="mt-1 text-sm text-zinc-400">
                You’re leaving with changes that aren’t saved. A draft stays in this browser, and you can restore it when you come back.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" onClick={leaveAndSave}>Save draft and leave</button>
              <button type="button" className="btn-secondary text-rose-300" onClick={leaveAndDelete}>Delete changes and leave</button>
              <button type="button" className="btn text-zinc-400 hover:text-white" onClick={() => blocker.reset?.()}>Stay</button>
            </div>
          </div>
        </div>
      )}

      {editing && form.aiChecks && (
        <section className={`space-y-2 rounded-lg border p-4 ${form.hostCheck ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`} data-testid="ai-review">
          <div className="flex flex-wrap items-center gap-2">
            <AiLabel checked={!!form.hostCheck} />
            {form.remixedFrom?.url && (
              <span className="text-xs text-zinc-400">
                Made from{' '}
                <a href={form.remixedFrom.url} target="_blank" rel="noreferrer" className="text-sky-300 underline">“{form.remixedFrom.title}” ↗</a>
                {form.remixedFrom.contest ? ` (${form.remixedFrom.contest})` : ''}. Only you see this.
              </span>
            )}
          </div>
          <AiChecks checks={form.aiChecks} />
          {form.hostCheck ? (
            <p className="text-xs text-zinc-400">You checked this on {new Date(form.hostCheck.at).toLocaleString()}. Saving a change to the statement, samples, tests, limits or solution resets it.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" className="btn-secondary py-1.5 text-sm" onClick={markChecked} disabled={checking}>
                {checking ? 'Saving…' : 'I’ve checked this'}
              </button>
              <span className="text-xs text-zinc-400">AI wrote this problem and can make mistakes. Read the statement, samples and solution first.</span>
            </div>
          )}
        </section>
      )}

      {errorList.length > 0 && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <div className="font-medium">Please fix:</div>
          <ul className="mt-1 list-disc pl-5">
            {errorList.map(([p, m]) => (
              <li key={p}>{p ? <code className="text-rose-300">{p}</code> : null} {m}</li>
            ))}
          </ul>
        </div>
      )}

      {!editing && (
        // not a <form>: this sits inside the editor's own form, and forms can't be nested
        <div className="card space-y-3 border-sky-500/30" role="group" aria-label="Import from link">
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><Link2 size={17} className="text-sky-400" /> Import from LeetCode or Codeforces</h2>
            <p className="mt-0.5 text-xs text-zinc-500">Paste a problem link to prefill this form. You review everything and add hidden tests before saving.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className="input min-w-64 flex-1"
              placeholder="https://leetcode.com/problems/two-sum/  or  https://codeforces.com/problemset/problem/4/A"
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && importFromLink(e)}
              aria-label="Problem link"
            />
            <button type="button" className="btn-secondary" onClick={importFromLink} disabled={importing || !importUrl.trim()}>
              {importing ? 'Importing…' : 'Import'}
            </button>
          </div>
        </div>
      )}

      {imported && (
        <div className="space-y-2 rounded-lg border border-sky-500/40 bg-sky-500/5 p-4 text-sm">
          <div>
            Imported from{' '}
            <a className="text-sky-300 underline" href={imported.source.url} target="_blank" rel="noopener noreferrer">
              {imported.source.site === 'leetcode' ? 'LeetCode' : 'Codeforces'} · {imported.source.title} ↗
            </a>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-sky-100/80">
            {imported.warnings.map((w, i) => <li key={i}>{w}</li>)}
          </ul>
          <p className="text-xs text-zinc-500">The statement belongs to the original site. It stays credited and defaults to unlisted (for your contests and assessments).</p>
        </div>
      )}

      <Section title="Basics">
        <Field label="Title" error={err('title')}>
          <input className="input" value={form.title} onChange={set('title')} maxLength={80} placeholder="e.g. Balanced Brackets" required />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Difficulty">
            <select className="input" value={form.difficulty} onChange={set('difficulty')}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </Field>
          <Field label="Tags (comma separated, max 5)" error={err('tags')}>
            <input className="input" value={form.tags} onChange={set('tags')} placeholder="strings, stack" />
          </Field>
          <Field label="Visibility">
            <select className="input" value={form.visibility} onChange={set('visibility')}>
              <option value="public">Public: listed in Problems</option>
              <option value="unlisted">Unlisted: contests only</option>
            </select>
          </Field>
        </div>
      </Section>

      <Section title="Statement" hint="Supports **bold** and `code`. Programs read stdin and write stdout.">
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => setPreview(false)} className={`rounded px-2 py-1 ${!preview ? 'bg-zinc-700' : 'text-zinc-400'}`}>Write</button>
          <button type="button" onClick={() => setPreview(true)} className={`rounded px-2 py-1 ${preview ? 'bg-zinc-700' : 'text-zinc-400'}`}>Preview</button>
        </div>
        {preview ? (
          <div className="prose-problem min-h-[140px] rounded-lg border border-zinc-800 p-3 text-sm" dangerouslySetInnerHTML={{ __html: miniMarkdown(form.description || '_Nothing yet_') }} />
        ) : (
          <Field label="Description" error={err('description')}>
            <textarea className="input min-h-[140px] resize-y" value={form.description} onChange={set('description')} placeholder="Given an array of n integers…" />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Input format"><textarea className="input min-h-[72px]" value={form.inputFormat} onChange={set('inputFormat')} /></Field>
          <Field label="Output format"><textarea className="input min-h-[72px]" value={form.outputFormat} onChange={set('outputFormat')} /></Field>
          <Field label="Constraints"><textarea className="input min-h-[72px]" value={form.constraints} onChange={set('constraints')} /></Field>
        </div>
      </Section>

      <Section title={`Samples (${form.samples.length}/5)`} hint="Shown to solvers, and judged too. Input and expected output, exactly as stdin/stdout.">
        {form.samples.map((s, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-zinc-800 p-3">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Sample {i + 1}</span>
              {form.samples.length > 1 && <button type="button" onClick={() => removeRow('samples', i)} className="text-rose-400">Remove</button>}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="Input" error={err(`samples.${i}.input`)}><textarea className={mono} value={s.input} onChange={setRow('samples', i, 'input')} spellCheck={false} /></Field>
              <Field label="Expected output" error={err(`samples.${i}.output`)}><textarea className={mono} value={s.output} onChange={setRow('samples', i, 'output')} spellCheck={false} /></Field>
            </div>
            <Field label="Explanation (optional)"><input className="input" value={s.explanation} onChange={setRow('samples', i, 'explanation')} /></Field>
          </div>
        ))}
        {form.samples.length < 5 && (
          <button type="button" className="btn-secondary" onClick={() => addRow('samples', { input: '', output: '', explanation: '' })}><Plus size={15} /> Add sample</button>
        )}
      </Section>

      <Section title={`Hidden tests (${form.hiddenTests.length}/50)`} hint="Never shown to solvers. Include edge cases and a big input to catch slow solutions. Type them, import a ZIP, or generate them from a generator program plus your accepted solution.">
        {(() => {
          const total = [...form.samples, ...form.hiddenTests].reduce((n, t) => n + (t.input?.length ?? 0) + (t.output?.length ?? 0), 0);
          const over = total > 8 * 1024 * 1024;
          return (
            <p className={`text-xs ${over ? 'text-rose-400' : 'text-zinc-500'}`} data-testid="tests-size">
              All tests together: {total >= 1024 * 1024 ? `${(total / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(total / 1024)} KB`} of 8 MB
              {over && ': too big to save. Remove or shrink some of the biggest tests.'}
            </p>
          );
        })()}
        <div className="flex flex-wrap items-center gap-2">
          <input ref={zipInput} type="file" accept=".zip,application/zip" className="hidden" onChange={onZipChosen} data-testid="zip-input" />
          <button type="button" className="btn-secondary" onClick={() => zipInput.current?.click()} disabled={zipBusy}>
            {zipBusy ? 'Reading ZIP…' : '⬆ Import ZIP'}
          </button>
          <button type="button" className="btn-secondary" onClick={() => downloadZip()}>⬇ Download ZIP</button>
          <button
            type="button"
            className={`btn-secondary ${genOpen ? 'border-emerald-500/60 text-emerald-300' : ''}`}
            onClick={() => setGenOpen((o) => !o)}
            aria-expanded={genOpen}
          >
            <Wand2 size={15} /> Generate tests
          </button>
          <span className="text-xs text-zinc-500">
            <code>input/input00.txt</code> + <code>output/output00.txt</code>, or <code>1.in</code> + <code>1.out</code>
          </span>
        </div>
        {zipImport && (
          <div className="space-y-3 rounded-lg border border-sky-500/40 bg-sky-500/5 p-4 text-sm" role="dialog" aria-label="Import tests from ZIP">
            <div>
              <b>{zipImport.fileName}</b>: found <b>{zipImport.tests.length}</b> test case{zipImport.tests.length === 1 ? '' : 's'}
              {' '}({zipImport.tests.filter((t) => t.output).length} with expected output)
            </div>
            <div className="max-h-32 overflow-y-auto font-mono text-xs text-zinc-400">
              {zipImport.tests.map((t) => (
                <div key={t.name}>
                  {t.name}: in {t.input.length.toLocaleString()} B · out {t.output ? `${t.output.length.toLocaleString()} B` : '—'}
                </div>
              ))}
            </div>
            {zipImport.warnings.length > 0 && (
              <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-300">
                {zipImport.warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary py-1.5" onClick={() => applyZip('replace')}>Replace hidden tests</button>
              <button type="button" className="btn-secondary py-1.5" onClick={() => applyZip('append')}>Append to existing</button>
              <button type="button" className="btn py-1.5 text-zinc-400" onClick={() => setZipImport(null)}>Cancel</button>
            </div>
          </div>
        )}
        {genOpen && (
          <div className="space-y-3 rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-4 text-sm" role="group" aria-label="Generate tests">
            <div>
              <div className="font-medium">Generate hidden tests automatically</div>
              <p className="mt-1 text-xs text-zinc-400">
                Paste your accepted code, set the limits, and press Generate. The generator makes the inputs; your accepted code
                gives every expected output, checked twice. Nothing is saved until you save the challenge.
              </p>
            </div>

            <div className="space-y-2" data-testid="gen-accepted">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-medium">1. Your accepted solution</div>
                <select className="input w-auto py-1.5" value={form.refLanguage} onChange={set('refLanguage')} aria-label="Accepted solution language">
                  {LANGS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </div>
              <p className="text-xs text-zinc-400">
                Code you know is correct (for example, accepted on LeetCode or Codeforces). It must pass your samples. Same code as the{' '}
                <button type="button" className="text-sky-300 underline" onClick={() => refSection.current?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })}>
                  Reference solution
                </button>{' '}
                below: editing it here updates it there.
              </p>
              <div ref={acceptedBox} className={`h-56 overflow-hidden rounded-lg border ${form.refCode.trim() ? 'border-zinc-800' : 'border-amber-500/50'}`}>
                <Editor
                  theme={editorTheme} beforeMount={defineEditorTheme}
                  language={monacoLang(form.refLanguage)}
                  value={form.refCode}
                  onChange={(v) => setForm((f) => ({ ...f, refCode: v ?? '' }))}
                  options={{ fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true }}
                />
              </div>
              {!form.refCode.trim() && (
                <p className="text-xs text-amber-300"><TriangleAlert size={13} className="mr-1 inline -mt-px" />Paste your accepted code above: it gives the expected outputs.</p>
              )}
            </div>

            <div className="space-y-2" data-testid="gen-ai">
              <div className="text-sm font-medium">2. Generate</div>
              <p className="text-xs text-zinc-400">
                The AI reads your statement (input format and constraints) and your accepted code, and writes a program that makes
                inputs plus a checker for your limits. Our judge then drops any input outside the limits, runs your code twice on the
                rest, and keeps only tests with the same answer both times. You see only tests that passed.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-zinc-400">
                  Tests
                  <input
                    type="number"
                    min={1}
                    max={50}
                    className="input w-20 py-1.5"
                    value={form.genCount}
                    onChange={(e) => setForm((f) => ({ ...f, genCount: Number(e.target.value) > 50 ? '50' : e.target.value }))}
                    aria-label="Number of tests to generate"
                  />
                </label>
                <button type="button" className="btn-primary py-1.5" onClick={generateWithAi} disabled={!!generating}>
                  <Wand2 size={14} /> {generating === 'ai' ? 'Generating… (about a minute)' : `Generate ${Math.min(50, Math.max(1, Number(form.genCount) || 10))} tests with AI`}
                </button>
              </div>
            </div>

            <details className="rounded-lg border border-zinc-800 p-3" open={!isTemplate(form.genCode) && !!form.genCode.trim()}>
              <summary className="cursor-pointer text-sm text-zinc-300">Advanced: use your own input generator</summary>
              <div className="mt-3 space-y-3">
            <p className="text-xs text-zinc-400">
              Pick the template that matches your input format, then set the <b>LIMITS</b> lines to your problem’s constraints
              (largest n, value range). It gets the test number <code>i</code> and prints <b>one</b> input. After an AI run, the
              AI’s generator appears here and is saved with the challenge.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select className="input w-auto py-1.5" value={form.genLanguage} onChange={setGenLanguage} aria-label="Generator language">
                {LANGS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
              <select className="input w-auto py-1.5" value="" onChange={(e) => applyTemplate(e.target.value)} aria-label="Generator template">
                <option value="">Start from a template…</option>
                {GENERATOR_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <button type="button" className="btn-secondary py-1.5" onClick={generate} disabled={!!generating}>
                {generating === 'own' ? 'Generating…' : `Generate ${Math.min(50, Math.max(1, Number(form.genCount) || 10))} tests from my generator`}
              </button>
            </div>
            <div className="h-56 overflow-hidden rounded-lg border border-zinc-800">
              <Editor
                theme={editorTheme} beforeMount={defineEditorTheme}
                language={monacoLang(form.genLanguage)}
                value={form.genCode}
                onChange={(v) => setForm((f) => ({ ...f, genCode: v ?? '' }))}
                options={{ fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true }}
              />
            </div>
              </div>
            </details>
            {generated?.compileError && (
              <div>
                <div className="mb-1 text-xs text-fuchsia-300">The {generated.stage === 'generator' ? 'generator' : 'accepted solution'} doesn’t compile:</div>
                <pre className="max-h-40 overflow-auto rounded bg-zinc-950 p-3 text-xs text-fuchsia-300">{generated.compileError}</pre>
              </div>
            )}
            {generated && !generated.compileError && (
              <div className="space-y-2" data-testid="generated">
                {generated.failed && !generated.untrusted && (
                  <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-200" data-testid="gen-failed">
                    The AI tried {generated.attempts} time{generated.attempts === 1 ? '' : 's'}: {generated.failed}.
                    {generated.tests.length > 0 ? ' The tests below still passed every check.' : ' Try again, or make the input format and constraints clearer.'}
                  </p>
                )}
                {generated.untrusted && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200" data-testid="untrusted">
                    <p className="font-semibold">No tests added: your solution {generated.crashed ? `crashed on ${generated.crashed} generated input${generated.crashed === 1 ? '' : 's'}` : `gave different answers on ${generated.unstable} input${generated.unstable === 1 ? '' : 's'} when run twice`}.</p>
                    {generated.validator ? (
                      <p className="mt-1 text-rose-200/80">
                        These inputs passed the check against your constraints, so your accepted code most likely has a bug on valid inputs
                        (for example an array that’s too small, or an int that overflows). Check the inputs listed below, fix the code, and
                        generate again. If the constraints in your statement are wrong, fix them first.
                      </p>
                    ) : (
                      <p className="mt-1 text-rose-200/80">
                        A correct solution never does that on a valid input, so none of its outputs can be trusted. Usually the generator makes
                        inputs bigger than your problem allows. Set the <b>LIMITS</b> at the top of the generator to your problem’s constraints
                        (largest n, value range) and generate again. If the inputs are within the limits, your solution has a bug (for example an
                        array that’s too small).
                      </p>
                    )}
                  </div>
                )}
                <div>
                  <b>{generated.tests.length}</b>{generated.requested ? ` of ${generated.requested}` : ''} test{(generated.requested ?? generated.tests.length) === 1 ? '' : 's'} ready
                  {generated.tests.length > 0 && <span className="text-emerald-400"> · every output checked twice against your solution</span>}
                  {generated.validator && <span className="text-zinc-400"> · every input checked against your limits{generated.rejected > 0 ? ` (${generated.rejected} outside them dropped)` : ''}</span>}
                  {generated.duplicates > 0 && <span className="text-zinc-400"> · {generated.duplicates} duplicate{generated.duplicates === 1 ? '' : 's'} dropped</span>}
                  {generated.tests.length > 0 && <span className="text-zinc-400"> · slowest {generated.maxTimeMs} ms (limit {form.timeLimitMs} ms)</span>}
                </div>
                {generated.tests.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded border border-zinc-800 font-mono text-xs text-zinc-400">
                    {generated.tests.map((t) => (
                      <details key={t.n} className="border-b border-zinc-800/60 px-2 py-1 last:border-0">
                        <summary className="cursor-pointer">
                          #{t.n}: in {t.input.length.toLocaleString()} B · out {t.output.length.toLocaleString()} B · {t.timeMs} ms
                        </summary>
                        <div className="mt-1 grid gap-2 sm:grid-cols-2">
                          <pre className="max-h-24 overflow-auto whitespace-pre-wrap rounded bg-zinc-950 p-2">{t.input.slice(0, 400)}{t.input.length > 400 ? '…' : ''}</pre>
                          <pre className="max-h-24 overflow-auto whitespace-pre-wrap rounded bg-zinc-950 p-2">{t.output.slice(0, 400)}{t.output.length > 400 ? '…' : ''}</pre>
                        </div>
                      </details>
                    ))}
                  </div>
                )}
                {generated.skipped?.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-5 text-xs text-amber-300">
                    {generated.skipped.map((k) => <li key={k.n}>Input #{k.n} left out: {k.reason}</li>)}
                  </ul>
                )}
                {generated.tests.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn-primary py-1.5" onClick={() => applyGenerated('replace')}>Replace hidden tests</button>
                    <button type="button" className="btn-secondary py-1.5" onClick={() => applyGenerated('append')}>Append to existing</button>
                    <button type="button" className="btn-secondary py-1.5" onClick={() => downloadZip(generated.tests, 'generated-tests')}>⬇ Download as ZIP</button>
                    <button type="button" className="btn py-1.5 text-zinc-400" onClick={() => setGenerated(null)}>Discard</button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {form.hiddenTests.map((t, i) => (
          <div key={i} className="grid items-start gap-2 rounded-lg border border-zinc-800 p-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label={`Test ${i + 1} input`} error={err(`hiddenTests.${i}.input`)}><textarea className={mono} value={t.input} onChange={setRow('hiddenTests', i, 'input')} spellCheck={false} /></Field>
            <Field label="Expected output" error={err(`hiddenTests.${i}.output`)}><textarea className={mono} value={t.output} onChange={setRow('hiddenTests', i, 'output')} spellCheck={false} /></Field>
            {form.hiddenTests.length > 1 && (
              <button type="button" onClick={() => removeRow('hiddenTests', i)} className="mt-5 text-xs text-rose-400">Remove</button>
            )}
          </div>
        ))}
        {form.hiddenTests.length < 50 && (
          <button type="button" className="btn-secondary" onClick={() => addRow('hiddenTests', { input: '', output: '' })}><Plus size={15} /> Add test</button>
        )}
      </Section>

      <Section title="Limits">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Time limit (ms, 500–10000)" error={err('timeLimitMs')}>
            <input type="number" min={500} max={10000} step={100} className="input" value={form.timeLimitMs} onChange={set('timeLimitMs')} />
          </Field>
          <Field label="Memory limit (MB, 64–512)" error={err('memoryLimitMb')}>
            <input type="number" min={64} max={512} step={32} className="input" value={form.memoryLimitMb} onChange={set('memoryLimitMb')} />
          </Field>
        </div>
        <p className="text-xs text-zinc-500">Slower languages get extra time automatically (Python ×2, Java ×2, JavaScript ×1.5).</p>
      </Section>

      <div ref={refSection} id="reference-solution" className="scroll-mt-20">
      <Section title="Reference solution" hint="Your accepted solution. Optional but recommended: it checks your tests, fills missing outputs and powers Generate tests. Only you can see it.">
        <div className="flex flex-wrap items-center gap-2">
          <select className="input w-auto" value={form.refLanguage} onChange={set('refLanguage')}>
            {LANGS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <button type="button" className="btn-secondary" onClick={runReference} disabled={validating}>
            {validating ? 'Running…' : <><Play size={13} className="fill-current" /> Run on all {allTests.length} tests</>}
          </button>
          {validation?.results?.length > 0 && (
            <>
              <button type="button" className="btn-secondary" onClick={() => fillOutputs(true)}>Fill empty outputs</button>
              <button type="button" className="btn text-zinc-400 hover:text-white" onClick={() => fillOutputs(false)}>Overwrite all outputs</button>
            </>
          )}
        </div>
        <div className="h-64 overflow-hidden rounded-lg border border-zinc-800">
          <Editor
            theme={editorTheme} beforeMount={defineEditorTheme}
            language={monacoLang(form.refLanguage)}
            value={form.refCode}
            onChange={(v) => setForm((f) => ({ ...f, refCode: v ?? '' }))}
            options={{ fontSize: 13, minimap: { enabled: false }, scrollBeyondLastLine: false, automaticLayout: true }}
          />
        </div>
        {validation?.compileError && (
          <pre className="max-h-40 overflow-auto rounded bg-zinc-950 p-3 text-xs text-fuchsia-300">{validation.compileError}</pre>
        )}
        {validation?.results?.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-zinc-800">
            <table className="lc-table w-full min-w-[420px] text-sm">
              <thead className="text-left">
                <tr><th className="px-3 py-2">Test</th><th className="px-3 py-2">Run</th><th className="px-3 py-2">Expected output</th><th className="px-3 py-2 text-right">Time</th></tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {validation.results.map((r, k) => (
                  <tr key={k}>
                    <td className="px-3 py-2 text-zinc-300">{allTests[k]?.label}</td>
                    <td className={`px-3 py-2 ${VERDICTS[r.status]?.cls ?? ''}`}>{r.status === 'OK' ? 'OK' : VERDICTS[r.status]?.label ?? r.status}</td>
                    <td className="px-3 py-2">
                      {r.matches === true && <span className="text-emerald-400">✓ matches</span>}
                      {r.matches === false && <span className="text-rose-400">✗ differs (got {JSON.stringify(r.output.slice(0, 40))})</span>}
                      {r.matches === null && !r.tooLong && <span className="text-zinc-500">empty: can be filled</span>}
                      {r.tooLong && <span className="text-amber-300"> output over 256 KB: make this test smaller</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs text-zinc-500">{r.timeMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      </div>

      <div className="sticky bottom-0 -mx-4 flex gap-3 border-t border-zinc-800 bg-zinc-950/90 px-4 py-3 backdrop-blur">
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create challenge'}</button>
        <button type="button" className="btn-secondary" onClick={saveDraft} disabled={!dirty}><Save size={14} /> Save draft</button>
        <Link to="/challenges" className="btn-secondary">Cancel</Link>
        <span className="ml-auto self-center text-xs text-zinc-500" data-testid="draft-status">
          {dirty ? 'Unsaved changes' : draftSavedAt ? `Draft saved ${new Date(draftSavedAt).toLocaleTimeString()}` : ''}
        </span>
      </div>
    </form>
  );
}
