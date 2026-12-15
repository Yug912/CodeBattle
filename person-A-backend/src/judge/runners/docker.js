/**
 * DOCKER runner: every compile/run happens in a throwaway container with
 *   no network, capped memory (no swap), capped CPU and PIDs, dropped capabilities, and a non-root user.
 * Container startup adds ~300–800 ms, so we give the wall clock extra slack (STARTUP_SLACK_MS)
 * and subtract it when reporting time. Day 3 TODO: keep warm containers and run all tests in one container.
 */
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { execProcess } from '../exec.js';

const STARTUP_SLACK_MS = 1500;

function dockerArgs({ image, dir, memoryMb, name, readOnlyMount, cmd, tmpfsMb = 16 }) {
  return [
    'run', '--rm', '-i',
    '--name', name,
    '--network', 'none',
    '--memory', `${memoryMb}m`, '--memory-swap', `${memoryMb}m`,
    '--cpus', '1',
    '--pids-limit', '64',
    '--cap-drop', 'ALL',
    '--read-only',                       // root filesystem is immutable (Day 3)
    '--ulimit', 'nofile=64:64',
    '--ulimit', 'fsize=16777216:16777216', // max 16 MB per written file
    '--log-driver', 'none',
    '--security-opt', 'no-new-privileges',
    '--user', '65534:65534', // nobody
    '-v', `${dir}:/box${readOnlyMount ? ':ro' : ''}`,
    '-w', '/box',
    '-e', 'HOME=/tmp',
    '--tmpfs', `/tmp:rw,exec,size=${tmpfsMb}m`,
    image,
    ...cmd,
  ];
}

function killContainer(name) {
  spawn('docker', ['kill', name], { stdio: 'ignore' }).on('error', () => {});
}

async function dockerExec({ image, dir, cmd, input, timeoutMs, memoryMb, readOnlyMount, tmpfsMb }) {
  const name = `cb-${randomUUID()}`;
  const res = await execProcess({
    cmd: 'docker',
    args: dockerArgs({ image, dir, memoryMb, name, readOnlyMount, cmd, tmpfsMb }),
    input,
    timeoutMs: timeoutMs + STARTUP_SLACK_MS,
    onTimeout: () => killContainer(name),
    env: process.env, // docker CLI needs DOCKER_HOST etc.
  });
  res.timeMs = Math.max(0, res.timeMs - 400); // rough startup subtraction, for display only
  if (res.exitCode === 137 && !res.timedOut) res.oom = true;
  // Docker CLI errors (image missing, daemon down) exit with 125
  if (res.exitCode === 125) res.infraError = res.stderr.trim();
  return res;
}

export const dockerRunner = {
  name: 'docker',

  compile(lang, dir) {
    return dockerExec({ image: lang.image, dir, cmd: lang.compile, input: '', timeoutMs: 30000, memoryMb: 1024, tmpfsMb: 128 });
  },

  run(lang, dir, input, { timeoutMs, memoryMb }) {
    return dockerExec({ image: lang.image, dir, cmd: lang.run, input, timeoutMs, memoryMb, readOnlyMount: true });
  },
};
