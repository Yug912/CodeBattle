import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { useNow } from '../../hooks/useNow';
import { useToast } from '../../context/ToastContext';
import { useFocusMode } from '../../context/FocusContext';
import { exitFullscreen, fullscreenSupported, useClipboardBlock, useProctor } from '../../hooks/useProctor';
import { liveStatus } from '../../components/ContestStatus';
import { Ban, LogOut, ShieldCheck, TriangleAlert } from 'lucide-react';
import IconBadge from '../../components/IconBadge';

const ShellContext = createContext({ contest: null, refresh: () => {}, proctor: { active: false } });
export const useContestShell = () => useContext(ShellContext);

const REASON = {
  fullscreen_exit: 'You left full screen',
  tab_hidden: 'You switched tabs',
  window_blur: 'You switched to another window',
  left_page: 'You left the contest',
  page_unload: 'You reloaded or closed the page',
};

/**
 * Layout for every /contests/:slug/* page (Day 6). It stays mounted while you move between the contest home
 * and its problems, so proctoring is continuous and leaving the contest is detectable.
 */
export default function ContestShell() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { setFocus } = useFocusMode();
  const [contest, setContest] = useState(null);
  const [kicked, setKicked] = useState(null); // null, or why: 'warnings' | 'away'
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const now = useNow(1000);

  const refresh = useCallback(
    () => api.contest(slug).then(({ contest: c }) => setContest(c)).catch(() => {}),
    [slug],
  );
  useEffect(() => {
    setContest(null);
    refresh();
  }, [refresh]);

  const status = contest ? liveStatus(contest, now) : null;
  const supported = fullscreenSupported();
  const mustProctor =
    !!contest?.proctored && status === 'running' && !!contest.me && !contest.me.disqualified && !contest.me.finishedAt && !contest.canManage;
  // a joined participant who is still competing can "Submit and leave"
  const canLeave = status === 'running' && !!contest?.me && !contest.me.disqualified && !contest.me.finishedAt && !contest.canManage;
  const awaySec = contest?.maxAwaySec ?? 0;

  const proctor = useProctor({
    slug,
    active: mustProctor && supported,
    initialWarnings: contest?.me?.warnings ?? 0,
    maxWarnings: contest?.maxWarnings ?? 3,
    trackAway: awaySec > 0,
    reinstatedAt: contest?.me?.reinstatedAt ?? null,
    onWarning: ({ type, warnings, maxWarnings }) =>
      toast.error(`Warning ${warnings}/${maxWarnings}: ${REASON[type] ?? type}. ${maxWarnings - warnings} more and you're removed.`),
    onBlocked: () => toast.warning('Copy, paste, right-click and drag-and-drop are disabled in this contest'),
    onDisqualified: (r) => {
      setKicked(r?.removedFor === 'away' ? 'away' : 'warnings');
      refresh();
    },
  });
  const active = mustProctor && !proctor.disqualified;

  // refresh every 30 s; every 10 s while removed, so being let back in shows quickly
  const removedNow = proctor.disqualified || !!contest?.me?.disqualified;
  useEffect(() => {
    const id = setInterval(refresh, removedNow && status === 'running' ? 10_000 : 30_000);
    return () => clearInterval(id);
  }, [refresh, removedNow, status]);
  const lastReinstate = useRef(undefined);
  useEffect(() => {
    const at = contest?.me?.reinstatedAt ?? null;
    if (lastReinstate.current !== undefined && at && at !== lastReinstate.current) {
      setKicked(null);
      toast.success(`The host let you back in with ${contest.me.warnings} warning${contest.me.warnings === 1 ? '' : 's'}. Return to full screen to continue.`);
    }
    if (contest) lastReinstate.current = at;
  }, [contest, toast]);

  // Every running contest blocks copy / paste for everyone but the host, proctored or not.
  // In a proctored contest useProctor already does this (and reports it), so only add it otherwise.
  const noClipboard = !!contest && status === 'running' && !contest.canManage && !contest.me?.finishedAt;
  useClipboardBlock(noClipboard && !active, () =>
    toast.warning('Copy, paste, right-click and drag-and-drop are disabled in this contest'),
  );

  // Hide the navbar while proctored (no easy way out of the contest)
  useEffect(() => {
    setFocus(active);
    return () => setFocus(false);
  }, [active, setFocus]);

  // Contest ended while in proctored mode: let them out of full screen
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !active && status === 'ended') {
      exitFullscreen();
      toast.info("Time's up! The contest has ended.");
    }
    wasActive.current = active;
  }, [active, status, toast]);

  // Leaving the contest (back button, typed URL…) while proctored counts as a warning
  const live = useRef({});
  live.current = { active, armed: proctor.armed, report: proctor.report };
  useEffect(
    () => () => {
      const { active: a, armed, report } = live.current;
      if (a && armed.current) report('left_page', { keepalive: true });
      exitFullscreen();
    },
    [],
  );

  const submitAndLeave = async () => {
    setLeaving(true);
    try {
      const r = await api.finishContest(slug);
      setConfirmLeave(false);
      exitFullscreen();
      toast.success(`You've left the contest. Your final score is ${r.score}.`);
      await refresh();
      navigate(`/contests/${slug}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setLeaving(false);
    }
  };

  const value = {
    contest,
    refresh,
    proctor: {
      active,
      noClipboard: noClipboard || active,
      warnings: proctor.warnings,
      maxWarnings: contest?.maxWarnings ?? 3,
      disqualified: proctor.disqualified || !!contest?.me?.disqualified,
      finished: !!contest?.me?.finishedAt,
    },
  };

  return (
    <ShellContext.Provider value={value}>
      {(active || canLeave) && (
        <div className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-4 py-1 text-xs ${active && proctor.warnings ? 'bg-rose-500/15 text-rose-200' : 'bg-zinc-800/80 text-zinc-300'}`}>
          {active && (
            <>
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} /> Proctored: stay in full screen · don't switch tabs or windows · copy & paste disabled
                {awaySec > 0 && ` · away more than ${awaySec}s removes you`}
              </span>
              <span className="font-mono font-semibold">
                Warnings {proctor.warnings}/{value.proctor.maxWarnings}
              </span>
            </>
          )}
          {canLeave && (
            <button type="button" className="inline-flex items-center gap-1 rounded bg-zinc-700 px-2 py-0.5 font-medium text-zinc-100 hover:bg-zinc-600" onClick={() => setConfirmLeave(true)}>
              <LogOut size={12} /> Submit and leave
            </button>
          )}
        </div>
      )}
      <Outlet />

      {mustProctor && !proctor.disqualified && (!supported || !proctor.full) && (
        <ProctorGate
          supported={supported}
          returning={proctor.armed.current || proctor.warnings > 0}
          warnings={proctor.warnings}
          maxWarnings={value.proctor.maxWarnings}
          title={contest.title}
          awaySec={awaySec}
          onStart={proctor.start}
          onLeave={() => navigate('/contests')}
          onSubmitAndLeave={canLeave ? () => setConfirmLeave(true) : undefined}
        />
      )}

      {confirmLeave && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4" role="alertdialog" aria-modal="true" aria-label="Submit and leave">
          <div className="card max-w-md">
            <h2 className="text-xl font-bold">Submit and leave the contest?</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
              <li>Your best score on each problem so far becomes <b>final</b>, and you stay on the leaderboard.</li>
              <li>You can't submit again in this contest. Code you haven't submitted doesn't count.</li>
              <li>An unfinished Dry Run ends now and keeps what you've earned.</li>
            </ul>
            <div className="mt-5 flex gap-2">
              <button className="btn-primary flex-1" onClick={submitAndLeave} disabled={leaving}>{leaving ? 'Leaving…' : 'Submit and leave'}</button>
              <button className="btn-secondary flex-1" onClick={() => setConfirmLeave(false)} disabled={leaving}>Keep going</button>
            </div>
          </div>
        </div>
      )}

      {kicked && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4" role="alertdialog" aria-modal="true">
          <div className="card max-w-md text-center">
            <IconBadge icon={Ban} tone="danger" />
            <h2 className="mt-3 text-2xl font-bold text-rose-400">You've been removed from the contest</h2>
            <p className="mt-2 text-sm text-zinc-400">
              {kicked === 'away'
                ? `You were away from the contest tab for more than ${awaySec} seconds.`
                : `You reached ${value.proctor.maxWarnings} proctoring warnings.`}{' '}
              Your submissions so far are kept, but you're no longer ranked and can't submit.
            </p>
            <p className="mt-2 text-sm text-zinc-300" data-testid="contact-host">
              Think this was a mistake? Contact the host, <b>{contest?.owner?.username ?? 'the organiser'}</b>. The host can let you back in, and this page updates by itself if they do.
            </p>
            <button className="btn-primary mt-5" onClick={() => { setKicked(null); navigate(`/contests/${slug}`); }}>
              OK
            </button>
          </div>
        </div>
      )}
    </ShellContext.Provider>
  );
}

