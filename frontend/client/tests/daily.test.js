import { describe, expect, it } from 'vitest';
import { dailyProblem, msUntilNextDay } from '../src/lib/daily';

const problems = Array.from({ length: 50 }, (_, i) => ({ slug: `p-${String(i).padStart(2, '0')}`, official: true }));

describe('problem of the day', () => {
  it('is the same all day (UTC) and changes the next day', () => {
    const morning = dailyProblem(problems, new Date('2026-12-15T00:00:01Z'));
    expect(dailyProblem(problems, new Date('2026-12-15T23:59:59Z'))).toBe(morning);
    expect(dailyProblem(problems, new Date('2026-12-16T00:00:01Z'))).not.toBe(morning);
  });

  it('does not depend on list order and only picks official problems', () => {
    const mixed = [...problems, { slug: 'a-community', official: false }];
    const d = new Date('2026-12-15T12:00:00Z');
    expect(dailyProblem([...mixed].reverse(), d)).toBe(dailyProblem(mixed, d));
    for (let day = 0; day < 100; day++) expect(dailyProblem(mixed, new Date(Date.UTC(2026, 0, 1 + day))).official).toBe(true);
    expect(dailyProblem([{ slug: 'x', official: false }])).toBeNull();
  });

  it('counts down to the next UTC midnight', () => {
    expect(msUntilNextDay(Date.parse('2026-12-15T23:00:00Z'))).toBe(3_600_000);
  });
});
