/** Shared helpers for seed problems (kept separate to avoid circular imports). */

// Seeded PRNG so `npm run seed` is deterministic
export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
export const arr = (r, n, lo, hi) => Array.from({ length: n }, () => int(r, lo, hi));

const starter = {
  python: (hint) => `import sys\n\ndef main():\n    data = sys.stdin.read().split()\n    # ${hint}\n\nmain()\n`,
  javascript: (hint) =>
    `const data = require('fs').readFileSync(0, 'utf8').trim().split(/\\s+/);\n// ${hint}\n`,
  cpp: (hint) =>
    `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // ${hint}\n    return 0;\n}\n`,
};
starter.java = (hint) =>
  `import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws IOException {\n        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));\n        // ${hint}\n    }\n}\n`;
export const starters = (hint) => ({
  python: starter.python(hint),
  javascript: starter.javascript(hint),
  cpp: starter.cpp(hint),
  java: starter.java(hint),
});
