import { describe, it, expect, afterEach } from 'vitest';
import { rewriteWithAdaption, rewriteProvider, parseJsonReply, retryDelayMs, _setSleep, ADAPTION_URL, RemixError } from '../src/services/remix.js';

const draft = { title: 'Two Sum', difficulty: 'easy', description: 'Find two numbers.', constraints: 'n <= 10', samples: [{ input: '[1,2]\n3\n', output: '[0,1]' }] };
const good = {
  title: 'Paired Lanterns', description: 'A story.', inputFormat: 'n then values', outputFormat: 'two indices', constraints: 'n <= 1000',
  tags: ['hashing'], sampleInputs: ['2\n1 2\n3\n'], sampleExplanation: 'Because.', solutionCpp: 'int main(){}', generatorCpp: 'int main(){}',
  exampleInputs: ['2\n1 2\n3\n'], multipleAnswers: false, smallGeneratorCpp: 'int main(){}',
};
const fakeFetch = (status, body, calls = []) => async (url, init) => {
  calls.push({ url, init });
  return { ok: status < 400, status, json: async () => body };
};
const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe('Adaption rewrite provider', () => {
  it('sends an OpenAI-style request with a JSON schema and returns the parsed problem', async () => {
    process.env.ADAPTION_API_KEY = 'test-key';
    const calls = [];
    const out = await rewriteWithAdaption(draft, { fetchImpl: fakeFetch(200, { choices: [{ finish_reason: 'stop', message: { content: '```json\n' + JSON.stringify(good) + '\n```' } }] }, calls) });
    expect(out.title).toBe('Paired Lanterns');
    expect(calls[0].url).toBe(ADAPTION_URL);
    expect(calls[0].init.headers.authorization).toBe('Bearer test-key');
    const body = JSON.parse(calls[0].init.body);
    expect(body.model).toBe('glm-5.2');
    expect(body.reasoning_effort).toBe('medium');
    expect(body.response_format.type).toBe('json_schema');
    expect(body.response_format.json_schema.schema.required).toContain('solutionCpp');
    expect(body.messages[1].content).toContain('Two Sum');
  });

  it("passes the API's reason through on errors", async () => {
    process.env.ADAPTION_API_KEY = 'bad';
    await expect(rewriteWithAdaption(draft, { fetchImpl: fakeFetch(401, { error: { message: 'Invalid API key' } }) })).rejects.toThrow(/rejected: Invalid API key/);
    await expect(rewriteWithAdaption(draft, { fetchImpl: fakeFetch(402, { detail: 'Insufficient credits' }) })).rejects.toThrow(/Insufficient credits/);
  });

  it('rejects malformed replies and a missing key', async () => {
    process.env.ADAPTION_API_KEY = 'k';
    await expect(rewriteWithAdaption(draft, { fetchImpl: fakeFetch(200, { choices: [{ message: { content: '{"title":"x"}' } }] }) })).rejects.toThrow(/unexpected shape/);
    delete process.env.ADAPTION_API_KEY;
    await expect(rewriteWithAdaption(draft, { fetchImpl: fakeFetch(200, {}) })).rejects.toBeInstanceOf(RemixError);
  });

  it('picks the provider from the environment', () => {
    delete process.env.ADAPTION_API_KEY; delete process.env.REMIX_PROVIDER;
    expect(rewriteProvider()).toBe('claude');
    process.env.ADAPTION_API_KEY = 'k';
    expect(rewriteProvider()).toBe('adaption');
    process.env.REMIX_PROVIDER = 'claude';
    expect(rewriteProvider()).toBe('claude');
  });

  it('parses JSON with surrounding text', () => {
    expect(parseJsonReply('Here you go: {"a":1} done')).toEqual({ a: 1 });
  });

  it('waits and retries when rate-limited', async () => {
    process.env.ADAPTION_API_KEY = 'k';
    const waits = [];
    _setSleep(async (ms) => { waits.push(ms); });
    let n = 0;
    const fetchImpl = async () => (++n < 3
      ? { ok: false, status: 429, json: async () => ({ error: { message: 'Inference rate limit reached for this user; retry after 7 seconds' } }) }
      : { ok: true, status: 200, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(good) } }] }) });
    expect((await rewriteWithAdaption(draft, { fetchImpl })).title).toBe('Paired Lanterns');
    expect(waits).toEqual([7000, 7000]);
    // gives up after the retries are used
    n = -100;
    await expect(rewriteWithAdaption(draft, { fetchImpl })).rejects.toThrow(/rate-limited/);
    expect(retryDelayMs({ headers: new Map([['retry-after', '20']]) }, {})).toBe(20000);
  });
});
