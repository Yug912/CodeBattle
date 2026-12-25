import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseProblemUrl, htmlToText, leetcodeToDraft, codeforcesToDraft, cfDifficulty, ImportError } from '../src/services/importer.js';

// A trimmed copy of LeetCode's real "Two Sum" content (structure matters, not the text)
const LC_TWO_SUM = {
  title: 'Two Sum',
  difficulty: 'Easy',
  isPaidOnly: false,
  metaData: JSON.stringify({ params: [{ name: 'nums', type: 'integer[]' }, { name: 'target', type: 'integer' }] }),
  exampleTestcases: '[2,7,11,15]\n9\n[3,3]\n6',
  topicTags: [{ name: 'Array' }, { name: 'Hash Table' }],
  content:
    '<p>Given an array <code>nums</code> &amp; <code>target</code>, return indices.</p>\n' +
    '<p><strong class="example">Example 1:</strong></p>\n<pre>\n<strong>Input:</strong> nums = [2,7,11,15], target = 9\n<strong>Output:</strong> [0,1]\n<strong>Explanation:</strong> Because nums[0] + nums[1] == 9.\n</pre>\n' +
    '<p><strong class="example">Example 2:</strong></p>\n<div class="example-block"><p><strong>Input:</strong> nums = [3,3], target = 6</p><p><strong>Output:</strong> <span class="example-io">[0,1]</span></p></div>\n' +
    '<p><strong>Constraints:</strong></p>\n<ul><li><code>2 &lt;= nums.length &lt;= 10<sup>4</sup></code></li></ul>\n<p><strong>Follow-up:</strong> Can you do better?</p>',
};

describe('parseProblemUrl', () => {
  it.each([
    ['https://leetcode.com/problems/two-sum/description/', { site: 'leetcode', slug: 'two-sum' }],
    ['leetcode.com/problems/x', null],
    ['https://www.leetcode.com/problems/lru-cache/', { site: 'leetcode', slug: 'lru-cache' }],
    ['https://codeforces.com/problemset/problem/4/A', { site: 'codeforces', contestId: 4, index: 'A' }],
    ['https://codeforces.com/contest/1520/problem/b', { site: 'codeforces', contestId: 1520, index: 'B' }],
    ['https://codeforces.com/contest/1520/problem/D1', { site: 'codeforces', contestId: 1520, index: 'D1' }],
    ['https://example.com/problems/two-sum', null],
    ['https://codeforces.com/blog/entry/1', null],
  ])('%s', (url, expected) => {
    if (expected) expect(parseProblemUrl(url)).toMatchObject(expected);
    else expect(() => parseProblemUrl(url)).toThrow(ImportError);
  });
});

describe('htmlToText', () => {
  it('keeps code/bold, decodes entities, and turns superscripts into ^ even inside code', () => {
    expect(htmlToText('<p><code>1 &lt;= n &lt;= 10<sup>5</sup></code> &amp; <strong>bold</strong></p>')).toBe('`1 <= n <= 10^5` & **bold**');
  });
  it('lists become bullets; images are dropped with a marker', () => {
    expect(htmlToText('<ul><li>a</li><li>b</li></ul><img src="x.png">')).toBe('• a\n• b\n\n[image omitted]');
  });
});

describe('leetcodeToDraft', () => {
  const { draft, warnings } = leetcodeToDraft(LC_TWO_SUM, 'https://leetcode.com/problems/two-sum/');
  it('maps metadata, defaults to unlisted, keeps the source', () => {
    expect(draft).toMatchObject({
      title: 'Two Sum',
      difficulty: 'easy',
      tags: ['array', 'hash-table'],
      visibility: 'unlisted',
      source: { site: 'leetcode', url: 'https://leetcode.com/problems/two-sum/', title: 'Two Sum' },
      hiddenTests: [],
    });
    expect(draft.inputFormat).toMatch(/nums \(integer\[\]\), then target \(integer\)/);
  });
  it('splits statement / constraints and drops the follow-up', () => {
    expect(draft.description).toBe('Given an array `nums` & `target`, return indices.');
    expect(draft.constraints).toBe('• `2 <= nums.length <= 10^4`');
  });
  it('builds stdin samples from both example layouts (pre block and example-block div)', () => {
    expect(draft.samples).toEqual([
      { input: '[2,7,11,15]\n9\n', output: '[0,1]\n', explanation: 'Because nums[0] + nums[1] == 9.' },
      { input: '[3,3]\n6\n', output: '[0,1]\n', explanation: '' },
    ]);
  });
  it('warns about function-signature style and missing hidden tests', () => {
    expect(warnings.join(' ')).toMatch(/function signature/);
    expect(warnings.join(' ')).toMatch(/Hidden tests are not public/);
  });
  it('rejects premium and missing problems', () => {
    expect(() => leetcodeToDraft({ ...LC_TWO_SUM, isPaidOnly: true, content: null })).toThrow(/premium/);
    expect(() => leetcodeToDraft(null)).toThrow(/no problem/);
  });
});

