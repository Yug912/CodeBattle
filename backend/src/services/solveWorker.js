/**
 * Worker: runs an official problem's seed solve() on some inputs (Dry Run expected outputs).
 * Runs in its own thread so the API can enforce a time limit by terminating it.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { PROBLEMS } from '../seed/problems.js';

const problem = PROBLEMS.find((p) => p.slug === workerData.slug);
try {
  if (!problem) parentPort.postMessage({ error: 'no official solver for this problem' });
  else parentPort.postMessage({ outputs: workerData.inputs.map((input) => String(problem.solve(input))) });
} catch (e) {
  parentPort.postMessage({ error: `the solver failed on that input (${e.message})` });
}
