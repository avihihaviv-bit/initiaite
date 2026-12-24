import { lazy, Suspense, Component, type ReactNode } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { Layout } from './components/Layout';
import { Spinner, Button } from './components/ui';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Analysis = lazy(() => import('./pages/Analysis'));
const Puzzles = lazy(() => import('./pages/Puzzles'));
const Play = lazy(() => import('./pages/Play'));
const Openings = lazy(() => import('./pages/Openings'));
const OpeningDetail = lazy(() => import('./pages/OpeningDetail'));
const Academy = lazy(() => import('./pages/Academy'));
const LessonPage = lazy(() => import('./pages/LessonPage'));
const Videos = lazy(() => import('./pages/Videos'));
const Coach = lazy(() => import('./pages/Coach'));
const ProgressPage = lazy(() => import('./pages/Progress'));
const LearningPath = lazy(() => import('./pages/LearningPath'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Tactics = lazy(() => import('./pages/Tactics'));
const Today = lazy(() => import('./pages/Today'));
const Concepts = lazy(() => import('./pages/Concepts'));
const Think = lazy(() => import('./pages/Think'));
const Endgames = lazy(() => import('./pages/Endgames'));
const Friends = lazy(() => import('./pages/Friends'));
const Games = lazy(() => import('./pages/Games'));
const Trainers = lazy(() => import('./pages/Trainers'));

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) return (
      <div className="card card-pad mx-auto max-w-lg text-center">
        <div className="h-display text-xl text-white">Something went wrong</div>
        <p className="mt-2 text-sm text-ink-300">{this.state.error.message}</p>
        <Button className="mt-4" onClick={() => { this.setState({ error: null }); window.location.hash = '/'; }}>Back to dashboard</Button>
      </div>
    );
    return this.props.children;
  }
}

function NotFound() {
  return <div className="card card-pad text-center"><div className="h-display text-xl text-white">Page not found</div><Link className="mt-3 inline-block text-jade-300 hover:underline" to="/">Go to dashboard</Link></div>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {[
          ['/', <Dashboard />], ['/analysis', <Analysis />], ['/puzzles', <Puzzles />], ['/play', <Play />],
          ['/openings', <Openings />], ['/openings/:id', <OpeningDetail />], ['/academy', <Academy />], ['/academy/:id', <LessonPage />],
          ['/videos', <Videos />], ['/coach', <Coach />], ['/progress', <ProgressPage />], ['/path', <LearningPath />], ['/settings', <SettingsPage />], ['/tactics', <Tactics />], ['/today', <Today />], ['/concepts', <Concepts />], ['/concepts/:id', <Concepts />], ['/think', <Think />], ['/endgames', <Endgames />], ['/friends', <Friends />], ['/games', <Games />], ['/trainers', <Trainers />],
        ].map(([path, el]) => (
          <Route key={path as string} path={path as string} element={<ErrorBoundary><Suspense fallback={<div className="py-20 grid place-items-center"><Spinner label="Loading…" /></div>}>{el}</Suspense></ErrorBoundary>} />
        ))}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
