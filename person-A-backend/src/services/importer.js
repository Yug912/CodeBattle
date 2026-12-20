/**
 * Import a problem draft from a LeetCode or Codeforces link.
 *
 * Only official, publicly available endpoints are used. Nothing tries to get around a site's bot protection:
 *  - LeetCode: the public GraphQL API (title, statement, examples, difficulty, tags)
 *  - Codeforces: the official API (name, tags, rating). Codeforces does not let servers download statements,
 *    so the author pastes the statement and samples themselves.
 * Neither site publishes hidden tests. The result is a DRAFT for the challenge editor and is never saved automatically.
 * Statements belong to their sites: drafts default to "unlisted" and keep a source link.
 */

const UA = 'CodeBattle-Importer/1.0 (+self-hosted coding platform)';
const TIMEOUT_MS = 8000;

export class ImportError extends Error {}

/** Recognise supported URLs. Returns { site, ... } or throws ImportError. */
export function parseProblemUrl(raw) {
  let url;
  try {
    url = new URL(String(raw).trim());
  } catch {
    throw new ImportError('That is not a valid URL');
  }
  const host = url.hostname.replace(/^www\./, '').toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'leetcode.com' || host === 'leetcode.cn') {
    const i = parts.indexOf('problems');
    if (i >= 0 && parts[i + 1] && /^[a-z0-9-]+$/.test(parts[i + 1])) {
      return { site: 'leetcode', slug: parts[i + 1], url: `https://leetcode.com/problems/${parts[i + 1]}/` };
    }
  }
  if (host === 'codeforces.com' || host === 'm1.codeforces.com' || host === 'mirror.codeforces.com') {
    // /problemset/problem/4/A · /contest/4/problem/A
    let contestId;
    let index;
    if (parts[0] === 'problemset' && parts[1] === 'problem') [contestId, index] = [parts[2], parts[3]];
    if (parts[0] === 'contest' && parts[2] === 'problem') [contestId, index] = [parts[1], parts[3]];
    if (contestId && /^\d+$/.test(contestId) && index && /^[A-Za-z]\d?$/.test(index)) {
      index = index.toUpperCase();
      return { site: 'codeforces', contestId: Number(contestId), index, url: `https://codeforces.com/problemset/problem/${contestId}/${index}` };
    }
  }
  throw new ImportError('Paste a LeetCode problem link (leetcode.com/problems/…) or a Codeforces one (codeforces.com/problemset/problem/…/…)');
}

// ---------------------------------------------------------------- HTML → our mini-markdown
const ENTITIES = { nbsp: ' ', lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", le: '≤', ge: '≥', ne: '≠', times: '×', minus: '−', hellip: '…', rarr: '→', larr: '←' };
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);

/** Converts LeetCode-style HTML into the plain text + **bold** + `code` that our problem pages render. */
export function htmlToText(html = '') {
  return decode(
    html
      .replace(/\r/g, '')
      .replace(/<sup>([\s\S]*?)<\/sup>/gi, '^$1')
      .replace(/<sub>([\s\S]*?)<\/sub>/gi, '_$1')
      .replace(/<pre>([\s\S]*?)<\/pre>/gi, (_, body) => `\n\n${body.replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, '**$2**').replace(/<[^>]+>/g, '').trim()}\n\n`)
      .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, (_, _t, body) => `**${body.replace(/<[^>]+>/g, '').trim()}**`)
      .replace(/<code>([\s\S]*?)<\/code>/gi, (_, body) => `\`${body.replace(/<[^>]+>/g, '')}\``)
      .replace(/<li>/gi, '\n• ')
      .replace(/<\/(p|div|ul|ol|h\d)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<img[^>]*>/gi, '[image omitted]')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\*\*\*\*/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const toTags = (names) =>
  [...new Set(names.map((n) => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20)).filter(Boolean))].slice(0, 5);

