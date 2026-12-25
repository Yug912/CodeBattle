import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDateTime, miniMarkdown } from '../../lib/format';
import { useAssessment } from './AssessmentShell';
import DifficultyBadge from '../../components/DifficultyBadge';
import { Ban, CheckCircle2 } from 'lucide-react';
import IconBadge from '../../components/IconBadge';

/** Candidate landing for an invite link: intro → in progress (problem list) → submitted */
export default function AssessmentHome() {
  const { data, token, me, running, start } = useAssessment();
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);

  if (data.isOwner) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="card border-amber-500/40">
          <h1 className="text-xl font-bold">Candidate preview: {data.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">This is what candidates see. You can't take your own assessment.</p>
          <ol className="mt-4 space-y-1 text-sm">
            {data.problems?.map((p) => <li key={p.slug}>Q{p.index + 1}. {p.title} · {p.points} pts</li>)}
          </ol>
        </div>
      </div>
    );
  }

  if (me.status === 'finished') {
    return (
      <div className="mx-auto mt-16 max-w-lg px-4 text-center">
        <IconBadge icon={me.disqualified ? Ban : CheckCircle2} tone={me.disqualified ? 'danger' : 'brand'} size="xl" />
        <h1 className="mt-4 text-2xl font-bold">{me.disqualified ? 'Your assessment was ended' : 'Assessment submitted'}</h1>
        <p className="mt-2 text-zinc-400">
          {me.disqualified
            ? `It ended after ${data.maxWarnings} proctoring warnings. Everything you submitted before that was saved and shared with the recruiter.`
            : `Thanks for completing "${data.title}". Your solutions were sent to ${data.recruiter ?? 'the recruiter'}, who will be in touch.`}
        </p>
        <Link to="/" className="btn-secondary mt-6">Go to CodeBattle</Link>
      </div>
    );
  }

  if (running) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-xl font-bold">Problems</h1>
        <p className="text-sm text-zinc-500">Solve in any order. Every test you pass earns partial points, and your best attempt counts.</p>
        <ul className="mt-4 divide-y divide-zinc-800 overflow-hidden rounded-xl border border-zinc-800">
          {data.problems.map((p) => (
            <li key={p.slug}>
              <Link to={`/a/${token}/p/${p.slug}`} className="flex flex-wrap items-center gap-3 px-5 py-4 hover:bg-zinc-900">
                <span className="font-mono text-zinc-500">Q{p.index + 1}</span>
                <span className="font-medium">{p.title}</span>
                {p.difficulty && <DifficultyBadge difficulty={p.difficulty} />}
                <span className="ml-auto font-mono text-sm">
                  {p.my ? <span className={p.my.solved ? 'text-emerald-300' : 'text-amber-300'}>{p.my.solved ? '✓ ' : ''}{p.my.score}/{p.points}</span> : <span className="text-zinc-500">{p.points} pts</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {data.description && <div className="prose-problem card mt-6 text-sm" dangerouslySetInnerHTML={{ __html: miniMarkdown(data.description) }} />}
      </div>
    );
  }

  // not started
  const go = async () => {
    setStarting(true);
    try {
      await start();
    } finally {
      setStarting(false);
    }
  };
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <div className="card">
        <p className="text-xs uppercase tracking-wide text-emerald-400">Coding assessment{data.recruiter ? ` · from ${data.recruiter}` : ''}</p>
        <h1 className="mt-1 text-2xl font-bold">{data.title}</h1>
        {data.description && <div className="prose-problem mt-3 text-sm text-zinc-300" dangerouslySetInnerHTML={{ __html: miniMarkdown(data.description) }} />}
        <div className="mt-5 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-zinc-800/60 py-3"><div className="text-xl font-bold">{data.problemCount}</div><div className="text-xs text-zinc-500">problems</div></div>
          <div className="rounded-lg bg-zinc-800/60 py-3"><div className="text-xl font-bold">{data.durationMinutes}</div><div className="text-xs text-zinc-500">minutes</div></div>
          <div className="rounded-lg bg-zinc-800/60 py-3"><div className="text-xl font-bold">{data.totalPoints}</div><div className="text-xs text-zinc-500">points</div></div>
        </div>
        <ul className="mt-5 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
          <li>Your <b>{data.durationMinutes}-minute timer</b> starts when you press Start and can't be paused.</li>
          <li>C++, Python, Java or JavaScript. Programs read stdin and print to stdout.</li>
          <li>You get partial credit for every test passed, and your best submission per problem counts.</li>
          {data.proctored && (
            <li>
              <b>Proctored:</b> the test runs in full screen. Leaving it, switching tabs or switching windows gives a warning, and after {data.maxWarnings} the test ends. Copy &amp; paste are disabled.
            </li>
          )}
          {data.closesAt && <li>The link closes {formatDateTime(data.closesAt)}.</li>}
        </ul>
        {!data.open ? (
          <p className="mt-6 rounded-lg bg-zinc-800 p-3 text-center text-sm text-zinc-300">This assessment is closed.</p>
        ) : (
          <>
            <label className="mt-6 flex items-start gap-3 text-sm text-zinc-300">
              <input type="checkbox" className="mt-0.5 h-4 w-4 accent-emerald-500" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>I understand that my username, email, code, timing{data.proctored ? ' and proctoring events' : ''} will be shared with the recruiter.</span>
            </label>
            <button className="btn-primary mt-4 w-full py-3 text-base" disabled={!agreed || starting} onClick={go}>
              {starting ? 'Starting…' : `Start the ${data.durationMinutes}-minute assessment`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
