import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const { api, makeUser, setupDB, teardownDB } = await import('./helpers.js');
const { env } = await import('../src/config/env.js');
const { User } = await import('../src/models/User.js');
const { clearGoogleCertCache } = await import('../src/services/googleAuth.js');

// a stand-in for Google's signing key, served where the real keys would be
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = 'test-key-1';
const CLIENT = 'test-client.apps.googleusercontent.com';
let sub = 1000;

function googleToken(claims = {}, { kid = KID, key = privateKey } = {}) {
  sub += 1;
  return jwt.sign(
    { iss: 'https://accounts.google.com', aud: CLIENT, sub: String(sub), email: `g${sub}@gmail.com`, email_verified: true, name: 'Priya Sharma', exp: Math.floor(Date.now() / 1000) + 3600, ...claims },
    key,
    { algorithm: 'RS256', keyid: kid },
  );
}

beforeAll(async () => {
  await setupDB();
  env.googleClientId = CLIENT;
  env.emailSignup = 'on'; // these tests also make email accounts; the Google-only rule has its own test
});
afterAll(async () => {
  env.googleClientId = '';
  env.emailSignup = 'auto';
  await teardownDB();
});
afterEach(() => {
  vi.restoreAllMocks();
  clearGoogleCertCache();
});

const serveKeys = () =>
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    if (String(url).startsWith('https://www.googleapis.com/oauth2/v1/certs')) {
      return new Response(JSON.stringify({ [KID]: publicKey.export({ type: 'spki', format: 'pem' }) }), {
        headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' },
      });
    }
    throw new Error(`unexpected fetch ${url}`);
  });

const google = (credential) => api().post('/api/auth/google').send({ credential });

describe('Continue with Google', () => {
  it('tells the website whether Google sign-in is set up', async () => {
    expect((await api().get('/api/auth/providers')).body).toEqual({ google: { clientId: CLIENT }, emailSignup: true });
    env.googleClientId = '';
    expect((await api().get('/api/auth/providers')).body).toEqual({ google: null, emailSignup: true });
    expect((await google('x'.repeat(40))).status).toBe(503);
    env.googleClientId = CLIENT;
  });

  it('asks a new user to choose a username, then creates the account with no password', async () => {
    serveKeys();
    const token = googleToken({ name: 'Priya Sharma' });
    const ask = await google(token);
    expect(ask.status).toBe(200);
    expect(ask.body).toMatchObject({ needsUsername: true, suggestedUsername: 'priya_sharma' });
    expect(ask.body.token).toBeUndefined(); // no account yet
    expect(await User.countDocuments({ email: ask.body.email })).toBe(0);

    const bad = await api().post('/api/auth/google').send({ credential: token, username: 'no spaces!' });
    expect(bad.status).toBe(400);

    const first = await api().post('/api/auth/google').send({ credential: token, username: 'PriyaCodes' });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ created: true, user: { username: 'PriyaCodes' } });
    expect(first.body.token).toBeTruthy();

    // next time: straight in, no username asked
    const again = await google(jwt.sign(jwt.decode(token), privateKey, { algorithm: 'RS256', keyid: KID }));
    expect(again.status).toBe(200);
    expect(again.body.user.id).toBe(first.body.user.id);
    expect(again.body.needsUsername).toBeUndefined();

    // no password yet: password login fails until they set one with "Forgot password"
    expect((await api().post('/api/auth/login').send({ email: first.body.user.email, password: 'anything1' })).status).toBe(401);
    expect((await api().get('/api/auth/me').set({ Authorization: `Bearer ${first.body.token}` })).status).toBe(200);
  });

  it('suggests a free username and refuses one that is taken', async () => {
    serveKeys();
    const t1 = googleToken({ name: 'Same Name' });
    expect((await api().post('/api/auth/google').send({ credential: t1, username: 'same_name' })).status).toBe(201);
    const t2 = googleToken({ name: 'Same Name' });
    expect((await google(t2)).body.suggestedUsername).toBe('same_name2');
    const taken = await api().post('/api/auth/google').send({ credential: t2, username: 'SAME_NAME' });
    expect(taken.status).toBe(409);
    expect(taken.body.error.message).toBe('Username already taken');
  });

  it("links Google to an existing account with the same email, keeping its password", async () => {
    serveKeys();
    const u = await makeUser('linked');
    const res = await google(googleToken({ email: u.user.email.toUpperCase() }));
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(u.user.id);
    expect((await api().post('/api/auth/login').send({ email: u.user.email, password: 'secret123' })).status).toBe(200);
    // a different Google account can't take it over
    const other = await google(googleToken({ email: u.user.email }));
    expect(other.status).toBe(409);
  });

  it('refuses tokens that are forged, for another app, expired or with an unverified email', async () => {
    serveKeys();
    const { privateKey: wrongKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    expect((await google(googleToken({}, { key: wrongKey }))).status).toBe(401);
    expect((await google(googleToken({ aud: 'someone-else.apps.googleusercontent.com' }))).status).toBe(401);
    expect((await google(googleToken({ iss: 'https://evil.example' }))).status).toBe(401);
    expect((await google(googleToken({ exp: Math.floor(Date.now() / 1000) - 60 }))).status).toBe(401);
    const unverified = await google(googleToken({ email_verified: false }));
    expect(unverified.status).toBe(401);
    expect(unverified.body.error.message).toMatch(/not verified/);
    expect((await google(googleToken({}, { kid: 'unknown' }))).status).toBe(401);
    expect((await google('not-a-token-at-all-just-text')).status).toBe(401);
    expect(await User.countDocuments({ email: /@gmail\.com$/, username: /^priya/ })).toBeLessThanOrEqual(1);
  });

  it("says so when Google can't be reached", async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    const res = await google(googleToken());
    expect(res.status).toBe(503);
    expect(res.body.error.message).toMatch(/Couldn't reach Google/);
  });
});

