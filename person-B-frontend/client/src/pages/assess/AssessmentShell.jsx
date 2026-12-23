import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../lib/api';
import { formatDuration } from '../../lib/format';
import { useNow } from '../../hooks/useNow';
import { useToast } from '../../context/ToastContext';
import { useFocusMode } from '../../context/FocusContext';
import { exitFullscreen, fullscreenSupported, useProctor } from '../../hooks/useProctor';
import { Link2Off, ShieldCheck, TriangleAlert } from 'lucide-react';
import IconBadge from '../../components/IconBadge';

const Ctx = createContext(null);
export const useAssessment = () => useContext(Ctx);

const REASON = {
  fullscreen_exit: 'You left full screen',
  tab_hidden: 'You switched tabs',
  window_blur: 'You switched to another window',
  left_page: 'You left the test',
  page_unload: 'You reloaded or closed the page',
};

/**
 * Layout for /a/:token/* (the candidate side of a recruiter assessment).
 * Holds the invite state, the personal countdown, and proctoring, which stays on across the test's pages.
 */
export default function AssessmentShell() {
  const { token } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { setFocus } = useFocusMode();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [skew, setSkew] = useState(0);
  const now = useNow(1000) + skew;

  const apply = useCallback((a) => {
    setSkew(a.serverNow - Date.now());
    setData(a);
  }, []);
  const refresh = useCallback(
    () => api.invite(token).then(({ assessment }) => apply(assessment)).catch((e) => setError(e.message)),
    [token, apply],
  );
  useEffect(() => {
    refresh();
  }, [refresh]);

  const me = data?.me ?? { status: 'not_started' };
  const timeLeft = me.endsAt ? new Date(me.endsAt).getTime() - now : null;
  const running = me.status === 'in_progress' && timeLeft > 0;

  // Time's up → submit automatically
  const autoFinished = useRef(false);
  useEffect(() => {
    if (me.status === 'in_progress' && timeLeft !== null && timeLeft <= 0 && !autoFinished.current) {
      autoFinished.current = true;
      api.finishAssessment(token).then(({ assessment }) => apply(assessment)).catch(() => refresh());
      exitFullscreen();
      toast.info("Time's up! Your answers were submitted.");
      navigate(`/a/${token}`);
    }
  }, [me.status, timeLeft, token, apply, refresh, toast, navigate]);

  const mustProctor = !!data?.proctored && running && !data.isOwner && !me.disqualified;
  const supported = fullscreenSupported();
  const proctor = useProctor({
    slug: token,
    active: mustProctor && supported,
    initialWarnings: me.warnings ?? 0,
    maxWarnings: data?.maxWarnings ?? 3,
    reporter: (type, opts) => api.reportAssessmentViolation(token, type, opts),
    onWarning: ({ type, warnings, maxWarnings }) =>
      toast.error(`Warning ${warnings}/${maxWarnings}: ${REASON[type] ?? type}. ${maxWarnings - warnings} more and your test ends.`),
    onBlocked: () => toast.warning('Copy, paste and right-click are disabled during this assessment'),
    onDisqualified: () => {
      toast.error('Your assessment was ended after too many warnings.');
      refresh();
      navigate(`/a/${token}`);
    },
  });
  const active = mustProctor && !proctor.disqualified;

  useEffect(() => {
    setFocus(running); // no navbar while the clock is running (proctored or not)
    return () => setFocus(false);
  }, [running, setFocus]);

  // leaving the test pages while proctored counts as a warning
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

  const finish = async () => {
    if (!confirm('Submit your assessment now? You will not be able to change your answers.')) return;
    const { assessment } = await api.finishAssessment(token);
    apply(assessment);
    exitFullscreen();
    navigate(`/a/${token}`);
  };
  const start = async () => {
    const { assessment } = await api.startAssessment(token);
    apply(assessment);
    if (assessment.proctored && fullscreenSupported()) await proctor.start(); // the Start click is the user gesture
  };

  if (error) {
    return (
      <div className="mx-auto mt-20 max-w-md px-4 text-center">
        <IconBadge icon={Link2Off} tone="danger" />
        <p className="mt-3 text-lg text-rose-300">{error}</p>
        <p className="mt-1 text-sm text-zinc-500">Ask the recruiter for a new link.</p>
      </div>
    );
  }
  if (!data) return null;

  return (
    <Ctx.Provider value={{ data, token, me, running, timeLeft, start, finish, refresh, proctor: { active, warnings: proctor.warnings } }}>
      {running && (
        <div className={`sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-zinc-800 px-4 py-2 text-sm backdrop-blur ${timeLeft < 5 * 60_000 ? 'bg-rose-950/80' : 'bg-zinc-950/90'}`}>
          <span className="font-semibold">{data.title}</span>
          {active && <span className="flex items-center gap-1 text-xs text-zinc-400"><ShieldCheck size={13} /> Warnings {proctor.warnings}/{data.maxWarnings}</span>}
          <span className={`ml-auto font-mono text-lg font-bold ${timeLeft < 5 * 60_000 ? 'text-rose-300' : ''}`} aria-live="polite">
            {formatDuration(timeLeft)}
          </span>
          <button className="btn-secondary py-1.5" onClick={finish} title="End the assessment and send your answers">Finish test</button>
        </div>
      )}
      <Outlet />
      {mustProctor && !proctor.disqualified && (!supported || !proctor.full) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/95 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-label="Proctored assessment">
          <div className="card w-full max-w-lg text-center">
            {!supported ? (
              <>
                <h2 className="text-xl font-bold">Please use a desktop browser</h2>
                <p className="mt-2 text-sm text-zinc-400">This assessment requires full-screen mode, which your browser doesn't support.</p>
              </>
            ) : (
              <>
                <IconBadge icon={proctor.warnings ? TriangleAlert : ShieldCheck} tone={proctor.warnings ? 'danger' : 'warning'} size="md" />
                <h2 className={`mt-2 text-xl font-bold ${proctor.warnings ? 'text-rose-300' : ''}`}>
                  {proctor.warnings ? `Warning ${proctor.warnings} of ${data.maxWarnings}` : 'Full screen required'}
                </h2>
                <p className="mt-2 text-sm text-zinc-300">
                  {proctor.warnings
                    ? `You left full screen. ${Math.max(0, data.maxWarnings - proctor.warnings)} more warning(s) and your test ends automatically.`
                    : 'This assessment runs in full screen. Your timer is already running.'}
                </p>
                <button className="btn-primary mt-5 w-full py-3 text-base" onClick={proctor.start}>
                  {proctor.warnings ? 'Return to full screen' : 'Enter full screen'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