function ProctorGate({ supported, returning, warnings, maxWarnings, title, awaySec, onStart, onLeave, onSubmitAndLeave }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/95 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-label="Proctored contest">
      <div className="card w-full max-w-lg">
        {!supported ? (
          <>
            <h2 className="text-xl font-bold">This contest needs full-screen mode</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Your browser can't go full screen (common on phones and iPads). Please join from a desktop browser such as Chrome, Edge or Firefox.
            </p>
            <button className="btn-secondary mt-5" onClick={onLeave}>Back to contests</button>
          </>
        ) : returning ? (
          <>
            <IconBadge icon={TriangleAlert} tone="danger" size="md" />
            <h2 className="mt-2 text-xl font-bold text-rose-300">
              Warning {warnings} of {maxWarnings}
            </h2>
            <p className="mt-2 text-sm text-zinc-300">
              You left full-screen mode. Return to full screen to keep going.{' '}
              <b>{Math.max(0, maxWarnings - warnings)}</b> more warning{maxWarnings - warnings === 1 ? '' : 's'} and you'll be removed from the contest.
            </p>
            <button className="btn-primary mt-5 w-full py-3 text-base" onClick={onStart}>Return to full screen</button>
            {onSubmitAndLeave && (
              <button className="btn mt-2 w-full text-zinc-400" onClick={onSubmitAndLeave}>Submit and leave instead</button>
            )}
          </>
        ) : (
          <>
            <IconBadge icon={ShieldCheck} tone="warning" size="md" />
            <h2 className="mt-2 text-xl font-bold">{title} is proctored</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-zinc-300">
              <li>The contest runs in <b>full screen</b>.</li>
              <li><b>Leaving full screen</b>, <b>switching tabs</b> or <b>switching to another window</b> gives you a warning.</li>
              <li>After <b>{maxWarnings} warnings</b> you're <b>removed</b> and can't submit any more.</li>
              {awaySec > 0 && <li>Being away from this tab for more than <b>{awaySec} seconds</b> at a time also <b>removes</b> you.</li>}
              <li><b>Copy, paste</b>, right-click and drag-and-drop are disabled.</li>
            </ul>
            {warnings > 0 && <p className="mt-3 text-sm text-rose-300">You already have {warnings} warning{warnings === 1 ? '' : 's'}.</p>}
            <button className="btn-primary mt-5 w-full py-3 text-base" onClick={onStart}>Enter full screen & start</button>
            <button className="btn mt-2 w-full text-zinc-400" onClick={onLeave}>Not now</button>
          </>
        )}
      </div>
    </div>
  );
}
