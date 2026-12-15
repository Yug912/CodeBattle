import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useFocusMode } from '../context/FocusContext';
import { sound } from '../lib/sound';

const DOT = {
  connected: 'bg-emerald-400',
  connecting: 'bg-amber-400 animate-pulse',
  reconnecting: 'bg-amber-400 animate-pulse',
  unauthorized: 'bg-rose-500',
  idle: 'bg-zinc-600',
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const { status, online, currentRoomId } = useSocket();
  const [muted, setMuted] = useState(sound.muted);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const { focus } = useFocusMode();

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const toggleMute = () => {
    sound.muted = !muted;
    setMuted(!muted);
  };

  const link = ({ isActive }) =>
    `block rounded-md px-3 py-1.5 text-sm ${isActive ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`;

  const links = user && (
    <>
      <NavLink to="/" end className={link}>Lobby</NavLink>
      <NavLink to="/problems" className={link}>Practice</NavLink>
      <NavLink to="/contests" className={link}>Contests</NavLink>
      <NavLink to="/challenges" className={link}>Create</NavLink>
      <NavLink to="/leaderboard" className={link}>Leaderboard</NavLink>
      <NavLink to="/hiring" className={link}>Hiring</NavLink>
      {currentRoomId && <NavLink to={`/room/${currentRoomId}`} className={link}>My room</NavLink>}
    </>
  );

  if (focus) return null; // proctored contest in progress: no way out through the nav

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-4 px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2 font-bold tracking-tight">
          <span className="text-xl">⚔️</span> CodeBattle
        </Link>
        {user && <nav className="hidden gap-1 lg:flex">{links}</nav>}

        <div className="ml-auto flex items-center gap-3 text-sm">
          {user ? (
            <>
              <button
                className="hidden items-center gap-2 rounded-md border border-zinc-800 px-2 py-1 text-xs text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 xl:flex"
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
                title="Quick search"
              >
                ⌕ Search <kbd className="kbd">⌘K</kbd>
              </button>
              <span className="hidden items-center gap-2 text-zinc-400 sm:flex" title={`Realtime: ${status}`}>
                <span className={`h-2 w-2 rounded-full ${DOT[status]}`} />
                {online.length} online
              </span>
              <button
                onClick={toggleMute}
                className="rounded-md px-1.5 py-1 text-zinc-400 hover:text-white"
                title={muted ? 'Unmute sounds' : 'Mute sounds'}
                aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              >
                {muted ? '🔇' : '🔊'}
              </button>
              <Link to={`/u/${user.username}`} className="hidden text-zinc-300 hover:text-white sm:inline">
                {user.username} <span className="text-zinc-500">· {user.rating}</span>
              </Link>
              <button onClick={logout} className="hidden text-zinc-400 hover:text-white lg:inline">Log out</button>
              <button
                className="rounded-md px-2 py-1 text-zinc-300 hover:bg-zinc-800 lg:hidden"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Menu"
              >
                ☰
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-zinc-300 hover:text-white">Log in</Link>
              <Link to="/register" className="btn-primary py-1.5">Sign up</Link>
            </>
          )}
        </div>
      </div>

      {user && menuOpen && (
        <nav className="space-y-1 border-t border-zinc-800 px-4 py-3 lg:hidden">
          {links}
          <Link to={`/u/${user.username}`} className="block rounded-md px-3 py-1.5 text-sm text-zinc-400 hover:text-white">
            Profile · {user.rating}
          </Link>
          <button onClick={logout} className="block w-full rounded-md px-3 py-1.5 text-left text-sm text-zinc-400 hover:text-white">
            Log out
          </button>
        </nav>
      )}
    </header>
  );
}