async function getJson(url, init = {}) {
  let res;
  try {
    res = await fetch(url, { ...init, headers: { 'user-agent': UA, ...(init.headers ?? {}) }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new ImportError('Could not reach the problem site. Try again in a moment.');
  }
  if (!res.ok) throw new ImportError(`The problem site answered ${res.status}. Try again later.`);
  return res.json();
}

// ---------------------------------------------------------------- LeetCode
const LC_QUERY = `query q($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    title titleSlug difficulty isPaidOnly content exampleTestcases metaData
    topicTags { name }
  }
}`;

/** Turns a LeetCode GraphQL `question` into a challenge draft (pure, so it's unit-tested without network). */
export function leetcodeToDraft(q, url) {
  if (!q) throw new ImportError('LeetCode has no problem at that link');
  if (q.isPaidOnly || !q.content) throw new ImportError('That LeetCode problem is premium-only, so its statement is not public');
  const text = htmlToText(q.content);

  // Split statement / examples / constraints
  const exAt = text.search(/(?:\*\*)?Example 1:?(?:\*\*)?/);
  const conAt = text.search(/\*\*Constraints:?\*\*/i);
  const description = (exAt >= 0 ? text.slice(0, exAt) : conAt >= 0 ? text.slice(0, conAt) : text).trim();
  const constraints = conAt >= 0 ? text.slice(conAt).replace(/\*\*Constraints:?\*\*/i, '').split(/\*\*Follow/i)[0].trim() : '';

  let params = [];
  try {
    params = JSON.parse(q.metaData || '{}').params ?? [];
  } catch {
    /* old problems: no metadata */
  }
  const perCase = Math.max(params.length, 1);

  // Example inputs come from exampleTestcases (one parameter per line); outputs from the "Output:" lines
  const inputLines = (q.exampleTestcases ?? '').split('\n');
  const unwrap = (v) => v.trim().replace(/^\*\*|\*\*$/g, '').replace(/^`|`$/g, '').trim();
  const outputs = [...text.matchAll(/(?:\*\*)?Output:?(?:\*\*)?[ \t]*([^\n]*)/g)].map((m) => unwrap(m[1]));
  const explanations = [...text.matchAll(/(?:\*\*)?Explanation:?(?:\*\*)?\s*([\s\S]*?)(?=\n\s*\n|\*\*Example|\*\*Constraints|$)/g)].map((m) => m[1].trim());
  const samples = [];
  for (let i = 0; i * perCase < inputLines.length && i < 5; i++) {
    const input = inputLines.slice(i * perCase, (i + 1) * perCase).join('\n');
    if (!input.trim() || outputs[i] === undefined) continue;
    samples.push({ input: `${input}\n`, output: `${outputs[i]}\n`, explanation: (explanations[i] ?? '').slice(0, 1000) });
  }

  const paramDesc = params.length
    ? params.map((p) => `${p.name} (${p.type})`).join(', then ')
    : 'the parameters';
  const warnings = [
    'LeetCode problems are written for a function signature. Here each parameter is one line of stdin in LeetCode notation, e.g. [1,2,3] for an array. Adjust the input format if you prefer something else.',
    'Hidden tests are not public. Add your own, or write a reference solution and use "Fill empty outputs".',
  ];
  if (!samples.length) warnings.push('No examples could be extracted. Please add at least one sample.');

  return {
    draft: {
      title: q.title.slice(0, 80),
      difficulty: (q.difficulty ?? 'Medium').toLowerCase(),
      tags: toTags((q.topicTags ?? []).map((t) => t.name)),
      description: description.slice(0, 10_000),
      inputFormat: `One line per parameter: ${paramDesc}. Values use LeetCode notation.`,
      outputFormat: 'The return value, in LeetCode notation (exactly as in the examples).',
      constraints: constraints.slice(0, 2000),
      samples,
      hiddenTests: [],
      visibility: 'unlisted',
      source: { site: 'leetcode', url, title: q.title },
    },
    warnings,
  };
}

async function leetcodeGraphql(query, variables, referer) {
  const data = await getJson('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', referer },
    body: JSON.stringify({ query, variables }),
  });
  return data?.data;
}

