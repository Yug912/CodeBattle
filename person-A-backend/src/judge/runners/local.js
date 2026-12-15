/**
 * LOCAL runner: runs code directly on the host. Fast and needs no Docker, so it's good for dev.
 * ⚠️ NOT a sandbox. User code can touch the filesystem and network. Never use it in production.
 */
import { execProcess } from '../exec.js';

export const localRunner = {
  name: 'local',

  async compile(lang, dir) {
    const [cmd, ...args] = lang.compile;
    return execProcess({ cmd, args, cwd: dir, timeoutMs: 15000 });
  },

  async run(lang, dir, input, { timeoutMs }) {
    const [cmd, ...args] = lang.run;
    return execProcess({ cmd, args, cwd: dir, input, timeoutMs });
  },
};
