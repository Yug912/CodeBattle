import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, makeUser, setupDB, teardownDB } from './helpers.js';
import { Assessment } from '../src/models/Assessment.js';

beforeAll(setupDB);
afterAll(teardownDB);

const SUM = 'a,b=map(int,input().split())\nprint(a+b)';
const REV = 'print(" ".join(input().split()[::-1]))';

describe('recruiter assessments', () => {
  let recruiter;
  let alice;
  let bob;
  let carol;
  let id;
  let token;
  const sub = (who, problemSlug, code, t = token) =>
    api().post('/api/submissions').set(who.auth).send({ problemSlug, language: 'python', code, assessmentToken: t });

  beforeAll(async () => {
    process.env.PROCTOR_DEDUPE_MS = '0';
    recruiter = await makeUser('rec');
    alice = await makeUser('ali');
    bob = await makeUser('bob');
    carol = await makeUser('car');
  });

  it('validates and creates an assessment with 2 problems (proctored by default)', async () => {
    expect((await api().post('/api/assessments').set(recruiter.auth).send({ title: 'Backend dev', problems: [], durationMinutes: 60 })).status).toBe(400);
    expect((await api().post('/api/assessments').set(recruiter.auth).send({ title: 'Backend dev', problems: [{ slug: 'nope' }], durationMinutes: 60 })).status).toBe(400);
    const res = await api()
      .post('/api/assessments')
      .set(recruiter.auth)
      .send({
        title: 'Backend Engineer, round 1',
        description: 'Two warm-up problems. Any language.',
        problems: [{ slug: 'sum-of-two', points: 40 }, { slug: 'reverse-words', points: 60 }],
        durationMinutes: 45,
      });
    expect(res.status).toBe(201);
    ({ id, token } = res.body.assessment);
    expect(res.body.assessment).toMatchObject({ proctored: true, maxWarnings: 3, totalPoints: 100, counts: { started: 0 } });
    expect(token).toMatch(/^[\w-]{12}$/);
  });

  it('only the recruiter can manage it', async () => {
    expect((await api().get(`/api/assessments/${id}`).set(alice.auth)).status).toBe(403);
    expect((await api().get(`/api/assessments/${id}/results`).set(alice.auth)).status).toBe(403);
    expect((await api().get('/api/assessments').set(recruiter.auth)).body.assessments).toHaveLength(1);
    expect((await api().get('/api/assessments').set(alice.auth)).body.assessments).toHaveLength(0);
  });

  it('invite page: info for anyone with the link, problems hidden until you start', async () => {
    const anon = await api().get(`/api/invites/${token}`);
    expect(anon.body.assessment).toMatchObject({ title: 'Backend Engineer, round 1', problemCount: 2, durationMinutes: 45, problems: null, me: { status: 'not_started' } });
    expect((await api().get('/api/invites/not-a-real-token')).status).toBe(404);
    expect((await api().get(`/api/invites/${token}/problems/sum-of-two`).set(alice.auth)).status).toBe(403);
    expect((await sub(alice, 'sum-of-two', SUM)).status).toBe(403); // not started
    expect((await api().post(`/api/invites/${token}/start`).set(recruiter.auth)).status).toBe(400); // recruiter can't take it
  });

  it('start: personal timer, never restarts; problems unlock', async () => {
    const s1 = await api().post(`/api/invites/${token}/start`).set(alice.auth);
    expect(s1.body.assessment.me.status).toBe('in_progress');
    const { startedAt, endsAt } = s1.body.assessment.me;
    expect(new Date(endsAt) - new Date(startedAt)).toBe(45 * 60_000);
    expect(s1.body.assessment.problems.map((p) => p.slug)).toEqual(['sum-of-two', 'reverse-words']);
    const again = await api().post(`/api/invites/${token}/start`).set(alice.auth);
    expect(again.body.assessment.me.startedAt).toBe(startedAt);
    const cp = await api().get(`/api/invites/${token}/problems/reverse-words`).set(alice.auth);
    expect(cp.body).toMatchObject({ points: 60, problem: { slug: 'reverse-words' } });
    expect(JSON.stringify(cp.body)).not.toMatch(/hiddenTests/);
  });

  it('partial credit, best attempt counts; recruiter sees ranked results and the code', async () => {
    expect((await sub(alice, 'sum-of-two', 'print(5)')).body.submission).toMatchObject({ verdict: 'WA', score: expect.any(Number) });
    expect((await sub(alice, 'sum-of-two', SUM)).body.submission.score).toBe(40);
    expect((await sub(alice, 'reverse-words', REV)).body.submission.score).toBe(60);
    expect((await sub(alice, 'max-subarray', SUM)).status).toBe(400); // not in the assessment

    await api().post(`/api/invites/${token}/start`).set(bob.auth);
    await sub(bob, 'sum-of-two', SUM);

    const r = await api().get(`/api/assessments/${id}/results`).set(recruiter.auth);
    expect(r.body.totalPoints).toBe(100);
    expect(r.body.rows.map((x) => [x.user.username, x.score, x.percent, x.solved, x.status])).toEqual([
      [alice.user.username, 100, 100, 2, 'in_progress'],
      [bob.user.username, 40, 40, 1, 'in_progress'],
    ]);
    expect(r.body.rows[0].user.email).toMatch(/@test\.dev$/); // recruiters can contact candidates
    expect(r.body.rows[0].problems['sum-of-two']).toMatchObject({ score: 40, attempts: 2, solved: true });

    const rep = await api().get(`/api/assessments/${id}/candidates/${alice.user.id}`).set(recruiter.auth);
    expect(rep.body.submissions).toHaveLength(3);
    expect(rep.body.submissions[1]).toMatchObject({ problemSlug: 'sum-of-two', verdict: 'AC', code: SUM });
    expect(rep.body.submissions[0].offsetMs).toBeGreaterThanOrEqual(0);
    expect((await api().get(`/api/assessments/${id}/candidates/${carol.user.id}`).set(recruiter.auth)).status).toBe(404);
  });

  it('the test is locked once someone started; only wording/deadline can change; no delete', async () => {
    expect((await api().patch(`/api/assessments/${id}`).set(recruiter.auth).send({ durationMinutes: 90 })).status).toBe(409);
    expect((await api().patch(`/api/assessments/${id}`).set(recruiter.auth).send({ title: 'Backend Engineer, round 1 (v2)' })).status).toBe(200);
    expect((await api().delete(`/api/assessments/${id}`).set(recruiter.auth)).status).toBe(409);
  });

  it('time limit: submissions after the personal timer are refused', async () => {
    await Assessment.updateOne({ _id: id, 'candidates.user': bob.user.id }, { $set: { 'candidates.$.endsAt': new Date(Date.now() - 60_000) } });
    const late = await sub(bob, 'reverse-words', REV);
    expect(late.status).toBe(400);
    expect(late.body.error.message).toMatch(/Time's up/);
    const inv = await api().get(`/api/invites/${token}`).set(bob.auth);
    expect(inv.body.assessment).toMatchObject({ me: { status: 'finished' }, problems: null });
  });

  it('finish early: no more submissions', async () => {
    const f = await api().post(`/api/invites/${token}/finish`).set(alice.auth);
    expect(f.body.assessment.me.status).toBe('finished');
    expect((await sub(alice, 'sum-of-two', SUM)).status).toBe(400);
  });

  it('proctoring: 3 warnings remove the candidate', async () => {
    await api().post(`/api/invites/${token}/start`).set(carol.auth);
    for (let i = 1; i <= 3; i++) {
      const v = await api().post(`/api/invites/${token}/violations`).set(carol.auth).send({ type: 'fullscreen_exit' });
      expect(v.body).toMatchObject({ warnings: i, disqualified: i === 3 });
    }
    expect((await sub(carol, 'sum-of-two', SUM)).status).toBe(403);
    const r = await api().get(`/api/assessments/${id}/results`).set(recruiter.auth);
    expect(r.body.rows.find((x) => x.user.id === carol.user.id)).toMatchObject({ disqualified: true, warnings: 3, status: 'finished' });
  });

  it('deadline closes new starts; rotating the link kills the old one', async () => {
    const dave = await makeUser('dav');
    await Assessment.updateOne({ _id: id }, { closesAt: new Date(Date.now() - 1000) });
    expect((await api().post(`/api/invites/${token}/start`).set(dave.auth)).status).toBe(400);
    await Assessment.updateOne({ _id: id }, { closesAt: null });
    const rot = await api().post(`/api/assessments/${id}/rotate-link`).set(recruiter.auth);
    expect(rot.body.assessment.token).not.toBe(token);
    expect((await api().get(`/api/invites/${token}`)).status).toBe(404);
    expect((await api().post(`/api/invites/${rot.body.assessment.token}/start`).set(dave.auth)).body.assessment.me.status).toBe('in_progress');
  });

  it("someone else's unlisted challenge can't be used; your own can, and candidates can open it", async () => {
    const ch = await api()
      .post('/api/challenges')
      .set(recruiter.auth)
      .send({
        title: 'Secret Doubler',
        difficulty: 'easy',
        description: 'Print twice the number.',
        samples: [{ input: '2\n', output: '4\n', explanation: '' }],
        hiddenTests: [{ input: '5\n', output: '10\n' }],
        visibility: 'unlisted',
      });
    const slug = ch.body.challenge.slug;
    expect((await api().post('/api/assessments').set(alice.auth).send({ title: 'Copycat', problems: [{ slug }], durationMinutes: 30 })).status).toBe(403);
    const a2 = await api().post('/api/assessments').set(recruiter.auth).send({ title: 'Private one', problems: [{ slug, points: 100 }], durationMinutes: 30 });
    const t2 = a2.body.assessment.token;
    expect((await api().get(`/api/problems/${slug}`).set(bob.auth)).status).toBe(404);
    await api().post(`/api/invites/${t2}/start`).set(bob.auth);
    expect((await api().get(`/api/problems/${slug}`).set(bob.auth)).status).toBe(200);
    expect((await sub(bob, slug, 'print(int(input())*2)', t2)).body.submission.score).toBe(100);
  });
});
