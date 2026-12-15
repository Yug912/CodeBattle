import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDB } from '../src/config/db.js';
import { Problem } from '../src/models/Problem.js';
import { buildProblemDocs } from '../src/seed/problems.js';

export const app = createApp();
export const api = () => request(app);
export const INTERNAL = { 'x-internal-key': 'test-internal-key' };

let n = 0;
/** Register a fresh user. Returns { token, user, auth } where auth is the Authorization header. */
export async function makeUser(prefix = 'u') {
  n += 1;
  const tag = `${prefix}${n}_${Date.now().toString(36)}`.slice(0, 20);
  const res = await api().post('/api/auth/register').send({ username: tag, email: `${tag}@test.dev`, password: 'secret123' });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { ...res.body, auth: { Authorization: `Bearer ${res.body.token}` } };
}

/**
 * The full catalogue is ~100 MB of test data (big stress tests). Tests only need the problems to exist,
 * so each problem keeps just its small hidden tests (always at least one).
 */
let cachedDocs = null;
function testProblemDocs() {
  cachedDocs ??= buildProblemDocs().map((d) => {
    const small = d.hiddenTests.filter((t) => t.input.length + t.output.length < 20_000);
    const keep = small.length ? small : [d.hiddenTests.reduce((a, b) => (a.input.length <= b.input.length ? a : b))];
    return { ...d, hiddenTests: keep };
  });
  return cachedDocs;
}

export async function setupDB() {
  await connectDB();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
  await Problem.insertMany(testProblemDocs());
}

export async function teardownDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
