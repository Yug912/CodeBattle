/**
 * Contest remix: take 2–4 contests from LeetCode, Codeforces and/or CodeChef, pick random questions across them, and
 * turn each into a NEW CodeBattle problem: an AI (Claude or Adaption Labs) renames and rewrites it (new story, same task,
 * stdin/stdout format) and
 * writes a C++ reference solution and a test generator; our judge then builds the samples and hidden tests.
 *
 * The problems are saved as the host's unlisted challenges. The original link is kept host-only (remixedFrom),
 * so contestants can't look the problem up, while the host can still see and credit the source.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { Problem } from '../models/Problem.js';
import { makeSlug } from '../utils/slug.js';
import { starters } from '../seed/helpers.js';
import { fetchContestQuestions, fetchQuestionDraft, questionKey, creditDifficulty, ImportError } from './importer.js';
import { batch, generateFromProgram } from './testgen.js';
import { logger } from '../utils/logger.js';

export class RemixError extends Error {}

export const MODEL = 'claude-opus-5-5';
const TESTS_PER_PROBLEM = 12;
const LIMITS = { timeLimitMs: 2000, memoryLimitMb: 256 };

export { creditDifficulty };
/** A question's difficulty: normalised questions carry it; bare LeetCode ones have points (credit) */
const qDifficulty = (q) => q.difficulty ?? creditDifficulty(q.credit);
const qKey = (q) => (q.ref ? questionKey(q) : q.titleSlug);

/** Wanted difficulties for n problems, shaped like a weekly round: ~¼ easy, ~½ medium, ~¼ hard */
export function difficultyShape(n) {
  const easy = Math.max(1, Math.round(n / 4));
  const hard = Math.max(1, Math.round(n / 4));
  return [...Array(easy).fill('easy'), ...Array(Math.max(0, n - easy - hard)).fill('medium'), ...Array(hard).fill('hard')].slice(0, n);
}

const shuffle = (a, rng) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Order the pooled questions for picking: for each wanted difficulty, a random question of that difficulty
 * first; then everything else at random (the backups, used when a problem fails to build).
 */
export function orderCandidates(pool, n, rng = Math.random) {
  const left = shuffle([...pool], rng);
  const first = [];
  for (const d of difficultyShape(n)) {
    const i = left.findIndex((q) => qDifficulty(q) === d);
    first.push(...left.splice(i >= 0 ? i : 0, left.length ? 1 : 0));
  }
  return [...first, ...left];
}

// ---------------------------------------------------------------- the Claude rewrite
export const RewriteSchema = z.object({
  title: z.string().describe('A new, original title (2–6 words). Must not reuse words from the original title.'),
  description: z.string().describe('The new statement in Markdown (**bold**, `code`). A fresh story/setting, same computational task.'),
  inputFormat: z.string(),
  outputFormat: z.string(),
  constraints: z.string().describe('Limits that keep the largest input under 200 KB of text'),
  tags: z.array(z.string()).describe('1–4 lowercase algorithm tags, e.g. "greedy", "dp", "graphs"'),
  sampleInputs: z.array(z.string()).describe('2–3 small sample inputs, exactly as stdin, each ending with a newline'),
  sampleExplanation: z.string().describe('A one- or two-sentence explanation of the first sample'),
  solutionCpp: z.string().describe('A correct, efficient C++17 program that reads stdin and prints the answer'),
  generatorCpp: z.string().describe('A C++17 test generator (see the rules)'),
});

const SYSTEM = `You are an experienced competitive-programming problem setter for CodeBattle, a contest platform.
You get a problem from a past contest. Turn it into a problem for a new contest, so that contestants can't search for the original:

- Same computational task, same answer for the same data, and a similar difficulty.
- A NEW title and a NEW story or setting. Rename every variable and object, and write every sentence yourself. Don't copy phrases from the original, and don't mention LeetCode, Codeforces, CodeChef, the original title or the source.
- Programs read stdin and write stdout. If the original is in function form (LeetCode), convert its parameters into a plain input format (counts first, then space-separated values, one record per line; no brackets or quotes). Give the exact output format.
- Constraints may be lowered so the largest input stays under 200 KB of text (for example n ≤ 20000 when values are up to 10^9). Keep them tight enough that a slow solution would still fail.
- sampleInputs: 2–3 small inputs that follow the input format exactly, each ending in a newline. Don't give sample outputs; they are computed from your solution.
- solutionCpp: a correct C++17 program for the new format, using an efficient algorithm (64-bit where sums can overflow). It must read stdin and print only the answer.
- generatorCpp: a C++17 program that reads ONE integer i (the test number, 1, 2, 3, …) from stdin and prints ONE valid test input for the new format, with every constraint respected. Seed a mt19937_64 with i so each test is reproducible. Make tests 1–3 tiny edge cases (smallest n, equal values and so on), every 5th test maximum size, and the rest random of mixed sizes, including worst cases for slow solutions. Keep every input under 200 KB.`;

