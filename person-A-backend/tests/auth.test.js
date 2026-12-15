import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, makeUser, setupDB, teardownDB } from './helpers.js';

beforeAll(setupDB);
afterAll(teardownDB);

describe('auth', () => {
  it('registers and returns a token + public user (no password hash)', async () => {
    const res = await api().post('/api/auth/register').send({ username: 'alice', email: 'Alice@Test.dev', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ username: 'alice', email: 'alice@test.dev', rating: 1200, wins: 0 });
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('rejects duplicate email and username (case-insensitive)', async () => {
    const dupEmail = await api().post('/api/auth/register').send({ username: 'other', email: 'ALICE@test.dev', password: 'secret123' });
    expect(dupEmail.status).toBe(409);
    const dupName = await api().post('/api/auth/register').send({ username: 'ALICE', email: 'x@test.dev', password: 'secret123' });
    expect(dupName.status).toBe(409);
  });

  it('returns per-field validation details', async () => {
    const res = await api().post('/api/auth/register').send({ username: 'a!', email: 'nope', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.path).sort()).toEqual(['email', 'password', 'username']);
  });

  it('logs in with the right password only', async () => {
    const ok = await api().post('/api/auth/login').send({ email: 'alice@test.dev', password: 'secret123' });
    expect(ok.status).toBe(200);
    const bad = await api().post('/api/auth/login').send({ email: 'alice@test.dev', password: 'wrong-pass' });
    expect(bad.status).toBe(401);
    const unknown = await api().post('/api/auth/login').send({ email: 'ghost@test.dev', password: 'secret123' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.message).toBe(bad.body.error.message); // no user enumeration
  });

  it('/auth/me needs a valid token', async () => {
    const u = await makeUser();
    expect((await api().get('/api/auth/me').set(u.auth)).body.user.id).toBe(u.user.id);
    expect((await api().get('/api/auth/me')).status).toBe(401);
    expect((await api().get('/api/auth/me').set({ Authorization: 'Bearer garbage' })).status).toBe(401);
  });

  it('unknown routes → 404 JSON', async () => {
    const res = await api().get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/not found/);
  });
});