describe('codeforces', () => {
  it('maps rating to difficulty', () => {
    expect([800, 1200, 1500, 1900, 2400, undefined].map(cfDifficulty)).toEqual(['easy', 'easy', 'medium', 'medium', 'hard', 'medium']);
  });
  it('drafts metadata only and asks for the statement', () => {
    const { draft, warnings } = codeforcesToDraft(
      { contestId: 4, index: 'A', name: 'Watermelon', rating: 800, tags: ['brute force', 'math'] },
      'https://codeforces.com/problemset/problem/4/A',
    );
    expect(draft).toMatchObject({ title: 'Watermelon', difficulty: 'easy', tags: ['brute-force', 'math'], description: '', visibility: 'unlisted' });
    expect(draft.source).toMatchObject({ site: 'codeforces', title: '4A. Watermelon', rating: 800 });
    expect(warnings[0]).toMatch(/paste the statement/);
  });
});

describe('POST /challenges/import (network mocked)', async () => {
  const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
  const realFetch = globalThis.fetch;
  beforeAll(setupDB);
  afterAll(teardownDB);
  afterEach(() => vi.unstubAllGlobals());

  it('imports from LeetCode via its GraphQL API and from Codeforces via its official API', async () => {
    vi.stubGlobal('fetch', async (url, opts) => {
      if (String(url).startsWith('https://leetcode.com/graphql')) {
        expect(JSON.parse(opts.body).variables).toEqual({ titleSlug: 'two-sum' });
        return new Response(JSON.stringify({ data: { question: LC_TWO_SUM } }));
      }
      if (String(url).startsWith('https://codeforces.com/api/problemset.problems')) {
        return new Response(JSON.stringify({ status: 'OK', result: { problems: [{ contestId: 4, index: 'A', name: 'Watermelon', rating: 800, tags: ['math'] }] } }));
      }
      return realFetch(url, opts);
    });
    const u = await makeUser('imp');
    const lc = await api().post('/api/challenges/import').set(u.auth).send({ url: 'https://leetcode.com/problems/two-sum/' });
    expect(lc.status).toBe(200);
    expect(lc.body.draft.samples).toHaveLength(2);
    const cf = await api().post('/api/challenges/import').set(u.auth).send({ url: 'https://codeforces.com/contest/4/problem/A' });
    expect(cf.body.draft.title).toBe('Watermelon');
    const bad = await api().post('/api/challenges/import').set(u.auth).send({ url: 'https://example.com/whatever' });
    expect(bad.status).toBe(400);

    // a draft can be completed and saved, keeping its source link
    const created = await api()
      .post('/api/challenges')
      .set(u.auth)
      .send({
        ...lc.body.draft,
        hiddenTests: [{ input: '[1,2]\n3\n', output: '[0,1]\n' }],
      });
    expect(created.status).toBe(201);
    expect(created.body.challenge.source).toMatchObject({ site: 'leetcode', url: 'https://leetcode.com/problems/two-sum/' });
  });

  it('turns an unreachable site into a friendly 400', async () => {
    vi.stubGlobal('fetch', async (url, opts) => {
      if (String(url).includes('leetcode.com/graphql')) throw new TypeError('fetch failed');
      return realFetch(url, opts);
    });
    const u = await makeUser('imp2');
    const res = await api().post('/api/challenges/import').set(u.auth).send({ url: 'https://leetcode.com/problems/two-sum/' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Could not reach/);
  });
});
