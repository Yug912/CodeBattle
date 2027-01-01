import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/realtime.js', () => ({
  getRoom: vi.fn(),
  notifySubmission: vi.fn(async () => {}),
  notifyContestUpdate: vi.fn(),
}));

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { Contest } = await import('../src/models/Contest.js');

beforeAll(setupDB);
afterAll(teardownDB);

const later = () => new Date(Date.now() + 3600_000).toISOString();

async function setup() {
  const host = await makeUser('host');
  const mod = await makeUser('mod');
  const amy = await makeUser('amy');
  // the host's own unlisted challenge, which only the host could normally put in a contest
  const ch = await api()
    .post('/api/challenges')
    .set(host.auth)
    .send({
      title: 'Host Secret',
      difficulty: 'easy',
      tags: ['math'],
      description: 'Read n and print 2n.',
      inputFormat: 'One integer n',
      outputFormat: '2n',
      constraints: '',
      samples: [{ input: '2\n', output: '4\n', explanation: '' }],
      hiddenTests: [{ input: '5\n', output: '10\n' }],
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      visibility: 'unlisted',
      referenceSolution: { language: 'python', code: 'print(int(input())*2)' },
    });
  expect(ch.status).toBe(201);
  const res = await api()
    .post('/api/contests')
    .set(host.auth)
    .send({ title: 'Mod Cup', startsAt: later(), durationMinutes: 60, problems: [{ slug: ch.body.challenge.slug, points: 100 }], moderators: [mod.user.username] });
  expect(res.status).toBe(201);
  return { host, mod, amy, slug: res.body.contest.slug, secret: ch.body.challenge.slug };
}

describe('Contest moderators', () => {
  it('the host adds moderators by username; they see the host view of the contest', async () => {
    const t = await setup();
    const asMod = (await api().get(`/api/contests/${t.slug}`).set(t.mod.auth)).body.contest;
    expect(asMod).toMatchObject({ isOwner: false, isModerator: true, canManage: true });
    expect(asMod.moderators).toEqual([{ id: t.mod.user.id, username: t.mod.user.username }]);
    expect(asMod.problems).toHaveLength(1); // problems visible before the start
    const asAmy = (await api().get(`/api/contests/${t.slug}`).set(t.amy.auth)).body.contest;
    expect(asAmy).toMatchObject({ canManage: false, isModerator: false, problems: null });
    expect(asAmy.moderators).toBeUndefined();
    // it shows up in the moderator's "My contests"
    const mine = (await api().get('/api/contests?status=mine').set(t.mod.auth)).body.contests;
    expect(mine.map((c) => c.slug)).toContain(t.slug);
    // and the moderator can open the host's unlisted problem before the start
    expect((await api().get(`/api/contests/${t.slug}/problems/${t.secret}`).set(t.mod.auth)).status).toBe(200);
  });

  it("moderators can edit the contest, keeping the host's unlisted challenge", async () => {
    const t = await setup();
    const res = await api()
      .patch(`/api/contests/${t.slug}`)
      .set(t.mod.auth)
      .send({ title: 'Mod Cup Edited', problems: [{ slug: t.secret, points: 150 }, { slug: 'sum-of-two', points: 50 }] });
    expect(res.status).toBe(200);
    const c = await Contest.findOne({ slug: t.slug });
    expect(c.title).toBe('Mod Cup Edited');
    expect(c.problems.map((p) => p.points)).toEqual([150, 50]);
    // someone else can't edit
    expect((await api().patch(`/api/contests/${t.slug}`).set(t.amy.auth).send({ title: 'Nope nope' })).status).toBe(403);
  });

  it('only the host can change moderators or delete the contest', async () => {
    const t = await setup();
    const other = await makeUser('other');
    expect((await api().patch(`/api/contests/${t.slug}`).set(t.mod.auth).send({ moderators: [other.user.username] })).status).toBe(403);
    expect((await api().delete(`/api/contests/${t.slug}`).set(t.mod.auth)).status).toBe(403);
    const ok = await api().patch(`/api/contests/${t.slug}`).set(t.host.auth).send({ moderators: [t.mod.user.username, other.user.username.toUpperCase()] });
    expect(ok.status).toBe(200);
    expect(ok.body.contest.moderators.map((m) => m.username).sort()).toEqual([t.mod.user.username, other.user.username].sort());
    // removing everyone
    expect((await api().patch(`/api/contests/${t.slug}`).set(t.host.auth).send({ moderators: [] })).body.contest.moderators).toEqual([]);
    expect((await api().get(`/api/contests/${t.slug}`).set(t.mod.auth)).body.contest.canManage).toBe(false);
  });

  it('refuses unknown users, the host, and people taking part', async () => {
    const t = await setup();
    const bad = await api().patch(`/api/contests/${t.slug}`).set(t.host.auth).send({ moderators: ['no_such_user_x'] });
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toMatch(/No user called "no_such_user_x"/);
    expect((await api().patch(`/api/contests/${t.slug}`).set(t.host.auth).send({ moderators: [t.host.user.username] })).status).toBe(400);
    await api().post(`/api/contests/${t.slug}/join`).set(t.amy.auth).send({});
    const joined = await api().patch(`/api/contests/${t.slug}`).set(t.host.auth).send({ moderators: [t.amy.user.username] });
    expect(joined.status).toBe(400);
    expect(joined.body.error.message).toMatch(/joined this contest as a participant/);
    // a moderator can't join as a participant
    expect((await api().post(`/api/contests/${t.slug}/join`).set(t.mod.auth).send({})).status).toBe(400);
  });

  it('moderators see warnings on the leaderboard and can let removed people back in', async () => {
    const t = await setup();
    await api().post(`/api/contests/${t.slug}/join`).set(t.amy.auth).send({});
    await Contest.updateOne(
      { slug: t.slug, 'participants.user': t.amy.user.id },
      { $set: { startsAt: new Date(Date.now() - 1000), 'participants.$.disqualified': true, 'participants.$.warnings': 3, 'participants.$.removedFor': 'warnings' } },
    );
    const board = (await api().get(`/api/contests/${t.slug}/leaderboard`).set(t.mod.auth)).body;
    expect(board.rows[0]).toMatchObject({ disqualified: true, warnings: 3, removedFor: 'warnings' });
    const back = await api().post(`/api/contests/${t.slug}/participants/${t.amy.user.id}/reinstate`).set(t.mod.auth).send({ warnings: 1 });
    expect(back.status).toBe(200);
    const amyRow = (await api().get(`/api/contests/${t.slug}/leaderboard`).set(t.amy.auth)).body.rows[0];
    expect(amyRow.disqualified).toBe(false);
    expect(amyRow.warnings).toBeUndefined(); // participants don't get the host view
  });
});
