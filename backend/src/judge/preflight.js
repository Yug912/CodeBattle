/**
 * Judge preflight (Day 3). Runs once at boot:
 *   docker mode: is the daemon reachable? are the images present (pull any that are missing)? can a container
 *     actually read the mounted work dir? (This catches Colima/Docker Desktop file-sharing problems.)
 *   local mode: which toolchains are installed?
 * The result is shown at GET /api/health → judge.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { env } from '../config/env.js';
import { LANGUAGES, LANGUAGE_IDS, localToolchainAvailable } from './languages.js';
import { logger } from '../utils/logger.js';

const exec = promisify(execFile);
const status = { ready: false, checkedAt: null, languages: {}, problems: [] };

export const preflightStatus = () => ({ ready: status.ready, languages: status.languages, problems: status.problems });

async function dockerPreflight() {
  try {
    await exec('docker', ['info', '--format', '{{.ServerVersion}}'], { timeout: 10000 });
  } catch {
    status.problems.push('Docker daemon not reachable. Start Docker/Colima, or set JUDGE_MODE=local for dev.');
    return;
  }
  await Promise.all(
    LANGUAGE_IDS.map(async (id) => {
      const { image } = LANGUAGES[id];
      try {
        await exec('docker', ['image', 'inspect', image], { timeout: 10000 });
        status.languages[id] = 'ready';
      } catch {
        status.languages[id] = 'pulling';
        logger.info({ image }, 'pulling judge image');
        try {
          await exec('docker', ['pull', '-q', image], { timeout: 10 * 60 * 1000 });
          status.languages[id] = 'ready';
          logger.info({ image }, 'pulled judge image');
        } catch (e) {
          status.languages[id] = 'unavailable';
          status.problems.push(`Could not pull ${image}: ${e.message.split('\n')[0]}`);
        }
      }
    }),
  );
  // End-to-end self test: write → mount → run
  const { runCode } = await import('./index.js');
  try {
    const res = await runCode({ language: 'python', code: 'print(6*7)', input: '' });
    if (res.stdout.trim() !== '42') {
      status.problems.push(
        `Self-test failed (status ${res.status}): ${res.stderr.trim().slice(0, 200)}. ` +
          `Make sure JUDGE_WORK_DIR (${env.judgeWorkDir}) is shared with Docker.`,
      );
    }
  } catch (e) {
    status.problems.push(`Self-test error: ${e.message}`);
  }
}

async function localPreflight() {
  await Promise.all(
    LANGUAGE_IDS.map(async (id) => {
      status.languages[id] = (await localToolchainAvailable(id)) ? 'ready' : 'unavailable';
    }),
  );
}

export async function runPreflight() {
  status.problems = [];
  if (env.judgeMode === 'docker') await dockerPreflight();
  else await localPreflight();
  status.ready = status.problems.length === 0 && Object.values(status.languages).some((v) => v === 'ready');
  status.checkedAt = new Date();
  status.problems.forEach((p) => logger.error({ problem: p }, 'judge preflight problem'));
  logger[status.ready ? 'info' : 'error']({ languages: status.languages }, `judge preflight ${status.ready ? 'OK' : 'FAILED'}`);
  return status;
}
