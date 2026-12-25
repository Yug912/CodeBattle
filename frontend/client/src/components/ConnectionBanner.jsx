import { useSocket } from '../context/SocketContext';

/** Day 3: a visible banner while the realtime socket is reconnecting. */
export default function ConnectionBanner() {
  const { status } = useSocket();
  if (status !== 'reconnecting') return null;
  return (
    <div className="bg-amber-500/15 px-4 py-1.5 text-center text-sm text-amber-300">
      Connection lost. Reconnecting… Your code is saved locally.
    </div>
  );
}
