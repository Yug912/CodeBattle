import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

// Empty/undefined in production builds → same origin (nginx proxies /socket.io to the realtime service)
const URL = import.meta.env.VITE_REALTIME_URL || window.location.origin;
const SocketContext = createContext(null);

/**
 * One socket per logged-in session.
 * status: 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'unauthorized'
 */
export function SocketProvider({ children }) {
  const { token, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [socket, setSocket] = useState(null);
  const [status, setStatus] = useState('idle');
  const [online, setOnline] = useState([]);
  const [currentRoomId, setCurrentRoomId] = useState(null);
  const [connectCount, setConnectCount] = useState(0); // bumps on every (re)connect so pages can resync
  const hasConnected = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus('idle');
      return;
    }
    const s = io(URL, {
      auth: { token },
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
    hasConnected.current = false;
    setSocket(s);
    setStatus('connecting');

    s.on('connect', () => {
      if (hasConnected.current) toast.success('Reconnected');
      hasConnected.current = true;
      setStatus('connected');
      setConnectCount((c) => c + 1);
      s.emit('lobby:join', (res) => {
        if (!res?.ok) return;
        setOnline(res.online);
        setCurrentRoomId(res.currentRoomId);
      });
    });
    s.on('disconnect', (reason) => {
      // "io server disconnect" means the server kicked us, so reconnect by hand
      if (reason === 'io server disconnect') s.connect();
      setStatus('reconnecting');
    });
    s.on('connect_error', (err) => {
      if (err.message === 'unauthorized') {
        setStatus('unauthorized');
        s.disconnect();
        toast.error('Session expired. Please log in again.');
        logout();
      } else {
        setStatus(hasConnected.current ? 'reconnecting' : 'connecting');
      }
    });
    s.on('lobby:online', ({ online }) => setOnline(online));
    s.on('match:found', ({ roomId }) => {
      toast.success('Opponent found!');
      setCurrentRoomId(roomId);
      navigate(`/room/${roomId}`);
    });
    s.on('room:error', ({ error }) => toast.error(error));

    return () => {
      s.removeAllListeners();
      s.disconnect();
      setSocket(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  /** Promise wrapper around emit + ack. Rejects with Error(message) on { ok:false } or timeout. */
  const emit = useCallback(
    (event, payload = {}) =>
      new Promise((resolve, reject) => {
        if (!socket) return reject(new Error('Not connected'));
        socket.timeout(6000).emit(event, payload, (err, res) => {
          if (err) return reject(new Error('Server did not respond. Check your connection.'));
          if (!res?.ok) return reject(new Error(res?.error ?? 'Request failed'));
          resolve(res);
        });
      }),
    [socket],
  );

  const value = useMemo(
    () => ({ socket, status, online, emit, currentRoomId, setCurrentRoomId, connectCount }),
    [socket, status, online, emit, currentRoomId, connectCount],
  );
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export const useSocket = () => useContext(SocketContext);

/** Subscribe to a socket event for as long as the component is mounted. */
export function useSocketEvent(event, handler) {
  const { socket } = useSocket();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!socket) return;
    const fn = (...args) => ref.current(...args);
    socket.on(event, fn);
    return () => socket.off(event, fn);
  }, [socket, event]);
}
