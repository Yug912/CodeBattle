import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import * as auth from '../controllers/auth.controller.js';
import * as problems from '../controllers/problem.controller.js';
import * as judge from '../controllers/judge.controller.js';
import * as matches from '../controllers/match.controller.js';
import * as users from '../controllers/user.controller.js';
import * as challenges from '../controllers/challenge.controller.js';
import * as contests from '../controllers/contest.controller.js';
import * as remixSessions from '../controllers/remixSession.controller.js';
import * as assessments from '../controllers/assessment.controller.js';
import { requireInternal } from '../middleware/internal.js';
import { judgeStats } from '../judge/index.js';
import { preflightStatus } from '../judge/preflight.js';
import { env } from '../config/env.js';

const router = Router();

// Log in / sign up: a high limit per network address, because a whole college lab can share one address.
// Addresses in RATE_LIMIT_ALLOW_IPS (e.g. the college's) are never limited.
const allowListed = (req) => env.rateLimitAllowIps.includes(req.ip);
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => env.authIpLimit,
  skip: allowListed,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many requests from this network. Wait a few minutes and try again.' } },
});
// Wrong passwords are counted per account (successful logins don't count), so guessing is still stopped
const loginFailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => env.loginFailLimit,
  keyGenerator: (req) => `login:${String(req.valid.body.email).toLowerCase()}`,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many wrong passwords for this account. Wait 15 minutes or reset your password.' } },
});
// Per-user limit on judge endpoints (keyed by user id, since requireAuth runs first)
const judgeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.user.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many runs. Slow down a little.' } },
});

router.get('/health', (_req, res) =>
  res.json({
    ok: true,
    db: mongoose.connection.readyState === 1 ? 'up' : 'down',
    judge: { mode: env.judgeMode, ...preflightStatus(), ...judgeStats() },
  }),
);

