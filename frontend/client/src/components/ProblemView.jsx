import { Fragment } from 'react';
import { Clock, ExternalLink, MemoryStick, Tag, User } from 'lucide-react';
import { miniMarkdown } from '../lib/format';
import DifficultyBadge from './DifficultyBadge';

/** "10^5" → 10<sup>5</sup>, without using innerHTML */
function Powers({ text }) {
  return String(text)
    .split(/(\d+\^-?\d+)/)
    .map((part, i) => {
      const m = part.match(/^(\d+)\^(-?\d+)$/);
      return m ? <Fragment key={i}>{m[1]}<sup>{m[2]}</sup></Fragment> : <Fragment key={i}>{part}</Fragment>;
    });
}

/** Constraints as a bullet list: one per line, or split "a ≤ n ≤ b, c ≤ m" at the commas between clauses */
function splitConstraints(src = '') {
  const lines = src.split('\n').map((l) => l.replace(/^[-*•]\s*/, '').trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  return src.split(/,\s+(?=[^,]*[≤≥<>=])/).map((l) => l.trim()).filter(Boolean);
}

function Section({ title, children }) {
  if (!children) return null;
  return (
    <section className="mt-6">
      <h3 className="mb-2 text-sm font-semibold text-zinc-100">{title}</h3>
      <div className="text-[14px] leading-7 text-zinc-300">{children}</div>
    </section>
  );
}

function Chip({ icon: Icon, children, href }) {
  const cls = 'inline-flex items-center gap-1.5 rounded-full bg-white/[0.07] px-2.5 py-1 text-xs text-zinc-300';
  if (href) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-white/[0.12] hover:text-white`}>
        {Icon && <Icon size={13} />} {children}
      </a>
    );
  }
  return <span className={cls}>{Icon && <Icon size={13} />} {children}</span>;
}

/** Problem statement, LeetCode-style: title, chips, statement, examples in left-ruled blocks, constraints list, topics */
export default function ProblemView({ problem, afterExamples }) {
  const constraints = splitConstraints(problem.constraints);
  return (
    <article className="h-full overflow-y-auto px-5 py-5">
      <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">{problem.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <DifficultyBadge difficulty={problem.difficulty} />
        <Chip icon={Clock}>{problem.timeLimitMs} ms</Chip>
        <Chip icon={MemoryStick}>{problem.memoryLimitMb} MB</Chip>
        {problem.author?.username && <Chip icon={User}>by {problem.author.username}</Chip>}
        {problem.source?.url && (
          <Chip icon={ExternalLink} href={problem.source.url}>
            {problem.source.site === 'leetcode' ? 'LeetCode' : 'Codeforces'} · {problem.source.title}
          </Chip>
        )}
      </div>

      <div className="prose-problem mt-5 text-[14px] leading-7 text-zinc-200" dangerouslySetInnerHTML={{ __html: miniMarkdown(problem.description) }} />

      <Section title="Input">{problem.inputFormat}</Section>
      <Section title="Output">{problem.outputFormat}</Section>

      {problem.samples.map((s, i) => (
        <section key={i} className="mt-6">
          <h3 className="mb-2 text-sm font-semibold text-zinc-100">Example {i + 1}:</h3>
          <div className="space-y-2 border-l-2 border-zinc-700 pl-4 text-[13px]">
            <div>
              <span className="font-semibold text-zinc-100">Input:</span>
              <pre className="mt-1 whitespace-pre-wrap font-mono text-zinc-300">{s.input}</pre>
            </div>
            <div>
              <span className="font-semibold text-zinc-100">Output:</span>
              <pre className="mt-1 whitespace-pre-wrap font-mono text-zinc-300">{s.output}</pre>
            </div>
            {s.explanation && (
              <div className="leading-6 text-zinc-300">
                <span className="font-semibold text-zinc-100">Explanation: </span>
                {s.explanation}
              </div>
            )}
          </div>
        </section>
      ))}

      {afterExamples}

      {constraints.length > 0 && (
        <Section title="Constraints:">
          <ul className="list-disc space-y-2 pl-5 marker:text-zinc-500">
            {constraints.map((c, i) => (
              <li key={i}>
                <code className="rounded-md border border-white/[0.06] bg-white/[0.07] px-1.5 py-0.5 font-mono text-[12.5px] text-zinc-200">
                  <Powers text={c} />
                </code>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {problem.tags?.length > 0 && (
        <div className="mt-8 border-t border-line pt-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-400"><Tag size={13} /> Topics</div>
          <div className="flex flex-wrap gap-1.5">
            {problem.tags.map((t) => (
              <span key={t} className="rounded-full bg-white/[0.07] px-2.5 py-1 text-xs text-zinc-300">{t}</span>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