let client;
const getClient = () => (client ??= new Anthropic());

/** Ask Claude for the rewritten problem. Returns RewriteSchema's shape. */
const sourceText = (draft) =>
  [
    `Original title: ${draft.title}`,
    `Difficulty: ${draft.difficulty}`,
    `Statement:\n${draft.description}`,
    `Constraints:\n${draft.constraints}`,
    ...draft.samples.map((s, i) =>
      draft.notation === 'stdin'
        ? `Example ${i + 1} (already stdin/stdout):\nInput:\n${s.input}\nOutput:\n${s.output}`
        : `Example ${i + 1} (LeetCode notation, one parameter per line):\nInput:\n${s.input}Output: ${s.output}`,
    ),
  ].join('\n\n');

export async function rewriteWithClaude(draft) {
  const source = sourceText(draft);

  let response;
  try {
    response = await getClient().beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high', format: betaZodOutputFormat(RewriteSchema) },
      // on a policy decline, the API retries on a suitable fallback model inside the same call
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: source }],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new RemixError('The Claude API key on the server is invalid. Check ANTHROPIC_API_KEY.');
    if (e instanceof Anthropic.RateLimitError) throw new RemixError('The Claude API is rate-limited right now. Try again in a minute.');
    // e.g. "Your credit balance is too low…": the API's own words are the most useful thing to show the host
    if (e instanceof Anthropic.BadRequestError) throw new RemixError(`The Claude API refused the request: ${e.error?.error?.message ?? e.message}`);
    if (e instanceof Anthropic.APIError) throw new RemixError(`The Claude API returned an error (${e.status ?? 'network'}). Try again.`);
    if (e instanceof Anthropic.AnthropicError) {
      throw new RemixError('Rewriting needs Claude API access on the server: set ANTHROPIC_API_KEY in person-A-backend/.env (or run `ant auth login`) and restart the API.');
    }
    throw e;
  }
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to rewrite this problem');
  if (response.stop_reason === 'max_tokens') throw new Error('the rewrite was cut off (too long)');
  if (!response.parsed_output) throw new Error('the rewrite came back in an unexpected shape');
  return response.parsed_output;
}

// ---------------------------------------------------------------- the Adaption Labs rewrite
// Adaption's Chat Completions endpoint is OpenAI-compatible (https://docs.adaptionlabs.ai).
// Used when ADAPTION_API_KEY is set (or REMIX_PROVIDER=adaption); REMIX_PROVIDER=claude forces Claude.
export const ADAPTION_URL = 'https://api.prod.adaptionlabs.ai/api/v1/chat/completions';
export const adaptionModel = () => process.env.ADAPTION_MODEL || 'glm-5.2';

const rewriteJsonSchema = (() => {
  const { $schema, ...schema } = z.toJSONSchema(RewriteSchema);
  return { ...schema, additionalProperties: false };
})();

/** Pull the JSON object out of a reply, tolerating ```json fences or text around it. */
export function parseJsonReply(text) {
  const t = String(text ?? '').trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf('{');
    const end = t.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('the rewrite came back without JSON');
    return JSON.parse(t.slice(start, end + 1));
  }
}

const ADAPTION_RETRIES = 3;
let sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const _setSleep = (fn) => { sleep = fn; }; // tests

/** How long Adaption asked us to wait: Retry-After header, else "retry after N seconds" in the message, else 60 s. */
export function retryDelayMs(res, reply) {
  const header = Number(res.headers?.get?.('retry-after'));
  if (header > 0) return Math.min(header, 180) * 1000;
  const m = /retry after (\d+)/i.exec(reply?.error?.message ?? reply?.message ?? reply?.detail ?? '');
  return Math.min(m ? Number(m[1]) : 60, 180) * 1000;
}

