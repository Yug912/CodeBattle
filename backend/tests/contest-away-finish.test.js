import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { Contest } = await import('../src/models/Contest.js');
const { sweepAway } = await import('../src/services/proctoring.js');

beforeAll(async () => {
  await setupDB();
  process.env.PROCTOR_DEDUPE_MS = '0';
});
afterAll(teardownDB);

const SUM = 'a,b=map(int,input().split())\nprint(a+b)';

async function contest(extra = {}) {
  const host = await makeUser('host');
  const res = await api()
    .post('/api/contests')
    .set(host.auth)
    .send({ title: 'Away Cup', startsAt: new Date(Date.now() + 60_000).toISOString(), durationMinutes: 60, problems: [{ slug: 'sum-of-two', points: 100 }], ...extra });
  expect(res.status).toBe(201);
  const slug = res.body.contest.slug;
  const people = [];
  for (const n of ['amy', 'bob']) {
    const u = await makeUser(n);
    await api().post(`/api/contests/${slug}/join`).set(u.auth).send({});
    people.push(u);
  }
  await Contest.updateOne({ slug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });
  const report = (who, type) => api().post(`/api/contests/${slug}/violations`).set(who.auth).send({ type });
  const submit = (who) => api().post('/api/submissions').set(who.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: SUM, contestSlug: slug });
  const awaySince = async (who) => (await Contest.findOne({ slug })).participant(who.user.id)?.awaySince;
  return { host, slug, amy: people[0], bob: people[1], report, submit, awaySince };
}

describe('host rule: away from the tab too long removes you', () => {
  it('checks the setting: 0 (off) or 5–600 seconds, shown in the contest', async () => {
    const host = await makeUser('host');
    const base = { title: 'Rule Cup', startsAt: new Date(Date.now() + 60_000).toISOString(), durationMinutes: 60, problems: [{ slug: 'sum-of-two' }] };
    expect((await api().post('/api/contests').set(host.auth).send({ ...base, maxAwaySec: 2 })).status).toBe(400);
    const ok = await api().post('/api/contests').set(host.auth).send({ ...base, maxAwaySec: 20 });
    expect(ok.body.contest.maxAwaySec).toBe(20);
    expect((await api().post('/api/contests').set(host.auth).send(base)).body.contest.maxAwaySec).toBe(0);
  });

  it('coming back in time keeps you in; each time away is a warning', async () => {
    const t = await contest({ maxAwaySec: 30 });
    expect((await t.report(t.amy, 'tab_hidden')).body).toMatchObject({ counted: true, warnings: 1 });
    expect(await t.awaySince(t.amy)).toBeTruthy();
    const back = await t.report(t.amy, 'back');
    expect(back.body).toMatchObject({ disqualified: false });
    expect(back.body.awayMs).toBeLessThan(30_000);
    expect(await t.awaySince(t.amy)).toBeFalsy();
    // leave → back → leave again: a second warning (it used to be merged when fast)
    expect((await t.report(t.amy, 'window_blur')).body).toMatchObject({ counted: true, warnings: 2 });
  });

  it('coming back too late removes you, with the reason, and blocks submissions', async () => {
    const t = await contest({ maxAwaySec: 10 });
    await t.report(t.amy, 'tab_hidden');
    await Contest.updateOne({ slug: t.slug, 'participants.user': t.amy.user.id }, { $set: { 'participants.$.awaySince': new Date(Date.now() - 11_000) } });
    const back = await t.report(t.amy, 'back');
    expect(back.body).toMatchObject({ disqualified: true, removedFor: 'away' });
    const sub = await t.submit(t.amy);
    expect(sub.status).toBe(403);
    expect(sub.body.error.message).toMatch(/more than 10 seconds/);
    const board = await api().get(`/api/contests/${t.slug}/leaderboard`).set(t.host.auth);
    expect(board.body.rows.find((r) => r.user.id === t.amy.user.id)).toMatchObject({ disqualified: true, removedFor: 'away' });
  });

  it('never coming back (tab closed): the server sweep removes you', async () => {
    const t = await contest({ maxAwaySec: 10 });
    await t.report(t.amy, 'page_unload');
    await t.report(t.bob, 'tab_hidden');
    await Contest.updateOne({ slug: t.slug, 'participants.user': t.amy.user.id }, { $set: { 'participants.$.awaySince': new Date(Date.now() - 20_000) } });
    const removed = vi.fn();
    await sweepAway(Contest, removed);
    const c = await Contest.findOne({ slug: t.slug });
    expect(c.participant(t.amy.user.id)).toMatchObject({ disqualified: true, removedFor: 'away' });
    expect(c.participant(t.bob.user.id).disqualified).toBe(false); // only just left
    expect(removed).toHaveBeenCalledWith(t.slug);
  });

  it('off by default: no away clock', async () => {
    const t = await contest();
    await t.report(t.amy, 'tab_hidden');
    expect(await t.awaySince(t.amy)).toBeFalsy();
  });
});

