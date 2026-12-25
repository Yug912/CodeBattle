import { spawn } from 'node:child_process';

// stdout must fit the largest expected output a challenge may have (tests are capped at 256 KB), with headroom.
// Anything past this is "Output limit exceeded" and the process is killed.
const MAX_STDOUT_BYTES = 1024 * 1024; // 1 MB
const MAX_STDERR_BYTES = 64 * 1024; // 64 KB

/**
 * Spawn a process, feed stdin, enforce a wall-clock timeout and an output cap.
 * Never rejects. Always resolves with a result object.
 */
export function execProcess({ cmd, args, cwd, input = '', timeoutMs, onTimeout, env }) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    let stdout = '';
    let stderr = '';
    let outBytes = 0;
    let errBytes = 0;
    let timedOut = false;
    let outputExceeded = false;
    let settled = false;

    const child = spawn(cmd, args, { cwd, env: env ?? minimalEnv(), stdio: ['pipe', 'pipe', 'pipe'] });

    const kill = () => {
      try { child.kill('SIGKILL'); } catch { /* already dead */ }
    };

    const timer = setTimeout(() => {
      timedOut = true;
      onTimeout?.();
      kill();
    }, timeoutMs);

    const collect = (which) => (chunk) => {
      if (which === 'out') {
        outBytes += chunk.length;
        if (outBytes > MAX_STDOUT_BYTES) {
          outputExceeded = true;
          kill();
          return;
        }
        stdout += chunk;
      } else {
        errBytes += chunk.length;
        if (errBytes <= MAX_STDERR_BYTES) stderr += chunk; // keep running; just stop collecting noise
      }
    };
    child.stdout.on('data', collect('out'));
    child.stderr.on('data', collect('err'));

    const finish = (exitCode, signal, spawnError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const timeMs = Number(process.hrtime.bigint() - start) / 1e6;
      resolve({
        stdout,
        stderr: (spawnError ? `${spawnError.message}\n` : '') + stderr.slice(0, MAX_STDERR_BYTES),
        exitCode: exitCode ?? (spawnError ? -1 : null),
        signal,
        timeMs: Math.round(timeMs),
        timedOut,
        outputExceeded,
      });
    };

    child.on('error', (err) => finish(-1, null, err));
    child.on('close', (code, signal) => finish(code, signal));

    // A program that never reads stdin causes EPIPE. Ignore it.
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

function minimalEnv() {
  return { PATH: process.env.PATH, HOME: process.env.HOME ?? '/tmp', LANG: 'C.UTF-8' };
}
