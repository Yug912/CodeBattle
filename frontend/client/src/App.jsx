import { Route, Routes, Link, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import CommandPalette from './components/CommandPalette';
import Landing from './pages/Landing';
import Navbar from './components/Navbar';
import ConnectionBanner from './components/ConnectionBanner';
import ProtectedRoute from './components/ProtectedRoute';
import AuthPage from './pages/AuthPage';
import ForgotPassword from './pages/ForgotPassword';
import Lobby from './pages/Lobby';
import Problems from './pages/Problems';
import Practice from './pages/Practice';
import Room from './pages/Room';
import Leaderboard from './pages/Leaderboard';
import Profile from './pages/Profile';
import Challenges from './pages/Challenges';
import ChallengeEditor from './pages/ChallengeEditor';
import Contests from './pages/contest/Contests';
import ContestEditor from './pages/contest/ContestEditor';
import Contest from './pages/contest/Contest';
import ContestProblem from './pages/contest/ContestProblem';
import ContestShell from './pages/contest/ContestShell';
import Hiring from './pages/hiring/Hiring';
import AssessmentEditor from './pages/hiring/AssessmentEditor';
import AssessmentResults from './pages/hiring/AssessmentResults';
import CandidateReport from './pages/hiring/CandidateReport';
import AssessmentShell from './pages/assess/AssessmentShell';
import AssessmentHome from './pages/assess/AssessmentHome';
import AssessmentProblem from './pages/assess/AssessmentProblem';

const Protected = (el) => <ProtectedRoute>{el}</ProtectedRoute>;

/** "/" is the landing page for visitors and the lobby for signed-in users */
function Home() {
  const { user, loading, token } = useAuth();
  if (!user && !loading && !token) return <Landing />;
  return <ProtectedRoute><Lobby /></ProtectedRoute>;
}

export default function App() {
  const { pathname } = useLocation();
  // Fade pages in on navigation. Keyed by the first two path segments, so moving inside a contest
  // (/contests/x → /contests/x/p/y) does NOT remount its layout (that would look like leaving a proctored contest).
  const pageKey = pathname.split('/').slice(0, 3).join('/');
  return (
    <div className="min-h-full">
      <Navbar />
      <ConnectionBanner />
      <CommandPalette />
      <div key={pageKey} className="page-enter">
      <Routes>
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/" element={<Home />} />
        <Route path="/problems" element={Protected(<Problems />)} />
        <Route path="/problems/:slug" element={Protected(<Practice />)} />
        <Route path="/room/:roomId" element={Protected(<Room />)} />
        <Route path="/leaderboard" element={Protected(<Leaderboard />)} />
        {/* Recruiters */}
        <Route path="/hiring" element={Protected(<Hiring />)} />
        <Route path="/hiring/new" element={Protected(<AssessmentEditor />)} />
        <Route path="/hiring/:id" element={Protected(<AssessmentResults />)} />
        <Route path="/hiring/:id/edit" element={Protected(<AssessmentEditor />)} />
        <Route path="/hiring/:id/c/:userId" element={Protected(<CandidateReport />)} />
        {/* Candidates (invite link). Logging in redirects back here. */}
        <Route path="/a/:token" element={Protected(<AssessmentShell />)}>
          <Route index element={<AssessmentHome />} />
          <Route path="p/:slug" element={<AssessmentProblem />} />
        </Route>
        <Route path="/u/:username" element={Protected(<Profile />)} />
        <Route path="/challenges" element={Protected(<Challenges />)} />
        <Route path="/challenges/new" element={Protected(<ChallengeEditor />)} />
        <Route path="/challenges/:slug/edit" element={Protected(<ChallengeEditor />)} />
        <Route path="/contests" element={Protected(<Contests />)} />
        <Route path="/contests/new" element={Protected(<ContestEditor />)} />
        {/* One layout for the whole contest, so proctoring stays on while moving between its pages */}
        <Route path="/contests/:slug" element={Protected(<ContestShell />)}>
          <Route index element={<Contest />} />
          <Route path="edit" element={<ContestEditor />} />
          <Route path="p/:problemSlug" element={<ContestProblem />} />
        </Route>
        <Route
          path="*"
          element={
            <div className="p-10 text-center">
              <p className="text-zinc-400">Page not found.</p>
              <Link className="text-emerald-400" to="/">Go home</Link>
            </div>
          }
        />
      </Routes>
      </div>
    </div>
  );
}