export async function rewriteWithAdaption(draft, { fetchImpl = fetch } = {}) {
  const key = process.env.ADAPTION_API_KEY;
  if (!key) throw new RemixError('Rewriting with Adaption needs ADAPTION_API_KEY in person-A-backend/.env. Add it and restart the API.');

  const body = JSON.stringify({
        model: adaptionModel(),
        // reasoning models spend most of this on thinking; medium effort keeps a rewrite around 8–10k tokens
    max_completion_tokens: 32000,
    reasoning_effort: process.env.ADAPTION_REASONING_EFFORT || 'medium',
        messages: [
          { role: 'system', content: `${SYSTEM}\n\nReply with ONE JSON object that matches the given schema, and nothing else.` },
          { role: 'user', content: sourceText(draft) },
        ],
    response_format: { type: 'json_schema', json_schema: { name: 'rewritten_problem', schema: rewriteJsonSchema, strict: true } },
  });
  let res;
  let reply;
  for (let attempt = 0; ; attempt++) {
    try {
      res = await fetchImpl(ADAPTION_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body,
        signal: AbortSignal.timeout(480_000),
      });
    } catch (e) {
      throw new RemixError(`Couldn't reach the Adaption API (${e.name === 'TimeoutError' ? 'timed out' : e.message}). Try again.`);
    }
    reply = await res.json().catch(() => ({}));
    // per-user rate limit ("retry after 60 seconds"): wait as told, a few times, before giving up
    if (res.status !== 429 || attempt >= ADAPTION_RETRIES) break;
    await sleep(retryDelayMs(res, reply));
  }

  if (!res.ok) {
    const reason = reply?.error?.message ?? reply?.message ?? reply?.detail ?? `HTTP ${res.status}`;
    if (res.status === 401 || res.status === 403) throw new RemixError(`The Adaption API key was rejected: ${reason}. Check ADAPTION_API_KEY.`);
    if (res.status === 429) throw new RemixError(`The Adaption API is rate-limited or out of credits: ${reason}`);
    if (res.status >= 400 && res.status < 500) throw new RemixError(`The Adaption API refused the request: ${reason}`);
    throw new RemixError(`The Adaption API returned an error (${res.status}). Try again.`);
  }

  const choice = reply.choices?.[0];
  if (choice?.finish_reason === 'length') throw new Error('the rewrite was cut off (too long)');
  if (choice?.finish_reason === 'content_filter') throw new Error('the model declined to rewrite this problem');
  const parsed = RewriteSchema.safeParse(parseJsonReply(choice?.message?.content));
  if (!parsed.success) throw new Error('the rewrite came back in an unexpected shape');
  return parsed.data;
}

/** Which provider rewrites problems: Adaption when its key is set (unless REMIX_PROVIDER=claude), else Claude. */
export function rewriteProvider() {
  const forced = (process.env.REMIX_PROVIDER || '').toLowerCase();
  if (forced === 'claude' || forced === 'adaption') return forced;
  return process.env.ADAPTION_API_KEY ? 'adaption' : 'claude';
}

export const rewriteProblem = (draft) => (rewriteProvider() === 'adaption' ? rewriteWithAdaption(draft) : rewriteWithClaude(draft));

// ---------------------------------------------------------------- building one problem
const clip = (s, n) => String(s ?? '').slice(0, n);

/** Rewrite + build tests + save one problem. Throws (with a reason) if anything about it doesn't work. */
async function buildProblem(q, { userId, rewrite, fetchDraft }) {
  const draft = await fetchDraft(q);
  const r = await rewrite(draft);
  const language = r.language ?? 'cpp'; // Claude always writes C++; tests may pass another language
  const solution = { language, code: r.solutionCpp };
  const generator = { language, code: r.generatorCpp };

  // samples: the solution's own output on the sample inputs
  const sampleInputs = r.sampleInputs.filter((s) => s.trim()).slice(0, 3).map((s) => (s.endsWith('\n') ? s : `${s}\n`));
  if (!sampleInputs.length) throw new Error('no sample inputs');
  const run = await batch({ ...solution, inputs: sampleInputs, ...LIMITS });
  if (run.compileError) throw new Error('the generated solution does not compile');
  const badSample = run.results.findIndex((x) => x.status !== 'OK' || !x.stdout.trim());
  if (badSample >= 0) throw new Error(`the generated solution fails on sample ${badSample + 1}`);
  const samples = sampleInputs.map((input, i) => ({ input, output: run.results[i].stdout, explanation: i === 0 ? clip(r.sampleExplanation, 1000) : '' }));

  const gen = await generateFromProgram({ solution, generator, count: TESTS_PER_PROBLEM, ...LIMITS });
  if (gen.compileError) throw new Error(`the generated ${gen.stage} does not compile`);
  if (gen.tests.length < 3) throw new Error(`only ${gen.tests.length} usable tests (${gen.skipped[0]?.reason ?? 'generator problem'})`);

  const title = clip(r.title, 80);
  const problem = await Problem.create({
    slug: makeSlug(title),
    title,
    difficulty: qDifficulty(q),
    tags: r.tags.map((t) => clip(t.toLowerCase().replace(/[^a-z0-9]+/g, '-'), 20)).filter(Boolean).slice(0, 4),
    description: clip(r.description, 10_000),
    inputFormat: clip(r.inputFormat, 2000),
    outputFormat: clip(r.outputFormat, 2000),
    constraints: clip(r.constraints, 2000),
    samples,
    hiddenTests: gen.tests.map(({ input, output }) => ({ input, output })),
    ...LIMITS,
    starterCode: starters('read the input, solve, print the answer'),
    author: userId,
    visibility: 'unlisted',
    referenceSolution: solution,
    generator,
    remixedFrom: { site: q.site ?? 'leetcode', url: q.url ?? `https://leetcode.com/problems/${q.titleSlug}/`, title: q.title, contest: q.contest },
  });
  return {
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    tests: gen.tests.length,
    slowestMs: gen.maxTimeMs,
    from: { title: q.title, contest: q.contest }, // host-only
  };
}

