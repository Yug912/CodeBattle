import { Check } from 'lucide-react';

/**
 * The checks the server and judge ran on an AI-made problem. Every line comes from the server's measurements
 * (problem.aiChecks), never from the AI.
 */
export function aiCheckLines(c) {
  if (!c) return [];
  return [
    c.compiles && 'The solution compiles',
    c.originalExamples && `Gives the original answers on ${c.originalExamples.passed} of ${c.originalExamples.total} original examples`,
    c.bruteAgreement && `Agrees with a separately written brute-force solution on ${c.bruteAgreement.inputs} small inputs`,
    c.singleAnswer && 'One correct output per input',
    c.tests != null && `${c.tests} hidden tests, slowest ${c.slowestMs} ms (limit ${c.timeLimitMs} ms)`,
    c.dryRunInputs > 0 && `${c.dryRunInputs} small inputs saved for Dry Run`,
  ].filter(Boolean);
}

export default function AiChecks({ checks, className = '' }) {
  const lines = aiCheckLines(checks);
  if (!lines.length) return null;
  return (
    <ul className={`space-y-0.5 text-xs text-zinc-400 ${className}`} data-testid="ai-checks">
      {lines.map((l) => (
        <li key={l} className="flex items-start gap-1.5">
          <Check size={12} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden /> {l}
        </li>
      ))}
      {checks.attempts > 1 && <li className="pl-[18px] text-zinc-500">Passed on the second try (the first version failed a check)</li>}
    </ul>
  );
}
