import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { PasswordReset } = await import('../src/models/PasswordReset.js');
const { _sentMail, _clearMail } = await import('../src/services/mailer.js');
const { MailDay } = await import('../src/models/MailDay.js');
const { env } = await import('../src/config/env.js');

beforeAll(setupDB);
afterAll(teardownDB);
beforeEach(async () => {
  _clearMail();
  await MailDay.deleteMany({});
});

const forgot = (email) => api().post('/api/auth/forgot-password').send({ email });
const reset = (body) => api().post('/api/auth/reset-password').send(body);
const codeFromMail = () => /\b(\d{6})\b/.exec(_sentMail().at(-1).text)[1];
const wrongCode = (c) => String((Number(c) + 1) % 1_000_000).padStart(6, '0');

describe('forgot password by emailed code', () => {
  let u;
  beforeAll(async () => {
    u = await makeUser('fp');
  });

  it('emails a 6-digit code, and the code resets the password and logs in', async () => {
    const res = await forgot(u.user.email.toUpperCase());
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/If an account uses that email, we sent it a 6-digit code/);
    expect(JSON.stringify(res.body)).not.toMatch(/\d{6}/); // never in the response
    expect(_sentMail()).toHaveLength(1);
    expect(_sentMail()[0]).toMatchObject({ to: u.user.email, subject: expect.stringMatching(/^Your CodeBattle code: \d{6}$/) });
    const code = codeFromMail();
    // only a hash is stored
    const saved = await PasswordReset.findOne({ user: u.user.id });
    expect(saved.codeHash).not.toContain(code);

    const ok = await reset({ email: u.user.email, code, password: 'brand-new-pass' });
    expect(ok.status).toBe(200);
    expect(ok.body.token).toEqual(expect.any(String));
    expect(ok.body.user.id).toBe(u.user.id);
    expect((await api().post('/api/auth/login').send({ email: u.user.email, password: 'brand-new-pass' })).status).toBe(200);
    expect((await api().post('/api/auth/login').send({ email: u.user.email, password: 'password123' })).status).toBe(401);

    // one use only
    const again = await reset({ email: u.user.email, code, password: 'another-one' });
    expect(again.status).toBe(400);
    expect(again.body.error.message).toMatch(/wrong or has expired/);
  });

  it("gives the same answer for an unknown email and sends nothing", async () => {
    const res = await forgot('nobody-here@example.com');
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/If an account uses that email/);
    expect(_sentMail()).toHaveLength(0);
    expect((await reset({ email: 'nobody-here@example.com', code: '123456', password: 'whatever1' })).status).toBe(400);
  });

  it('allows a new code once a minute, and a new code replaces the old one', async () => {
    const v = await makeUser('fp2');
    await forgot(v.user.email).expect(200);
    const first = codeFromMail();
    const soon = await forgot(v.user.email);
    expect(soon.status).toBe(429);
    expect(soon.body.error.message).toMatch(/Wait \d+ seconds/);

    await PasswordReset.updateOne({ user: v.user.id }, { sentAt: new Date(Date.now() - 61_000) });
    await forgot(v.user.email).expect(200);
    const second = codeFromMail();
    if (first !== second) expect((await reset({ email: v.user.email, code: first, password: 'newpass1' })).status).toBe(400);
    expect((await reset({ email: v.user.email, code: second, password: 'newpass1' })).status).toBe(200);
  });

  it('stops working after 5 wrong codes, even the right one', async () => {
    const w = await makeUser('fp3');
    await forgot(w.user.email).expect(200);
    const code = codeFromMail();
    const msgs = [];
    for (let i = 0; i < 5; i++) {
      const r = await reset({ email: w.user.email, code: wrongCode(code), password: 'newpass1' });
      expect(r.status).toBe(400);
      msgs.push(r.body.error.message);
    }
    expect(msgs[0]).toBe('That code is wrong. 4 tries left.');
    expect(msgs[3]).toBe('That code is wrong. 1 try left.');
    expect(msgs[4]).toBe('That code is wrong. Ask for a new one.');
    expect((await reset({ email: w.user.email, code, password: 'newpass1' })).status).toBe(400);
  });

  it('rejects an expired code, and checks the input', async () => {
    const x = await makeUser('fp4');
    await forgot(x.user.email).expect(200);
    const code = codeFromMail();
    await PasswordReset.updateOne({ user: x.user.id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await reset({ email: x.user.email, code, password: 'newpass1' })).status).toBe(400);

    expect((await forgot('not-an-email')).status).toBe(400);
    expect((await reset({ email: x.user.email, code: '12ab56', password: 'newpass1' })).status).toBe(400);
    expect((await reset({ email: x.user.email, code: '123456', password: '123' })).status).toBe(400);
  });

  it('limits tries per email', async () => {
    const y = await makeUser('fp5');
    const { env } = await import('../src/config/env.js');
    expect(env.resetEmailLimit).toBe(30);
    const codes = Array.from({ length: env.resetEmailLimit }, (_, i) => String(100000 + i));
    const statuses = [];
    for (const code of codes) statuses.push((await reset({ email: y.user.email, code, password: 'newpass1' })).status);
    expect(statuses.every((s) => s === 400)).toBe(true); // all 30 allowed (wrong codes)
    const last = await reset({ email: y.user.email, code: '999999', password: 'newpass1' });
    expect(last.status).toBe(429);
    expect(last.body.error.message).toMatch(/Too many tries for this email/);
  });
});