// Auth
router.post('/auth/register', authLimiter, validate(auth.registerSchema), auth.register);
router.post('/auth/login', authLimiter, validate(auth.loginSchema), loginFailLimiter, auth.login);
router.get('/auth/me', requireAuth, auth.me);
router.patch('/auth/me', requireAuth, validate(auth.updateMeSchema), auth.updateMe);
router.get('/auth/providers', auth.providers);
router.post('/auth/google', authLimiter, validate(auth.googleSchema), auth.google);
// forgot password: the usual per-address limit, plus RESET_EMAIL_LIMIT (30) per email per 15 minutes.
// Emails still go out at most once a minute, and each code stops working after 5 wrong tries.
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: () => env.resetEmailLimit,
  keyGenerator: (req) => `reset:${req.valid.body.email}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many tries for this email. Wait 15 minutes and try again.' } },
});
router.post('/auth/forgot-password', authLimiter, validate(auth.forgotSchema), resetLimiter, auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(auth.resetSchema), resetLimiter, auth.resetPassword);

// Problems (/random must come before /:slug)
router.get('/problems', optionalAuth, validate(problems.listQuerySchema, 'query'), problems.listProblems);
router.get('/problems/random', validate(problems.randomQuerySchema, 'query'), problems.randomProblem);
router.get('/problems/:slug', optionalAuth, problems.getProblem);

// Judge
router.get('/judge/languages', judge.languages);
router.post('/judge/run', requireAuth, contests.blockDuringDryRun, judgeLimiter, validate(judge.runSchema), judge.run);
router.post('/submissions', requireAuth, contests.blockDuringDryRun, judgeLimiter, validate(judge.submitSchema), judge.submit);
router.get('/submissions/mine', requireAuth, validate(judge.mineQuerySchema, 'query'), judge.mySubmissions);
router.get('/submissions/:id', requireAuth, judge.getSubmission);
router.post('/judge/run-samples', requireAuth, contests.blockDuringDryRun, judgeLimiter, validate(judge.runSamplesSchema), judge.runSamples);

// Matches (Day 2)
router.get('/matches/mine', requireAuth, matches.myMatches);
router.get('/matches/:id', matches.getMatch);

// Challenges: user-authored problems (Day 6)
// 10 imports per minute per user: they call LeetCode / Codeforces
const importLimiter = rateLimit({ windowMs: 60_000, limit: 10, keyGenerator: (req) => req.user.id, standardHeaders: true, legacyHeaders: false });
router.post('/challenges/import', requireAuth, importLimiter, validate(challenges.importSchema), challenges.importChallenge);
router.post('/challenges/validate', requireAuth, judgeLimiter, validate(challenges.validateSchema), challenges.validateChallenge);
router.post('/challenges/generate', requireAuth, judgeLimiter, validate(challenges.generateSchema), challenges.generateTests);
router.get('/challenges/mine', requireAuth, challenges.myChallenges);
router.get('/challenges/ai-status', requireAuth, validate(challenges.aiStatusSchema, 'query'), challenges.aiStatus);
router.post('/challenges/:slug/host-check', requireAuth, challenges.hostCheckChallenge);
router.post('/challenges', requireAuth, validate(challenges.challengeSchema), challenges.createChallenge);
router.get('/challenges/:slug', requireAuth, challenges.getChallenge);
router.put('/challenges/:slug', requireAuth, validate(challenges.challengeSchema), challenges.updateChallenge);
router.delete('/challenges/:slug', requireAuth, challenges.deleteChallenge);

// Contests (Day 6)
router.get('/contests', optionalAuth, validate(contests.listSchema, 'query'), contests.listContests);
router.post('/contests', requireAuth, validate(contests.contestSchema), contests.createContest);
// Contest remix: a few AI calls + judge runs per request, so a tight per-user limit
const remixLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 5, keyGenerator: (req) => req.user.id, standardHeaders: true, legacyHeaders: false });
router.post('/contests/remix/plan', requireAuth, importLimiter, validate(contests.remixPlanSchema), contests.planContestRemix);
router.post('/contests/remix', requireAuth, remixLimiter, validate(contests.remixSchema), contests.remixContest);

// Saved remix sessions + Contest Assistant (owner-only). Every route that can start AI calls shares one per-user limit.
const aiLimiter = rateLimit({ windowMs: 10 * 60_000, limit: 20, keyGenerator: (req) => req.user.id, standardHeaders: true, legacyHeaders: false });
router.post('/challenges/auto-tests', requireAuth, aiLimiter, validate(challenges.autoTestsSchema), challenges.autoTests);
router.post('/remix-sessions', requireAuth, importLimiter, validate(remixSessions.createSchema), remixSessions.createSession);
router.get('/remix-sessions', requireAuth, remixSessions.findSession);
router.get('/remix-sessions/:id', requireAuth, remixSessions.getSession);
router.post('/remix-sessions/:id/statements', requireAuth, validate(remixSessions.statementSchema), remixSessions.setStatement);
router.post('/remix-sessions/:id/contests', requireAuth, importLimiter, validate(remixSessions.addContestSchema), remixSessions.addContest);
router.post('/remix-sessions/:id/link', requireAuth, validate(remixSessions.linkSchema), remixSessions.linkContest);
router.post('/remix-sessions/:id/dismiss', requireAuth, remixSessions.dismiss);
router.post('/remix-sessions/:id/build', requireAuth, aiLimiter, remixSessions.build);
router.post('/remix-sessions/:id/retry', requireAuth, aiLimiter, remixSessions.retry);
router.post('/remix-sessions/:id/chat', requireAuth, aiLimiter, validate(remixSessions.chatSchema), remixSessions.chat);
router.post('/remix-sessions/:id/use', requireAuth, validate(remixSessions.itemSchema), remixSessions.useItem);
router.post('/remix-sessions/:id/keep-old', requireAuth, validate(remixSessions.itemSchema), remixSessions.keepOld);
router.post('/remix-sessions/:id/try-another', requireAuth, aiLimiter, validate(remixSessions.itemSchema), remixSessions.tryAnother);
router.get('/contests/dry-run/counts', requireAuth, validate(contests.dryRunCountsSchema, 'query'), contests.dryRunCounts);
router.get('/contests/:slug', optionalAuth, contests.getContest);
router.patch('/contests/:slug', requireAuth, validate(contests.contestUpdateSchema), contests.updateContest);
router.delete('/contests/:slug', requireAuth, contests.deleteContest);
router.post('/contests/:slug/join', requireAuth, validate(contests.joinSchema), contests.joinContest);
router.get('/contests/:slug/leaderboard', optionalAuth, contests.leaderboard);
router.post('/contests/:slug/violations', requireAuth, validate(contests.violationSchema), contests.reportViolation);
router.post('/contests/:slug/finish', requireAuth, contests.finishContest);
router.post('/contests/:slug/participants/:userId/reinstate', requireAuth, validate(contests.reinstateSchema), contests.reinstateParticipant);
router.get('/contests/:slug/problems/:problemSlug', optionalAuth, contests.contestProblem);
router.get('/contests/:slug/problems/:problemSlug/dry-run', requireAuth, contests.getDryRun);
router.post('/contests/:slug/problems/:problemSlug/dry-run/start', requireAuth, contests.startDryRun);
router.post('/contests/:slug/problems/:problemSlug/dry-run/answer', requireAuth, validate(contests.dryRunAnswerSchema), contests.answerDryRun);
router.post('/contests/:slug/problems/:problemSlug/dry-run/skip', requireAuth, contests.skipDryRun);

// Recruiter assessments
router.get('/assessments', requireAuth, assessments.mine);
router.post('/assessments', requireAuth, validate(assessments.createSchema), assessments.create);
router.get('/assessments/:id', requireAuth, assessments.get);
router.patch('/assessments/:id', requireAuth, validate(assessments.updateSchema), assessments.update);
router.delete('/assessments/:id', requireAuth, assessments.remove);
router.post('/assessments/:id/rotate-link', requireAuth, assessments.rotateLink);
router.get('/assessments/:id/results', requireAuth, assessments.results);
router.get('/assessments/:id/candidates/:userId', requireAuth, assessments.candidateReport);
// candidate side, addressed by the invite token
router.get('/invites/:token', optionalAuth, assessments.invite);
router.post('/invites/:token/start', requireAuth, assessments.start);
router.post('/invites/:token/finish', requireAuth, assessments.finish);
router.get('/invites/:token/problems/:slug', requireAuth, assessments.problem);
router.post('/invites/:token/violations', requireAuth, validate(assessments.violationSchema), assessments.violation);

// Players (Day 4)
router.get('/leaderboard', validate(users.leaderboardQuery, 'query'), users.leaderboard);
router.get('/users/:username', optionalAuth, users.profile); // optional: the owner also sees their private contests

// Internal: realtime service only
router.post('/internal/matches', requireInternal, validate(matches.recordSchema), matches.recordMatch);
router.get('/internal/users/:id/rating', requireInternal, users.internalRating);
router.get('/internal/problems/:slug/test-count', requireInternal, problems.internalTestCount);

export default router;