describe('Your account', () => {
  it('shows your email and how you sign in, only to you', async () => {
    const u = await makeUser('acct');
    const me = (await api().get('/api/auth/me').set(u.auth)).body.user;
    expect(me).toMatchObject({ email: u.user.email, google: false, hasPassword: true });
    const pub = (await api().get(`/api/users/${u.user.username}`)).body.user;
    expect(pub.email).toBeUndefined(); // the public profile never has the email
  });

  it('changes your username and gives you a new token', async () => {
    const u = await makeUser('rename');
    const other = await makeUser('taken');
    const res = await api().patch('/api/auth/me').set(u.auth).send({ username: 'New_Name_1' });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('New_Name_1');
    const meNew = await api().get('/api/auth/me').set({ Authorization: `Bearer ${res.body.token}` });
    expect(meNew.body.user.username).toBe('New_Name_1');
    expect((await api().get('/api/users/New_Name_1')).status).toBe(200);
    // taken (any capitals), invalid, or not logged in
    const taken = await api().patch('/api/auth/me').set(u.auth).send({ username: other.user.username.toUpperCase() });
    expect(taken.status).toBe(409);
    expect((await api().patch('/api/auth/me').set(u.auth).send({ username: 'no spaces' })).status).toBe(400);
    expect((await api().patch('/api/auth/me').send({ username: 'whoever' })).status).toBe(401);
    // only the capitals of your own name
    expect((await api().patch('/api/auth/me').set(u.auth).send({ username: 'new_name_1' })).body.user.username).toBe('new_name_1');
  });

  it('sets a first password for a Google account, and needs the current one to change it', async () => {
    serveKeys();
    const first = await google(googleToken());
    const t = googleToken();
    const email = jwt.decode(t).email;
    const made = await api().post('/api/auth/google').send({ credential: t, username: `pw_${sub}` });
    expect(made.status).toBe(201);
    const auth = { Authorization: `Bearer ${made.body.token}` };
    expect((await api().get('/api/auth/me').set(auth)).body.user.hasPassword).toBe(false);
    // first password: nothing else needed
    expect((await api().patch('/api/auth/me').set(auth).send({ newPassword: 'short' })).status).toBe(400);
    expect((await api().patch('/api/auth/me').set(auth).send({ newPassword: 'firstpass1' })).status).toBe(200);
    expect((await api().post('/api/auth/login').send({ email, password: 'firstpass1' })).status).toBe(200);
    // changing it needs the current one
    expect((await api().patch('/api/auth/me').set(auth).send({ newPassword: 'secondpass2' })).status).toBe(400);
    expect((await api().patch('/api/auth/me').set(auth).send({ newPassword: 'secondpass2', currentPassword: 'wrong' })).status).toBe(400);
    expect((await api().patch('/api/auth/me').set(auth).send({ newPassword: 'secondpass2', currentPassword: 'firstpass1' })).status).toBe(200);
    expect((await api().post('/api/auth/login').send({ email, password: 'firstpass1' })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email, password: 'secondpass2' })).status).toBe(200);
    expect((await api().patch('/api/auth/me').set(auth).send({})).status).toBe(400);
    expect(first.body.needsUsername).toBe(true);
  });
});

describe('Google-only sign-up', () => {
  it('closes the email sign-up form when Google is set up, unless EMAIL_SIGNUP=on', async () => {
    serveKeys();
    env.emailSignup = 'auto';
    try {
      expect((await api().get('/api/auth/providers')).body.emailSignup).toBe(false);
      const res = await api().post('/api/auth/register').send({ username: 'formuser1', email: 'formuser1@test.dev', password: 'secret123' });
      expect(res.status).toBe(403);
      expect(res.body.error.message).toMatch(/sign up with Google/);
      // a new Google user can set a password right away, then log in with the email form
      const t = googleToken();
      const made = await api().post('/api/auth/google').send({ credential: t, username: `gp_${sub}`, password: 'chosen123' });
      expect(made.status).toBe(201);
      expect((await api().post('/api/auth/login').send({ email: jwt.decode(t).email, password: 'chosen123' })).status).toBe(200);
      // without Google set up, the form is open again; 'off' closes it either way
      env.googleClientId = '';
      expect((await api().get('/api/auth/providers')).body.emailSignup).toBe(true);
      env.emailSignup = 'off';
      expect((await api().get('/api/auth/providers')).body.emailSignup).toBe(false);
    } finally {
      env.googleClientId = CLIENT;
      env.emailSignup = 'on';
    }
  });
});

describe('Google needs https', () => {
  it('turns itself off on a plain http address and reopens email sign-up', async () => {
    const origins = env.clientOrigin;
    env.emailSignup = 'auto';
    try {
      env.clientOrigin = ['http://192.168.1.10:8080'];
      expect((await api().get('/api/auth/providers')).body).toEqual({ google: null, emailSignup: true });
      expect((await api().post('/api/auth/google').send({ credential: 'x'.repeat(40) })).status).toBe(503);
      env.clientOrigin = ['https://codebattle.example'];
      expect((await api().get('/api/auth/providers')).body).toEqual({ google: { clientId: CLIENT }, emailSignup: false });
    } finally {
      env.clientOrigin = origins;
      env.emailSignup = 'on';
    }
  });
});