/**
 * Pool the questions of every contest (de-duplicated) and order them for picking: the first `count` are the picks
 * (shaped easy → hard), the rest are backups. Returns { picks, poolSize }.
 */
export async function planRemix({ contests, count }, { fetchContest = fetchContestQuestions, rng = Math.random } = {}) {
  const lists = await Promise.all(contests.map((c) => fetchContest(c).then((qs) => qs.map((q) => ({ contest: c.label ?? c, ...q })))));
  const seen = new Set();
  const pool = lists.flat().filter((q) => !seen.has(qKey(q)) && seen.add(qKey(q)));
  if (pool.length < count) throw new RemixError(`Those contests have ${pool.length} questions in total. Ask for at most ${pool.length}.`);
  return { picks: orderCandidates(pool, count, rng), poolSize: pool.length };
}

/**
 * Remix contests into `count` new problems. `picks` (from planRemix, with pasted statements for Codeforces) may be
 * passed in; otherwise the contests are planned here. Dependencies are injectable for tests.
 * Returns { problems, failed: {from, reason}[], poolSize }.
 */
export async function remixContests(
  { contests, count, userId, picks, poolSize },
  { fetchContest = fetchContestQuestions, fetchDraft = fetchQuestionDraft, rewrite = rewriteProblem, rng = Math.random } = {},
) {
  // 1. the ordered questions: picks first, backups after
  if (!picks) ({ picks, poolSize } = await planRemix({ contests, count }, { fetchContest, rng }));
  // Codeforces questions can only be used when the host pasted their statement
  const queue = picks.filter((q) => !q.needsStatement || String(q.statement ?? '').trim());
  if (!queue.length) throw new RemixError('Paste the statement of at least one picked Codeforces problem (Codeforces doesn\'t let servers download statements).');

  // 2. build problems in parallel; when one fails, its slot takes the next backup question
  const problems = [];
  const failed = [];
  let authFailure = null;
  let inFlight = 0;
  async function worker() {
    // in-flight work counts too, so we never build more problems than asked for
    while (problems.length + inFlight < count && queue.length && !authFailure) {
      const q = queue.shift();
      inFlight++;
      try {
        problems.push(await buildProblem(q, { userId, rewrite, fetchDraft }));
      } catch (e) {
        if (e instanceof RemixError) authFailure = e; // API key / rate limit: every other question would fail the same way
        const reason = e instanceof ImportError || e instanceof RemixError || e instanceof Error ? e.message : String(e);
        logger.warn({ question: qKey(q), reason }, 'remix: problem skipped');
        failed.push({ from: { title: q.title, contest: q.contest }, reason });
      } finally {
        inFlight--;
      }
    }
  }
  // Adaption's per-user inference limit allows one request at a time; Claude handles several in parallel
  const workers = rewrite === rewriteProblem && rewriteProvider() === 'adaption' ? 1 : count;
  await Promise.all(Array.from({ length: workers }, worker));
  if (authFailure && !problems.length) throw authFailure;

  // P1 = easiest
  const order = { easy: 0, medium: 1, hard: 2 };
  problems.sort((a, b) => order[a.difficulty] - order[b.difficulty]);
  return { problems, failed, poolSize: poolSize ?? picks.length };
}
