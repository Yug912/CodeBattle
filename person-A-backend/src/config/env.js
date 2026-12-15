import 'dotenv/config';
import os from 'node:os';
import path from 'node:path';

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Missing env var ${name}`);
  return v;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  mongoUri: required('MONGO_URI', 'mongodb://127.0.0.1:27017/codebattle'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  clientOrigin: (process.env.CLIENT_ORIGIN ?? 'http://localhost:5173').split(','),
  judgeMode: process.env.JUDGE_MODE === 'docker' ? 'docker' : 'local',
  // Must be a dir Docker can bind-mount. Colima/Docker Desktop on macOS only share $HOME by default.
  judgeWorkDir: process.env.JUDGE_WORK_DIR || path.join(os.homedir(), '.codebattle-judge'),
  judgeMaxConcurrency: Number(process.env.JUDGE_MAX_CONCURRENCY ?? 4),
  judgeMaxQueue: Number(process.env.JUDGE_MAX_QUEUE ?? 50),
  realtimeUrl: process.env.REALTIME_URL ?? 'http://localhost:4001',
  internalKey: process.env.INTERNAL_KEY ?? '',
  isProd: process.env.NODE_ENV === 'production',
  // e.g. 1 when running behind one reverse proxy (nginx). Off by default.
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,
};
