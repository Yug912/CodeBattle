import { describe, expect, it } from 'vitest';
import { formatClock, miniMarkdown } from '../src/lib/format';
import { drafts } from '../src/lib/drafts';

describe('miniMarkdown', () => {
  it('escapes HTML before formatting (no XSS)', () => {
    const html = miniMarkdown('<img src=x onerror=alert(1)> **bold** `a<b`');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<code>a&lt;b</code>');
  });
  it('splits paragraphs', () => {
    expect(miniMarkdown('a\n\nb')).toBe('<p>a</p><p>b</p>');
  });
});

describe('formatClock', () => {
  it('formats mm:ss and never goes negative', () => {
    expect(formatClock(61_000)).toBe('01:01');
    expect(formatClock(900_000)).toBe('15:00');
    expect(formatClock(-5)).toBe('00:00');
    expect(formatClock(1)).toBe('00:01'); // rounds up, so 00:00 only when time is truly up
  });
});

describe('drafts', () => {
  it('saves per scope, problem and language', () => {
    drafts.save('ROOM1', 'sum', 'python', 'print(1)');
    drafts.save('practice', 'sum', 'python', 'print(2)');
    expect(drafts.load('ROOM1', 'sum', 'python')).toBe('print(1)');
    expect(drafts.load('practice', 'sum', 'python')).toBe('print(2)');
    expect(drafts.load('ROOM1', 'sum', 'cpp')).toBeNull();
    drafts.clear('ROOM1', 'sum', 'python');
    expect(drafts.load('ROOM1', 'sum', 'python')).toBeNull();
  });
});
