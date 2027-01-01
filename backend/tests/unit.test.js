import { describe, expect, it, vi } from 'vitest';
import { eloDeltas, expectedScore } from '../src/services/elo.js';
import { normalizeOutput, outputsMatch } from '../src/judge/compare.js';
import { JobQueue, JudgeBusyError } from '../src/judge/queue.js';
import { buildProblemDocs } from '../src/seed/problems.js';

describe('elo', () => {
  it('equal ratings: win = +16/-16, draw = 0', () => {
    expect(eloDeltas(1200, 1200, 1)).toEqual({ a: 16, b: -16 });
    expect(eloDeltas(1200, 1200, 0.5)).toEqual({ a: 0, b: 0 });
  });
  it('underdog gains more than favourite', () => {
    expect(eloDeltas(1000, 1400, 1).a).toBeGreaterThan(eloDeltas(1400, 1000, 1).a);
  });
  it('is zero-sum and never goes below the floor', () => {
    const d = eloDeltas(1500, 1310, 0);
    expect(d.a + d.b).toBe(0);
    expect(110 + eloDeltas(110, 1200, 0).a).toBeGreaterThanOrEqual(100);
    expect(Object.is(eloDeltas(110, 1200, 0).a, -0)).toBe(false);
  });
  it('expected scores sum to 1', () => {
    expect(expectedScore(1300, 1100) + expectedScore(1100, 1300)).toBeCloseTo(1);
  });
});

describe('output comparison', () => {
  it('ignores CRLF, trailing spaces and trailing blank lines', () => {
    expect(normalizeOutput('1 2  \r\n3\n\n\n')).toBe('1 2\n3');
    expect(outputsMatch('5\n', '5')).toBe(true);
  });
  it('is strict about content and leading whitespace', () => {
    expect(outputsMatch('5', '6')).toBe(false);
    expect(outputsMatch(' 5', '5')).toBe(false);
  });
});

describe('job queue', () => {
  it('respects concurrency and rejects when full', async () => {
    const q = new JobQueue({ concurrency: 1, maxPending: 1 });
    let release;
    const first = q.run(() => new Promise((r) => (release = r)));
    const second = q.run(async () => 'second');
    await expect(q.run(async () => 'third')).rejects.toBeInstanceOf(JudgeBusyError);
    expect(q.stats()).toMatchObject({ active: 1, waiting: 1, rejected: 1 });
    release('first');
    await expect(first).resolves.toBe('first');
    await expect(second).resolves.toBe('second');
  });
});

describe('job queue priority', () => {
  it('runs interactive jobs before background ones, and never refuses background jobs', async () => {
    const q = new JobQueue({ concurrency: 1, maxPending: 1 });
    const order = [];
    let release;
    const first = q.run(() => new Promise((r) => (release = r)));
    const bg = [1, 2, 3].map((i) => q.run(async () => order.push(`bg${i}`), { background: true }));
    const run = q.run(async () => order.push('run'));
    expect(q.stats()).toMatchObject({ active: 1, waiting: 1, background: 3 });
    await vi.waitFor(() => expect(release).toBeTypeOf('function')); // the first job has started
    release();
    await Promise.all([first, run, ...bg]);
    expect(order).toEqual(['run', 'bg1', 'bg2', 'bg3']);
  });
});

describe('seed', () => {
  it('builds every problem with hidden tests and all starter languages', () => {
    const docs = buildProblemDocs();
    expect(docs).toHaveLength(257);
    expect(docs.filter((d) => d.pool === "weekly")).toHaveLength(80); // weekly-contest reserve (20 weeks)
    expect(new Set(docs.map((d) => d.slug)).size).toBe(257); // slugs are unique
    for (const d of docs) {
      expect(d.hiddenTests.length).toBeGreaterThan(5);
      expect(Object.keys(d.starterCode).sort()).toEqual(['cpp', 'java', 'javascript', 'python']);
    }
  });
  it('is deterministic', () => {
    expect(buildProblemDocs()[2].hiddenTests).toEqual(buildProblemDocs()[2].hiddenTests);
  });
});
