import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { useSocket, useSocketEvent } from '../context/SocketContext';

/**
 * Day 6: contest detail + leaderboard that stay fresh.
 * - watches the contest's socket channel; realtime pushes contest:update after every judged submission
 * - polls every 30 s as a fallback (and to flip status at start/end)
 * - re-watches after reconnects
 */
export function useContestLive(slug) {
  const { emit, status, connectCount } = useSocket();
  const [contest, setContest] = useState(null);
  const [board, setBoard] = useState(null);
  const [error, setError] = useState(null);
  const [skewMs, setSkewMs] = useState(0);
  const timer = useRef();

  const refresh = useCallback(async () => {
    try {
      const t0 = Date.now();
      const [{ contest: c }, lb] = await Promise.all([api.contest(slug), api.contestLeaderboard(slug)]);
      setSkewMs(c.serverNow - Math.round((t0 + Date.now()) / 2));
      setContest(c);
      setBoard(lb);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [slug]);

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 30_000);
    return () => clearInterval(id);
  }, [refresh]);

  useEffect(() => {
    if (status !== 'connected') return;
    emit('contest:watch', { slug }).catch(() => {});
    return () => {
      emit('contest:unwatch', { slug }).catch(() => {});
    };
  }, [slug, status, connectCount, emit]);

  useSocketEvent('contest:update', (p) => {
    if (p.slug !== slug) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(refresh, 250);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  return { contest, board, error, refresh, skewMs };
}
