// '/api' in production builds (same origin behind nginx)
const API_URL = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'cb_token';

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set: (t) => {
    try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode */ }
  },
};

export async function request(path, { method = 'GET', body, signal, keepalive } = {}) {
  const token = tokenStore.get();
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      signal,
      keepalive, // lets a report finish even while the page is closing
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(token && { authorization: `Bearer ${token}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized();
    throw new ApiError(data?.error?.message ?? `Request failed (${res.status})`, res.status, data?.error?.details);
  }
  return data;
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  me: () => request('/auth/me'),
  updateMe: (body) => request('/auth/me', { method: 'PATCH', body }),
  authProviders: () => request('/auth/providers'),
  googleLogin: (credential, username, password) =>
    request('/auth/google', { method: 'POST', body: { credential, ...(username && { username }), ...(password && { password }) } }),
  forgotPassword: (email) => request('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (body) => request('/auth/reset-password', { method: 'POST', body }),
  problems: (difficulty, source) => {
    const q = new URLSearchParams();
    if (difficulty) q.set('difficulty', difficulty);
    if (source) q.set('source', source);
    return request(`/problems${q.size ? `?${q}` : ''}`);
  },
  problem: (slug) => request(`/problems/${encodeURIComponent(slug)}`),
  languages: () => request('/judge/languages'),
  run: (body) => request('/judge/run', { method: 'POST', body }),
  submit: (body) => request('/submissions', { method: 'POST', body }),
  getSubmission: (id) => request(`/submissions/${id}`),
  mySubmissions: (problem) => request(`/submissions/mine${problem ? `?problem=${encodeURIComponent(problem)}` : ''}`),
  runSamples: (body) => request('/judge/run-samples', { method: 'POST', body }),
  myMatches: () => request('/matches/mine'),
  leaderboard: () => request('/leaderboard'),
  profile: (username) => request(`/users/${encodeURIComponent(username)}`),

  // Day 6: challenges (user-authored problems)
  myChallenges: () => request('/challenges/mine'),
  challenge: (slug) => request(`/challenges/${encodeURIComponent(slug)}`),
  createChallenge: (body) => request('/challenges', { method: 'POST', body }),
  updateChallenge: (slug, body) => request(`/challenges/${encodeURIComponent(slug)}`, { method: 'PUT', body }),
  deleteChallenge: (slug) => request(`/challenges/${encodeURIComponent(slug)}`, { method: 'DELETE' }),
  validateChallenge: (body) => request('/challenges/validate', { method: 'POST', body }),
  generateTests: (body) => request('/challenges/generate', { method: 'POST', body }),
  autoTests: (body) => request('/challenges/auto-tests', { method: 'POST', body }),
  importChallenge: (url) => request('/challenges/import', { method: 'POST', body: { url } }),

  // Recruiter assessments
  myAssessments: () => request('/assessments'),
  assessment: (id) => request(`/assessments/${id}`),
  createAssessment: (body) => request('/assessments', { method: 'POST', body }),
  updateAssessment: (id, body) => request(`/assessments/${id}`, { method: 'PATCH', body }),
  deleteAssessment: (id) => request(`/assessments/${id}`, { method: 'DELETE' }),
  rotateAssessmentLink: (id) => request(`/assessments/${id}/rotate-link`, { method: 'POST' }),
  assessmentResults: (id) => request(`/assessments/${id}/results`),
  candidateReport: (id, userId) => request(`/assessments/${id}/candidates/${userId}`),
  invite: (token) => request(`/invites/${encodeURIComponent(token)}`),
  startAssessment: (token) => request(`/invites/${encodeURIComponent(token)}/start`, { method: 'POST' }),
  finishAssessment: (token) => request(`/invites/${encodeURIComponent(token)}/finish`, { method: 'POST' }),
  assessmentProblem: (token, slug) => request(`/invites/${encodeURIComponent(token)}/problems/${encodeURIComponent(slug)}`),
  reportAssessmentViolation: (token, type, { keepalive } = {}) =>
    request(`/invites/${encodeURIComponent(token)}/violations`, { method: 'POST', body: { type }, keepalive }),

  // Day 6: contests
  contests: (status) => request(`/contests?status=${status}`),
  contest: (slug) => request(`/contests/${encodeURIComponent(slug)}`),
  createContest: (body) => request('/contests', { method: 'POST', body }),
  updateContest: (slug, body) => request(`/contests/${encodeURIComponent(slug)}`, { method: 'PATCH', body }),
  deleteContest: (slug) => request(`/contests/${encodeURIComponent(slug)}`, { method: 'DELETE' }),
  joinContest: (slug, code) => request(`/contests/${encodeURIComponent(slug)}/join`, { method: 'POST', body: { code } }),
  planRemix: (contests, count) => request('/contests/remix/plan', { method: 'POST', body: { contests, count } }),
  remixContests: (contests, count, picks, poolSize) => request('/contests/remix', { method: 'POST', body: { contests, count, picks, poolSize } }),
  // saved remix sessions + Contest Assistant
  createRemixSession: (contests, count, contestSlug) => request('/remix-sessions', { method: 'POST', body: { contests, count, ...(contestSlug && { contestSlug }) } }),
  findRemixSession: (contest) => request(contest ? `/remix-sessions?contest=${encodeURIComponent(contest)}` : '/remix-sessions?unlinked=1'),
  dismissRemix: (id) => request(`/remix-sessions/${id}/dismiss`, { method: 'POST' }),
  remixSession: (id) => request(`/remix-sessions/${id}`),
  setRemixStatement: (id, index, statement, examples) => request(`/remix-sessions/${id}/statements`, { method: 'POST', body: { index, statement, examples } }),
  addRemixContest: (id, contest) => request(`/remix-sessions/${id}/contests`, { method: 'POST', body: { contest } }),
  linkRemixSession: (id, contestSlug) => request(`/remix-sessions/${id}/link`, { method: 'POST', body: { contestSlug } }),
  buildRemix: (id) => request(`/remix-sessions/${id}/build`, { method: 'POST' }),
  retryRemix: (id) => request(`/remix-sessions/${id}/retry`, { method: 'POST' }),
  remixChat: (id, message, problems) => request(`/remix-sessions/${id}/chat`, { method: 'POST', body: { message, problems } }),
  remixUse: (id, index) => request(`/remix-sessions/${id}/use`, { method: 'POST', body: { index } }),
  remixKeepOld: (id, index) => request(`/remix-sessions/${id}/keep-old`, { method: 'POST', body: { index } }),
  remixTryAnother: (id, index) => request(`/remix-sessions/${id}/try-another`, { method: 'POST', body: { index } }),
  aiStatus: (slugs) => request(`/challenges/ai-status?slugs=${encodeURIComponent(slugs.join(','))}`),
  hostCheck: (slug) => request(`/challenges/${encodeURIComponent(slug)}/host-check`, { method: 'POST' }),
  contestLeaderboard: (slug) => request(`/contests/${encodeURIComponent(slug)}/leaderboard`),
  reportViolation: (slug, type, { keepalive } = {}) =>
    request(`/contests/${encodeURIComponent(slug)}/violations`, { method: 'POST', body: { type }, keepalive }),
  reinstateParticipant: (slug, userId, warnings) =>
    request(`/contests/${encodeURIComponent(slug)}/participants/${encodeURIComponent(userId)}/reinstate`, { method: 'POST', body: { warnings } }),
  finishContest: (slug) => request(`/contests/${encodeURIComponent(slug)}/finish`, { method: 'POST' }),
  dryRunCounts: (slugs) => request(`/contests/dry-run/counts?slugs=${encodeURIComponent(slugs.join(','))}`),
  dryRun: (slug, problemSlug) => request(`/contests/${encodeURIComponent(slug)}/problems/${encodeURIComponent(problemSlug)}/dry-run`),
  startDryRun: (slug, problemSlug) =>
    request(`/contests/${encodeURIComponent(slug)}/problems/${encodeURIComponent(problemSlug)}/dry-run/start`, { method: 'POST' }),
  answerDryRun: (slug, problemSlug, slot, answer) =>
    request(`/contests/${encodeURIComponent(slug)}/problems/${encodeURIComponent(problemSlug)}/dry-run/answer`, { method: 'POST', body: { slot, answer } }),
  skipDryRun: (slug, problemSlug) =>
    request(`/contests/${encodeURIComponent(slug)}/problems/${encodeURIComponent(problemSlug)}/dry-run/skip`, { method: 'POST' }),
  contestProblem: (slug, problemSlug) =>
    request(`/contests/${encodeURIComponent(slug)}/problems/${encodeURIComponent(problemSlug)}`),
};
