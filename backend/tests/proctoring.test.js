import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const realtime = await import('../src/services/realtime.js');
const { Contest } = await import('../src/models/Contest.js');

beforeAll(setupDB);
afterAll(teardownDB);

const SUM = 'a,b=map(int,input().split())\nprint(a+b)';
const startNow = (slug) =>
  Contest.updateOne({ slug }, { startsAt: new Date(Date.now() - 1000), endsAt: new Date(Date.now() + 3600_000) });

describe('proctored contests', () => {
  let host;
  let ann;
  let ben;
  let slug;
  const report = (who, type) => api().post(`/api/contests/${slug}/violations`).set(who.auth).send({ type });
  const submit = (who) =>
    api().post('/api/submissions').set(who.auth).send({ problemSlug: 'sum-of-two', language: 'python', code: SUM, contestSlug: slug });

  beforeAll(async () => {
    process.env.PROCTOR_DEDUPE_MS = '0';
    host = await makeUser('hst');
    ann = await makeUser('ann');
    ben = await makeUser('ben');
    const res = await api()
      .post('/api/contests')
      .set(host.auth)
      .send({
        title: 'Proctored Round',
        startsAt: new Date(Date.now() + 60_000).toISOString(),
        durationMinutes: 60,
        problems: [{ slug: 'sum-of-two', points: 100 }],
      });
    slug = res.body.contest.slug;
    expect(res.body.contest).toMatchObject({ proctored: true, maxWarnings: 3 }); // on by default
    await api().post(`/api/contests/${slug}/join`).set(ann.auth).send({});
    await api().post(`/api/contests/${slug}/join`).set(ben.auth).send({});
  });

  it('ignores violations before the contest starts, and rejects non-participants', async () => {
    expect((await report(ann, 'fullscreen_exit')).body).toMatchObject({ ignored: true, warnings: 0 });
    expect((await report(host, 'fullscreen_exit')).status).toBe(403);
    expect((await report(ann, 'nonsense')).status).toBe(400);
    await startNow(slug);
  });

  it('copy/paste attempts are logged but are not warnings', async () => {
    const res = await report(ann, 'copy_paste');
    expect(res.body).toMatchObject({ warnings: 0, counted: false, disqualified: false });
  });

  it('counts warnings and tells the client how many remain', async () => {
    expect((await report(ann, 'fullscreen_exit')).body).toMatchObject({ warnings: 1, maxWarnings: 3, counted: true });
    const me = (await api().get(`/api/contests/${slug}`).set(ann.auth)).body.contest.me;
    expect(me).toEqual({ warnings: 1, disqualified: false, removedFor: null, finishedAt: null, reinstatedAt: null });
  });

  it('merges events that arrive together (Esc fires several at once)', async () => {
    // make the previous warning "old" so the first of this burst counts
    await Contest.updateOne({ slug, 'participants.user': ann.user.id }, { $set: { 'participants.$.lastViolationAt': new Date(Date.now() - 120_000) } });
    process.env.PROCTOR_DEDUPE_MS = '60000';
    const a = await report(ann, 'tab_hidden');
    const b = await report(ann, 'window_blur');
    expect(a.body).toMatchObject({ warnings: 2, counted: true });
    expect(b.body).toMatchObject({ warnings: 2, counted: false });
    process.env.PROCTOR_DEDUPE_MS = '0';
  });

  it('third warning disqualifies: no submit, no rejoin, ranked last as DQ, host is notified', async () => {
    expect((await submit(ann)).status).toBe(201); // still allowed at 2 warnings
    const res = await report(ann, 'left_page');
    expect(res.body).toMatchObject({ warnings: 3, disqualified: true });
    expect(realtime.notifyContestUpdate).toHaveBeenCalledWith(slug);

    const blocked = await submit(ann);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.message).toMatch(/removed/);
    expect((await api().post(`/api/contests/${slug}/join`).set(ann.auth).send({})).status).toBe(403);
    expect((await report(ann, 'fullscreen_exit')).body).toMatchObject({ ignored: true, warnings: 3 });

    await submit(ben); // same score as ann (100), but DQ must still sink ann below ben
    const lb = await api().get(`/api/contests/${slug}/leaderboard`).set(ben.auth);
    expect(lb.body.rows.map((r) => [r.user.username, r.rank, r.disqualified])).toEqual([
      [ben.user.username, 1, false],
      [ann.user.username, null, true],
    ]);
    expect(lb.body.rows[0].warnings).toBeUndefined(); // only the host sees warnings

    const hostView = await api().get(`/api/contests/${slug}/leaderboard`).set(host.auth);
    const annRow = hostView.body.rows.find((r) => r.user.id === ann.user.id);
    expect(annRow.warnings).toBe(3);
    expect(annRow.events.map((e) => e.type)).toEqual(
      expect.arrayContaining(['copy_paste', 'fullscreen_exit', 'tab_hidden', 'window_blur', 'left_page']),
    );
  });

  it('survives concurrent reports without losing a warning', async () => {
    const results = await Promise.all([report(ben, 'fullscreen_exit'), report(ben, 'tab_hidden')]);
    expect(results.every((r) => r.status === 200)).toBe(true);
    const me = (await api().get(`/api/contests/${slug}`).set(ben.auth)).body.contest.me;
    expect(me.warnings).toBe(2);
  });

  it('settings are editable before the start, locked while running; non-proctored contests reject reports', async () => {
    expect((await api().patch(`/api/contests/${slug}`).set(host.auth).send({ proctored: false })).status).toBe(409);
    const open = await api()
      .post('/api/contests')
      .set(host.auth)
      .send({
        title: 'Open Round',
        startsAt: new Date(Date.now() + 60_000).toISOString(),
        durationMinutes: 60,
        proctored: false,
        problems: [{ slug: 'sum-of-two', points: 100 }],
      });
    const s2 = open.body.contest.slug;
    expect(open.body.contest.proctored).toBe(false);
    const upd = await api().patch(`/api/contests/${s2}`).set(host.auth).send({ proctored: true, maxWarnings: 5 });
    expect(upd.body.contest).toMatchObject({ proctored: true, maxWarnings: 5 });
    await api().patch(`/api/contests/${s2}`).set(host.auth).send({ proctored: false });
    await api().post(`/api/contests/${s2}/join`).set(ben.auth).send({});
    await startNow(s2);
    expect((await api().post(`/api/contests/${s2}/violations`).set(ben.auth).send({ type: 'tab_hidden' })).status).toBe(400);
  });
});
