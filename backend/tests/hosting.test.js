import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mongoose from 'mongoose';
import { api, makeUser, setupDB, teardownDB } from './helpers.js';
import { Contest } from '../src/models/Contest.js';
import { Problem } from '../src/models/Problem.js';

beforeAll(setupDB);
afterAll(teardownDB);

const day = 86_400_000;
const oid = (id) => new mongoose.Types.ObjectId(id);

describe('profile host record', () => {
  let host;
  let other;
  let viewer;
  beforeAll(async () => {
    host = await makeUser('host');
    other = await makeUser('oth');
    viewer = await makeUser('view');
    const h = oid(host.user.id);
    const o = oid(other.user.id);
    const v = oid(viewer.user.id);
    // validation-free inserts: only the fields the host record reads
    await Problem.collection.insertMany([
      { slug: 'host-p1', title: 'P1', author: h },
      { slug: 'host-p2', title: 'P2', author: h },
    ]);
    const now = Date.now();
    await Contest.collection.insertMany([
      // hosted, ended, public, 2 participants
      { slug: 'h-ended', title: 'College Round 1', owner: h, visibility: 'public', startsAt: new Date(now - 3 * day), endsAt: new Date(now - 3 * day + 3600e3),
        problems: [{ slug: 'two-sum', points: 100 }, { slug: 'host-p1', points: 200 }], participants: [{ user: o }, { user: v }] },
      // hosted, upcoming, private: counted for everyone, listed only for the host
      { slug: 'h-private', title: 'Club Trial', owner: h, visibility: 'private', startsAt: new Date(now + day), endsAt: new Date(now + day + 3600e3),
        problems: [{ slug: 'two-sum', points: 100 }], participants: [] },
      // someone else's contest using one of the host's problems → contributed
      { slug: 'o-uses', title: 'Other Cup', owner: o, visibility: 'public', startsAt: new Date(now - day), endsAt: new Date(now + day),
        problems: [{ slug: 'host-p2', points: 100 }, { slug: 'two-sum', points: 100 }], participants: [{ user: v }] },
      // someone else's contest without the host's problems → not counted
      { slug: 'o-unrelated', title: 'Unrelated', owner: o, visibility: 'public', startsAt: new Date(now - day), endsAt: new Date(now + day),
        problems: [{ slug: 'two-sum', points: 100 }], participants: [] },
    ]);
  });

  it('counts hosted and contributed contests, with totals', async () => {
    const res = await api().get(`/api/users/${host.user.username}`).set(viewer.auth);
    expect(res.status).toBe(200);
    const h = res.body.hosting;
    expect(h).toMatchObject({ hosted: 2, contributed: 1, completed: 1, participants: 2, problemsSet: 3, problemsAuthored: 2 });
    // a different viewer does not see the private contest in the list
    expect(h.contests.map((c) => c.slug)).toEqual(['o-uses', 'h-ended']);
    const contrib = h.contests.find((c) => c.slug === 'o-uses');
    expect(contrib).toMatchObject({ role: 'contributor', host: other.user.username, problemsUsed: 1, status: 'running', participants: 1 });
    expect(h.contests.find((c) => c.slug === 'h-ended')).toMatchObject({ role: 'host', status: 'ended', participants: 2, problems: 2 });
  });

  it('lists private contests to their owner', async () => {
    const res = await api().get(`/api/users/${host.user.username}`).set(host.auth);
    expect(res.body.hosting.contests.map((c) => c.slug)).toEqual(['h-private', 'o-uses', 'h-ended']);
    expect(res.body.hosting.contests[0]).toMatchObject({ visibility: 'private', status: 'upcoming' });
  });

  it('works without login and for users who never hosted', async () => {
    const res = await api().get(`/api/users/${viewer.user.username}`);
    expect(res.status).toBe(200);
    expect(res.body.hosting).toMatchObject({ hosted: 0, contributed: 0, participants: 0, contests: [] });
  });
});
