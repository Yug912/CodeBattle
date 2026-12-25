import { Link } from 'react-router-dom';
import Logo from './Logo';

export default function Footer() {
  return (
    <footer className="flex flex-col items-center justify-between gap-4 border-t border-line py-8 text-sm text-zinc-400 sm:flex-row">
      <div className="flex items-center gap-4">
        <Logo size={22} />
        <span className="text-zinc-500">© {new Date().getFullYear()} CodeBattle</span>
      </div>
      <nav className="flex gap-5">
        <Link to="/register" className="hover:text-white">Sign up</Link>
        <Link to="/login" className="hover:text-white">Log in</Link>
        <a href="https://github.com/Yug912/CodeBattle" target="_blank" rel="noreferrer" className="hover:text-white">GitHub</a>
      </nav>
    </footer>
  );
}
