import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

// programs the judge runs at once: by default the server's cores minus 2 (for the API and database), 2–32
const cores = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
const autoJudge = Math.max(2, Math.min(32, cores - 2));
// an empty value (e.g. `JUDGE_MAX_CONCURRENCY=` in an env file) counts as unset, never as 0
const num = (name, fallback) => {
  const v = process.env[name];
  return v === undefined || v.trim() === '' ? fallback : Number(v);
};
const judgeConcurrency = num('JUDGE_MAX_CONCURRENCY', autoJudge);

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing env var ${name}`);
  return v;
}

export const env = {
  port: num('PORT', 4000),
  mongoUri: required('MONGO_URI', 'mongodb://127.0.0.1:27017/codebattle'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  clientOrigin: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(','),
  judgeMode: process.env.JUDGE_MODE === 'docker' ? 'docker' : 'local',
  // Must be a dir Docker can bind-mount. Colima/Docker Desktop on macOS only share $HOME by default.
  judgeWorkDir: process.env.JUDGE_WORK_DIR || path.join(os.homedir(), '.codebattle-judge'),
  judgeMaxConcurrency: judgeConcurrency,
  // Run / Run samples / battle requests allowed to wait before "judge busy" (contest submissions are queued separately)
  judgeMaxQueue: num('JUDGE_MAX_QUEUE', Math.max(50, judgeConcurrency * 12)),
  realtimeUrl: process.env.REALTIME_URL ?? 'http://localhost:4001',
  internalKey: process.env.INTERNAL_KEY ?? '',
  isProd: process.env.NODE_ENV === 'production',
  // e.g. 1 when running behind one reverse proxy (nginx). Off by default.
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,

  // Login limits. A whole college can share one address, so the per-address limit is high and
  // wrong passwords are counted per account instead.
  authIpLimit: num('AUTH_IP_LIMIT', 2000), // log in / sign up requests per address per 15 min
  loginFailLimit: num('LOGIN_FAIL_LIMIT', 10), // wrong passwords per account per 15 min
  // "Continue with Google": the OAuth client ID from Google Cloud Console (empty = button hidden)
  // tests set this themselves, so a real ID in .env doesn't change them
  googleClientId: process.env.NODE_ENV === 'test' ? '' : (process.env.GOOGLE_CLIENT_ID ?? ''),
  // sign up with an email form: 'auto' = only when Google sign-in isn't set up; 'on' / 'off' to force
  emailSignup: (process.env.EMAIL_SIGNUP ?? 'auto').toLowerCase(),
  // emails the server may send per day (UTC). A Gmail account allows about 500, so stop a little before
  // who hears about email problems (daily limit reached, sending failing); at most one alert per kind a day
  alertEmail: process.env.NODE_ENV === 'test' ? '' : (process.env.ALERT_EMAIL ?? ''),
  mailDailyLimit: num('MAIL_DAILY_LIMIT', 450),
  resetEmailLimit: num('RESET_EMAIL_LIMIT', 30), // forgot / reset password requests per email per 15 min
  rateLimitAllowIps: (process.env.RATE_LIMIT_ALLOW_IPS ?? '').split(',').map((s) => s.trim()).filter(Boolean),

  // Contest submission queue: accept at once, judge in the background (on unless SUBMISSION_QUEUE=off; off in tests)
  submitQueue: process.env.SUBMISSION_QUEUE ? process.env.SUBMISSION_QUEUE !== 'off' : process.env.NODE_ENV !== 'test',
  submitMaxPending: num('SUBMIT_MAX_PENDING', 2), // waiting submissions per person per contest
  submitWorkers: num('SUBMIT_WORKERS', judgeConcurrency),
  // the leaderboard is worked out at most this often per contest, however many people load it
  leaderboardCacheMs: num('LEADERBOARD_CACHE_MS', process.env.NODE_ENV === 'test' ? 0 : 3000),
};