describe('daily email limit', () => {
  const limit = env.mailDailyLimit;
  afterAll(() => {
    env.mailDailyLimit = limit;
    env.googleClientId = '';
  });

  it('stops sending when the day is used up and points to Google sign-in, for any email', async () => {
    env.mailDailyLimit = 2;
    const a = await makeUser('lim1');
    const b = await makeUser('lim2');
    const c = await makeUser('lim3');
    env.googleClientId = 'test-client.apps.googleusercontent.com';
    expect((await forgot(a.user.email)).status).toBe(200);
    expect((await forgot(b.user.email)).status).toBe(200);
    expect(_sentMail()).toHaveLength(2);
    const full = await forgot(c.user.email);
    expect(full.status).toBe(503);
    expect(full.body.error.message).toMatch(/Continue with Google/);
    expect(full.body.error.details).toEqual([{ code: 'mail_limit', google: true }]);
    // the same answer for an email with no account, so it reveals nothing
    const unknown = await forgot('nobody-at-all@test.dev');
    expect(unknown.status).toBe(503);
    expect(unknown.body.error.message).toBe(full.body.error.message);
    expect(_sentMail()).toHaveLength(2);
    // without Google set up, it doesn't mention it
    env.googleClientId = '';
    expect((await forgot(c.user.email)).body.error.message).not.toMatch(/Google/);
  });

  it('emails the admin once when the limit is reached, not on every request', async () => {
    env.mailDailyLimit = 1;
    env.alertEmail = 'alerts@test.dev';
    try {
      const u = await makeUser('lim5');
      expect((await forgot(u.user.email)).status).toBe(200);
      for (let i = 0; i < 3; i += 1) expect((await forgot(`x${i}@test.dev`)).status).toBe(503);
      await vi.waitFor(() => expect(_sentMail().filter((m) => m.alert)).toHaveLength(1));
      const alert = _sentMail().find((m) => m.alert);
      expect(alert).toMatchObject({ to: 'alerts@test.dev', alert: 'daily_limit', subject: 'CodeBattle email problem: daily limit reached' });
      expect(alert.text).toMatch(/Continue with Google/);
      expect(_sentMail().filter((m) => !m.alert)).toHaveLength(1); // only the one code
    } finally {
      env.alertEmail = '';
    }
  });

  it("starts again the next day (a new day's count)", async () => {
    env.mailDailyLimit = 1;
    const u = await makeUser('lim4');
    await MailDay.create({ _id: '2000-01-01', count: 999, full: true }); // an old day doesn't count
    expect((await forgot(u.user.email)).status).toBe(200);
  });
});

