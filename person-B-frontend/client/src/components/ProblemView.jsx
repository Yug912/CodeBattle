import { miniMarkdown } from '../lib/format';
import DifficultyBadge from './DifficultyBadge';

function Block({ title, children }) {
  if (!children) return null;
  return (
    <section className="mt-5">
      <h3 className="mb-1 text-sm font-semibold text-zinc-300">{title}</h3>
      <div className="text-sm text-zinc-300">{children}</div>
    </section>
  );
}

export default function ProblemView({ problem }) {
  return (
    <article className="h-full overflow-y-auto p-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">{problem.title}</h1>
        <DifficultyBadge difficulty={problem.difficulty} />
        {problem.author?.username && <span className="text-xs text-sky-300">by {problem.author.username}</span>}
      </div>
      {problem.source?.url && (
        <a href={problem.source.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-xs text-zinc-500 hover:text-zinc-300">
          Source: {problem.source.site === 'leetcode' ? 'LeetCode' : 'Codeforces'} · {problem.source.title} ↗
        </a>
      )}
      <p className="mt-1 text-xs text-zinc-500">
        Time {problem.timeLimitMs} ms · Memory {problem.memoryLimitMb} MB · stdin → stdout
      </p>
      <div className="prose-problem mt-4 text-sm text-zinc-200" dangerouslySetInnerHTML={{ __html: miniMarkdown(problem.description) }} />
      <Block title="Input">{problem.inputFormat}</Block>
      <Block title="Output">{problem.outputFormat}</Block>
      <Block title="Constraints">{problem.constraints}</Block>
      {problem.samples.map((s, i) => (
        <section key={i} className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-zinc-300">Example {i + 1}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <div className="label">Input</div>
              <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-3 font-mono text-xs">{s.input}</pre>
            </div>
            <div>
              <div className="label">Output</div>
              <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-3 font-mono text-xs">{s.output}</pre>
            </div>
          </div>
          {s.explanation && <p className="mt-2 text-xs text-zinc-400">{s.explanation}</p>}
        </section>
      ))}
    </article>
  );
}