describe('Submit and leave', () => {
  it('makes the score final: no more submissions, warnings or Dry Runs; still ranked', async () => {
    const t = await contest({ maxAwaySec: 10 });
    expect((await t.submit(t.amy)).body.submission.verdict).toBe('AC');
    const fin = await api().post(`/api/contests/${t.slug}/finish`).set(t.amy.auth);
    expect(fin.status).toBe(200);
    expect(fin.body.score).toBe(100);
    expect(fin.body.finishedAt).toBeTruthy();
    const again = await t.submit(t.amy);
    expect(again.status).toBe(403);
    expect(again.body.error.message).toMatch(/finished this contest/);
    expect((await t.report(t.amy, 'tab_hidden')).body).toMatchObject({ ignored: true, warnings: 0 });
    expect(await t.awaySince(t.amy)).toBeFalsy();
    const me = await api().get(`/api/contests/${t.slug}`).set(t.amy.auth);
    expect(me.body.contest.me.finishedAt).toBeTruthy();
    const row = (await api().get(`/api/contests/${t.slug}/leaderboard`).set(t.host.auth)).body.rows.find((r) => r.user.id === t.amy.user.id);
    expect(row).toMatchObject({ rank: 1, score: 100, finished: true });
    // a second click is harmless
    expect((await api().post(`/api/contests/${t.slug}/finish`).set(t.amy.auth)).status).toBe(200);
  });

  it('is only for joined participants of a running contest', async () => {
    const t = await contest();
    expect((await api().post(`/api/contests/${t.slug}/finish`).set(t.host.auth)).status).toBe(400);
    const stranger = await makeUser('zed');
    expect((await api().post(`/api/contests/${t.slug}/finish`).set(stranger.auth)).status).toBe(403);
  });
});

describe('host lets a removed participant back in', () => {
  it('reinstates with the warnings the host chooses; they can submit again', async () => {
    const t = await contest({ maxWarnings: 3 });
    for (const type of ['tab_hidden', 'window_blur', 'fullscreen_exit']) await t.report(t.amy, type);
    expect((await Contest.findOne({ slug: t.slug })).participant(t.amy.user.id).disqualified).toBe(true);
    expect((await t.submit(t.amy)).status).toBe(403);

    const url = `/api/contests/${t.slug}/participants/${t.amy.user.id}/reinstate`;
    expect((await api().post(url).set(t.amy.auth).send({ warnings: 0 })).status).toBe(403); // not the host
    expect((await api().post(url).set(t.host.auth).send({ warnings: 3 })).status).toBe(400); // would be removed again
    const ok = await api().post(url).set(t.host.auth).send({ warnings: 1 });
    expect(ok.body).toMatchObject({ reinstated: true, warnings: 1 });

    const me = (await api().get(`/api/contests/${t.slug}`).set(t.amy.auth)).body.contest.me;
    expect(me).toMatchObject({ disqualified: false, warnings: 1, removedFor: null });
    expect(me.reinstatedAt).toBeTruthy();
    expect((await t.submit(t.amy)).body.submission.verdict).toBe('AC');
    // two more warnings remove them again
    await t.report(t.amy, 'tab_hidden');
    expect((await t.report(t.amy, 'tab_hidden')).body).toMatchObject({ warnings: 3, disqualified: true });
    expect((await api().post(url).set(t.host.auth).send({ warnings: 0 })).status).toBe(200);
  });

  it("refuses someone who isn't removed, and after the contest ends", async () => {
    const t = await contest();
    const url = `/api/contests/${t.slug}/participants/${t.bob.user.id}/reinstate`;
    expect((await api().post(url).set(t.host.auth).send({ warnings: 0 })).status).toBe(409);
    await Contest.updateOne({ slug: t.slug }, { endsAt: new Date(Date.now() - 1000) });
    expect((await api().post(url).set(t.host.auth).send({ warnings: 0 })).status).toBe(400);
  });
});
