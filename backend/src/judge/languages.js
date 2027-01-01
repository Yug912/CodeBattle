/**
 * Language registry. To add a language, add one entry here (and a starter template in the seed).
 * - file:      source file name written into the sandbox dir
 * - compile:   argv to compile (omit for interpreted languages)
 * - run:       argv to execute
 * - image:     Docker image used when JUDGE_MODE=docker
 * - timeFactor multiplies the problem time limit (slow interpreters get extra time)
 */
export const LANGUAGES = {
  // C++ first: it is the default language everywhere (the editor picks the first one)
  cpp: {
    name: 'C++17 (g++)',
    monaco: 'cpp',
    file: 'main.cpp',
    compile: ['g++', '-O2', '-std=c++17', '-o', 'main', 'main.cpp'],
    run: ['./main'],
    image: 'gcc:13',
    timeFactor: 1,
  },
  // same compiler (gcc 13), newer standards. gcc 13 has no <print> yet (std::print arrives in gcc 14)
  cpp20: {
    name: 'C++20 (g++)',
    monaco: 'cpp',
    file: 'main.cpp',
    compile: ['g++', '-O2', '-std=c++20', '-o', 'main', 'main.cpp'],
    run: ['./main'],
    image: 'gcc:13',
    timeFactor: 1,
  },
  cpp23: {
    name: 'C++23 (g++)',
    monaco: 'cpp',
    file: 'main.cpp',
    compile: ['g++', '-O2', '-std=c++23', '-o', 'main', 'main.cpp'],
    run: ['./main'],
    image: 'gcc:13',
    timeFactor: 1,
  },
  python: {
    name: 'Python 3',
    monaco: 'python',
    file: 'main.py',
    run: ['python3', '-I', 'main.py'],
    image: 'python:3.12-alpine',
    timeFactor: 2,
  },
  // Day 3. The class must be named Main.
  java: {
    name: 'Java 21',
    monaco: 'java',
    file: 'Main.java',
    compile: ['javac', '-encoding', 'UTF-8', 'Main.java'],
    run: ['java', '-Xss64m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-cp', '.', 'Main'],
    image: 'eclipse-temurin:21-jdk-alpine',
    timeFactor: 2,
    extraMemoryMb: 128, // JVM overhead on top of the problem limit
  },
  javascript: {
    name: 'JavaScript (Node.js)',
    monaco: 'javascript',
    file: 'main.js',
    run: ['node', 'main.js'],
    image: 'node:20-alpine',
    timeFactor: 1.5,
  },
};

export const LANGUAGE_IDS = Object.keys(LANGUAGES);

/** Is the toolchain for a language installed on this machine? (only matters for JUDGE_MODE=local) */
export async function localToolchainAvailable(id) {
  const { execFile } = await import('node:child_process');
  const bin = (LANGUAGES[id].compile ?? LANGUAGES[id].run)[0];
  return new Promise((r) => execFile(bin, ['--version'], { timeout: 5000 }, (err) => r(!err)));
}

export function listLanguages() {
  return LANGUAGE_IDS.map((id) => ({ id, name: LANGUAGES[id].name, monaco: LANGUAGES[id].monaco }));
}
