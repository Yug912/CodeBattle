import { Contest } from '../models/Contest.js';
import { Assessment } from '../models/Assessment.js';

/**
 * Can this user see (and practise) this problem? (Day 6)
 * public → everyone · author → always · unlisted → through a contest that has started and that the user joined or owns,
 * or that has ended (then it's open to all).
 */
export async function canViewProblem(problem, userId) {
  if ((problem.visibility ?? 'public') === 'public') return true;
  const authorId = (problem.author?._id ?? problem.author)?.toString();
  if (userId && authorId === userId) return true;
  const now = new Date();
  const or = [{ endsAt: { $lte: now } }];
  if (userId) or.push({ owner: userId }, { 'participants.user': userId });
  if (await Contest.exists({ 'problems.slug': problem.slug, startsAt: { $lte: now }, $or: or })) return true;
  // the host team can review a contest's problems before it starts
  if (userId && (await Contest.exists({ 'problems.slug': problem.slug, $or: [{ owner: userId }, { moderators: userId }] }))) return true;
  // recruiter assessments: the recruiter, and candidates who have started
  return (
    !!userId &&
    !!(await Assessment.exists({ 'problems.slug': problem.slug, $or: [{ owner: userId }, { 'candidates.user': userId }] }))
  );
}