/** One LeetCode question by its slug, as a draft (statement split into parts, examples in LeetCode notation) */
export async function fetchLeetCodeDraft(titleSlug) {
  const url = `https://leetcode.com/problems/${titleSlug}/`;
  const data = await leetcodeGraphql(LC_QUERY, { titleSlug }, url);
  return leetcodeToDraft(data?.question, url);
}

/** "weekly-contest-400", "biweekly-contest-130" or a contest link → contest slug, or null */
export function parseContestRef(raw) {
  const s = String(raw ?? '').trim().toLowerCase();
  const m = s.match(/(?:^|\/contest\/)((?:bi)?weekly-contest-\d{1,4})(?:[/?#]|$)/);
  return m ? m[1] : null;
}

const LC_CONTEST_QUERY = `query q($contestSlug: String!) {
  contestQuestionList(contestSlug: $contestSlug) { title titleSlug credit }
}`;

/** The questions of a LeetCode contest: { title, titleSlug, credit }[] (credit = points, 3 for Q1 … 7 for a hard Q4) */
export async function fetchLeetCodeContest(contestSlug) {
  const data = await leetcodeGraphql(LC_CONTEST_QUERY, { contestSlug }, `https://leetcode.com/contest/${contestSlug}/`);
  const list = data?.contestQuestionList;
  if (!Array.isArray(list) || !list.length) throw new ImportError(`LeetCode has no contest "${contestSlug}" (or it has no public questions yet)`);
  return list;
}

async function importLeetCode({ slug, url }) {
  const data = await getJson('https://leetcode.com/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', referer: url },
    body: JSON.stringify({ query: LC_QUERY, variables: { titleSlug: slug } }),
  });
  return leetcodeToDraft(data?.data?.question, url);
}

// ---------------------------------------------------------------- Codeforces
/** Codeforces rating → our difficulty */
export const cfDifficulty = (rating) => (!rating ? 'medium' : rating <= 1200 ? 'easy' : rating <= 1900 ? 'medium' : 'hard');

export function codeforcesToDraft(problem, url) {
  if (!problem) throw new ImportError('Codeforces has no problem at that link');
  return {
    draft: {
      title: problem.name.slice(0, 80),
      difficulty: cfDifficulty(problem.rating),
      tags: toTags(problem.tags ?? []),
      description: '',
      inputFormat: '',
      outputFormat: '',
      constraints: '',
      samples: [{ input: '', output: '', explanation: '' }],
      hiddenTests: [],
      visibility: 'unlisted',
      source: { site: 'codeforces', url, title: `${problem.contestId}${problem.index}. ${problem.name}`, rating: problem.rating ?? null },
    },
    warnings: [
      "Codeforces doesn't allow its statements to be downloaded automatically, so the name, tags and difficulty were imported. Open the original (link above) and paste the statement, formats and samples.",
      'Codeforces problems already use stdin/stdout, so the samples can be pasted as they are.',
      'Hidden tests are not public. Add your own, or write a reference solution and use "Fill empty outputs".',
    ],
  };
}

// The official problem list (~2 MB, ~11k problems), cached in memory for 6 hours
let cfCache = { at: 0, byKey: null };
async function codeforcesProblems() {
  if (cfCache.byKey && Date.now() - cfCache.at < 6 * 3600_000) return cfCache.byKey;
  const data = await getJson('https://codeforces.com/api/problemset.problems');
  if (data.status !== 'OK') throw new ImportError(data.comment || 'Codeforces API error');
  cfCache = { at: Date.now(), byKey: new Map(data.result.problems.map((p) => [`${p.contestId}${p.index}`, p])) };
  return cfCache.byKey;
}

async function importCodeforces({ contestId, index, url }) {
  const byKey = await codeforcesProblems();
  return codeforcesToDraft(byKey.get(`${contestId}${index}`), url);
}

export async function importProblem(rawUrl) {
  const target = parseProblemUrl(rawUrl);
  return target.site === 'leetcode' ? importLeetCode(target) : importCodeforces(target);
}
