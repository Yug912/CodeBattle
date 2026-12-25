import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3, Briefcase, ChevronDown, Code2, LogOut, Menu, PenSquare, Search, Swords, Trophy, User, Volume2, VolumeX, X, DoorOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useFocusMode } from '../context/FocusContext';
import { sound } from '../lib/sound';
import Logo from './Logo';
import Avatar, { TierBadge } from './Avatar';

const DOT = {
  connected: 'bg-emerald-400',
  connecting: 'bg-amber-400 animate-pulse',
  reconnecting: 'bg-amber-400 animate-pulse',
  unauthorized: 'bg-rose-500',
  idle: 'bg-zinc-600',
};

const NAV = [
  ['/', 'Lobby', Swords, true],
  ['/problems', 'Practice', Code2],
  ['/contests', 'Contests', Trophy],
  ['/challenges', 'Create', PenSquare],
  ['/leaderboard', 'Leaderboard', BarChart3],
  ['/hiring', 'Hiring', Briefcase],
];

/** Avatar button → dropdown with profile, sound and log out */
function UserMenu({ user, muted, toggleMute, logout }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const item = 'focus-ring flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-zinc-300 hover:bg-white/5 hover:text-white';
  return (
    <div className="relative" ref={ref}>
      <button
        className="focus-ring flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2 hover:bg-white/5"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
      >
        <Avatar name={user.username} size="sm" />
        <span className="hidden text-left leading-tight sm:block">
          <span className="block text-sm font-medium text-zinc-100">{user.username}</span>
          <span className="block font-mono text-[11px] text-zinc-400 tabular">{user.rating}</span>
        </span>
        <ChevronDown size={14} className={`hidden text-zinc-500 transition sm:block ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="menu" className="toast-in absolute right-0 mt-2 w-60 rounded-xl border border-line bg-surface-2 p-1.5 shadow-2xl shadow-black/60">
          <div className="flex items-center gap-3 px-2.5 py-2.5">
            <Avatar name={user.username} size="md" />
            <div className="min-w-0">
              <div className="truncate font-medium">{user.username}</div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-xs text-zinc-400 tabular">
                {user.rating} <TierBadge rating={user.rating} />
              </div>
            </div>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link to={`/u/${user.username}`} className={item} role="menuitem"><User size={16} /> Profile</Link>
          <button className={item} onClick={toggleMute} role="menuitem">
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />} Sounds {muted ? 'off' : 'on'}
          </button>
          <div className="my-1 h-px bg-line" />
          <button className={`${item} hover:text-rose-300`} onClick={logout} role="menuitem"><LogOut size={16} /> Log out</button>
        </div>
      )}
    </div>
  );
}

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
    `focus-ring flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition ${isActive ? 'bg-white/[0.07] text-white' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-white'}`;

  const links = user && (
    <>
      {NAV.map(([to, label, Icon, end]) => (
        <NavLink key={to} to={to} end={end} className={link}>
          <Icon size={16} strokeWidth={1.9} /> {label}
        </NavLink>
      ))}
      {currentRoomId && (
        <NavLink to={`/room/${currentRoomId}`} className={link}>
          <DoorOpen size={16} strokeWidth={1.9} /> My room
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        </NavLink>
      )}
    </>
  );

  if (focus) return null; // proctored contest in progress: no way out through the nav

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface-0/75 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4">
        <Link to="/" className="focus-ring flex shrink-0 items-center rounded-md" aria-label="CodeBattle home">
          <Logo />
        </Link>
        {user && <nav className="hidden gap-0.5 lg:flex">{links}</nav>}

        <div className="ml-auto flex items-center gap-2 text-sm">
          {user ? (
            <>
              <button
                className="focus-ring hidden items-center gap-2 whitespace-nowrap rounded-lg border border-line bg-surface-1 px-2.5 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:text-zinc-200 xl:flex"
                onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }))}
                title="Quick search"
              >
                <Search size={14} /> Search <kbd className="kbd ml-3">⌘K</kbd>
              </button>
              <span className="hidden items-center gap-2 rounded-lg px-2 text-xs text-zinc-400 sm:flex" title={`Realtime: ${status}`}>
                <span className={`h-2 w-2 rounded-full ${DOT[status]}`} />
                <span className="tabular">{online.length}</span> online
              </span>
              <UserMenu user={user} muted={muted} toggleMute={toggleMute} logout={logout} />
              <button
                className="btn-ghost px-2 py-1.5 lg:hidden"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-label="Menu"
              >
                {menuOpen ? <X size={18} /> : <Menu size={18} />}
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost py-1.5">Log in</Link>
              <Link to="/register" className="btn-primary py-1.5">Sign up</Link>
            </>
          )}
        </div>
      </div>

      {user && menuOpen && (
        <nav className="space-y-1 border-t border-line px-4 py-3 lg:hidden">{links}</nav>
      )}
    </header>
  );
}
