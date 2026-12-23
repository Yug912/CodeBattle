import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { classify, readTestZip, writeTestZip } from '../src/lib/testZip';

const zipOf = async (files) => {
  const z = new JSZip();
  for (const [name, text] of Object.entries(files)) z.file(name, text);
  return z.generateAsync({ type: 'uint8array' });
};

describe('classify', () => {
  it.each([
    ['input/input00.txt', { kind: 'in', key: '00' }],
    ['output/output00.txt', { kind: 'out', key: '00' }],
    ['tests/1.in', { kind: 'in', key: '1' }],
    ['1.out', { kind: 'out', key: '1' }],
    ['case7.ans', { kind: 'out', key: 'case7' }],
    ['input_3.txt', { kind: 'in', key: '3' }],
    ['in/01.txt', { kind: 'in', key: '01' }],
    ['out/01.txt', { kind: 'out', key: '01' }],
  ])('%s', (path, expected) => expect(classify(path)).toEqual(expected));

  it.each(['README.md', 'index.txt', 'outline.txt', '__MACOSX/input/._input00.txt', '.DS_Store', 'solution.py'])(
    'ignores %s',
    (path) => expect(classify(path)).toBeNull(),
  );
});

describe('readTestZip', () => {
  it('reads the HackerRank layout in natural order', async () => {
    const data = await zipOf({
      'input/input10.txt': '10\n',
      'input/input2.txt': '2\n',
      'output/output2.txt': '4\n',
      'output/output10.txt': '20\n',
      'README.md': 'hi',
    });
    const { tests, warnings } = await readTestZip(data);
    expect(tests.map((t) => [t.name, t.input, t.output])).toEqual([
      ['2', '2\n', '4\n'],
      ['10', '10\n', '20\n'],
    ]);
    expect(warnings.join(' ')).toMatch(/Ignored 1 file/);
  });

  it('reads .in/.out pairs, keeps inputs without outputs, skips orphan outputs, normalises CRLF', async () => {
    const data = await zipOf({ 'a/1.in': '1\r\n2\r\n', 'a/1.out': '3\r\n', '2.in': '5 5\n', '3.out': 'orphan' });
    const { tests, warnings } = await readTestZip(data);
    expect(tests).toEqual([
      { name: '1', input: '1\n2\n', output: '3\n' },
      { name: '2', input: '5 5\n', output: '' },
    ]);
    expect(warnings.join(' ')).toMatch(/3\.out has no matching input/);
    expect(warnings.join(' ')).toMatch(/1 test\(s\) have no output/);
  });

  it('enforces the 50-test and 256 KB limits', async () => {
    const files = {};
    for (let i = 0; i < 55; i++) {
      files[`${i}.in`] = `${i}\n`;
      files[`${i}.out`] = `${i}\n`;
    }
    const { tests, warnings } = await readTestZip(await zipOf(files));
    expect(tests).toHaveLength(50);
    expect(tests.at(-1).name).toBe('49');
    expect(warnings.join(' ')).toMatch(/first 50 tests/);

    const big = await readTestZip(await zipOf({ '1.in': '1\n', '1.out': '1\n', '2.in': 'x'.repeat(300 * 1024), '2.out': 'y' }));
    expect(big.tests.map((t) => t.name)).toEqual(['1']);
    expect(big.warnings.join(' ')).toMatch(/"2" is over 256 KB/);
  });

  it('explains when nothing matches or the file is not a zip', async () => {
    await expect(readTestZip(await zipOf({ 'notes.md': 'x' }))).rejects.toThrow(/No test cases found/);
    await expect(readTestZip(new TextEncoder().encode('not a zip'))).rejects.toThrow(/not a valid ZIP/);
  });

  it('round-trips through writeTestZip (HackerRank layout)', async () => {
    const original = Array.from({ length: 12 }, (_, i) => ({ input: `${i}\n`, output: `${i * 2}\n` }));
    const blob = await writeTestZip(original);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const names = Object.keys((await JSZip.loadAsync(buf)).files);
    expect(names).toContain('input/input00.txt');
    expect(names).toContain('output/output11.txt');
    const { tests } = await readTestZip(buf);
    expect(tests.map(({ input, output }) => ({ input, output }))).toEqual(original);
  });
});

describe('multi-problem test ZIP', () => {
  it('puts each problem in its own folder, in the import layout', async () => {
    const { writeMultiTestZip, readTestZip } = await import('../src/lib/testZip');
    const JSZip = (await import('jszip')).default;
    const blob = await writeMultiTestZip([
      { name: 'Busy Kennels!', tests: [{ input: '1\n', output: '2\n' }] },
      { name: 'Busy Kennels!', tests: [{ input: '3\n', output: '6\n' }, { input: '4\n', output: '8\n' }] },
    ]);
    const zip = await JSZip.loadAsync(blob);
    const files = Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort();
    expect(files).toEqual([
      'busy-kennels-2/input/input00.txt', 'busy-kennels-2/input/input01.txt', 'busy-kennels-2/output/output00.txt', 'busy-kennels-2/output/output01.txt',
      'busy-kennels/input/input00.txt', 'busy-kennels/output/output00.txt',
    ]);
    expect(await zip.file('busy-kennels-2/output/output01.txt').async('string')).toBe('8\n');
    expect(typeof readTestZip).toBe('function');
  });
});
