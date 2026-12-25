/**
 * Test-case ZIP import/export (Day 6). Runs entirely in the browser.
 *
 * Accepted layouts (mixed is fine, folders anywhere in the zip are allowed):
 *   input/input00.txt  + output/output00.txt     (HackerRank)
 *   1.in + 1.out  |  1.in + 1.ans  |  case1.in + case1.out
 *   input1.txt + output1.txt
 *   in/01.txt + out/01.txt   (folder named in/input and out/output, same file names)
 * An input without an output is kept (fill it later from the reference solution).
 * An output without an input is skipped with a warning.
 */
import JSZip from 'jszip';

export const LIMITS = {
  maxZipBytes: 20 * 1024 * 1024, // refuse giant archives before unzipping
  maxTests: 50,
  maxTestBytes: 256 * 1024,
  maxTotalBytes: 1_800_000,
};

const OUT_EXT = new Set(['out', 'ans', 'a', 'ok', 'expected']);
const IN_DIRS = new Set(['in', 'input', 'inputs']);
const OUT_DIRS = new Set(['out', 'output', 'outputs']);

/** Classify one path → { kind: 'in'|'out', key } or null if it isn't a test file */
export function classify(path) {
  const parts = path.split('/').filter(Boolean);
  const file = parts.at(-1);
  if (!file || file.startsWith('.') || parts.includes('__MACOSX')) return null;
  const dot = file.lastIndexOf('.');
  const base = (dot > 0 ? file.slice(0, dot) : file).toLowerCase();
  const ext = dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
  const dir = (parts.at(-2) ?? '').toLowerCase();

  // 1.in / 1.out / 1.ans
  if (ext === 'in') return { kind: 'in', key: base };
  if (OUT_EXT.has(ext)) return { kind: 'out', key: base };

  // input00.txt / output00.txt (HackerRank), input_1.txt, output-1.txt
  // (short "in"/"out" prefixes need a number after them, so "index.txt" or "outline.txt" aren't mistaken for tests)
  const m = base.match(/^(input|output)[-_ ]?(.+)$/) ?? base.match(/^(in|out)[-_ ]?(\d.*)$/);
  if (m) return { kind: m[1].startsWith('in') ? 'in' : 'out', key: m[2] };

  // in/01.txt + out/01.txt
  if (IN_DIRS.has(dir)) return { kind: 'in', key: base };
  if (OUT_DIRS.has(dir)) return { kind: 'out', key: base };
  return null;
}

/** Natural sort so 2 < 10 and 00 < 01 */
const natural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

/** Normalise line endings, so Windows-made zips compare cleanly */
const clean = (s) => s.replace(/\r\n?/g, '\n');

/**
 * @param {Blob|ArrayBuffer|Uint8Array} data
 * @returns {Promise<{ tests: {input, output, name}[], warnings: string[] }>}
 */
export async function readTestZip(data) {
  const size = data.size ?? data.byteLength ?? 0;
  if (size > LIMITS.maxZipBytes) throw new Error(`ZIP is too large (max ${LIMITS.maxZipBytes / 1024 / 1024} MB)`);
  let zip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error('That file is not a valid ZIP archive');
  }

  const groups = new Map(); // key -> { in?: {path, text}, out?: {path, text} }
  const warnings = [];
  const ignored = [];
  const entries = Object.values(zip.files).filter((f) => !f.dir);

  for (const f of entries) {
    const c = classify(f.name);
    if (!c) {
      if (!f.name.includes('__MACOSX') && !f.name.split('/').pop().startsWith('.')) ignored.push(f.name);
      continue;
    }
    const g = groups.get(c.key) ?? {};
    if (g[c.kind]) {
      warnings.push(`Two ${c.kind === 'in' ? 'inputs' : 'outputs'} for "${c.key}": kept ${g[c.kind].path}, skipped ${f.name}`);
      continue;
    }
    g[c.kind] = { path: f.name, text: clean(await f.async('string')) };
    groups.set(c.key, g);
  }
  if (ignored.length) warnings.push(`Ignored ${ignored.length} file(s) that don't look like tests: ${ignored.slice(0, 3).join(', ')}${ignored.length > 3 ? '…' : ''}`);

  const tests = [];
  let total = 0;
  for (const key of [...groups.keys()].sort(natural)) {
    const g = groups.get(key);
    if (!g.in) {
      warnings.push(`Output ${g.out.path} has no matching input, so it was skipped`);
      continue;
    }
    const input = g.in.text;
    const output = g.out?.text ?? '';
    if (input.length > LIMITS.maxTestBytes || output.length > LIMITS.maxTestBytes) {
      warnings.push(`"${key}" is over 256 KB, so it was skipped`);
      continue;
    }
    if (tests.length >= LIMITS.maxTests) {
      warnings.push(`Only the first ${LIMITS.maxTests} tests were imported (the limit)`);
      break;
    }
    if (total + input.length + output.length > LIMITS.maxTotalBytes) {
      warnings.push('Stopped importing: all tests together must stay under ~1.8 MB');
      break;
    }
    total += input.length + output.length;
    tests.push({ name: key, input, output });
  }
  if (!tests.length) {
    throw new Error('No test cases found. Use input/input00.txt + output/output00.txt, or 1.in + 1.out.');
  }
  const missing = tests.filter((t) => !t.output).length;
  if (missing) warnings.push(`${missing} test(s) have no output yet. Use "Fill empty outputs" with your reference solution.`);
  return { tests, warnings };
}

/** Build a HackerRank-style zip: input/input00.txt + output/output00.txt */
export async function writeTestZip(tests) {
  const zip = new JSZip();
  const width = Math.max(2, String(tests.length - 1).length);
  tests.forEach((t, i) => {
    const n = String(i).padStart(width, '0');
    zip.file(`input/input${n}.txt`, t.input);
    zip.file(`output/output${n}.txt`, t.output ?? '');
  });
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/** One ZIP with a folder per problem ({ name, tests }[]), each folder in the same layout as writeTestZip */
export async function writeMultiTestZip(problems) {
  const zip = new JSZip();
  const used = new Set();
  for (const { name, tests } of problems) {
    let dir = slugName(name);
    for (let k = 2; used.has(dir); k++) dir = `${slugName(name)}-${k}`;
    used.add(dir);
    const width = Math.max(2, String(tests.length - 1).length);
    tests.forEach((t, i) => {
      const n = String(i).padStart(width, '0');
      zip.file(`${dir}/input/input${n}.txt`, t.input);
      zip.file(`${dir}/output/output${n}.txt`, t.output ?? '');
    });
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

/** "Busy Kennels!" → "busy-kennels" (file-name safe) */
export const slugName = (s) => String(s || 'problem').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'problem';

/** Save a blob as a file download */
export function downloadBlob(blob, fileName) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
