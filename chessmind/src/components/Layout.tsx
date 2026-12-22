import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { LayoutDashboard, Route, ScanSearch, Puzzle, GraduationCap, BookOpen, Clapperboard, Swords, LineChart, Settings, Flame, Menu, X, Sparkles, Target } from 'lucide-react';
import { useProgress, streakDays, estimateElo } from '../store/progress';
import { Onboarding } from './Onboarding';
import { useAiStatus } from '../lib/api';

export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/path', label: 'Learning Path', icon: Route },
  { to: '/analysis', label: 'Game Analysis', icon: ScanSearch },
  { to: '/puzzles', label: 'Puzzles', icon: Puzzle },
  { to: '/tactics', label: 'Tactics Guide · טקטיקות', icon: Target },
  { to: '/academy', label: 'Academy', icon: GraduationCap },
  { to: '/openings', label: 'Openings', icon: BookOpen },
  { to: '/coach', label: 'AI Coach', icon: Sparkles },
  { to: '/videos', label: 'Video Library', icon: Clapperboard },
  { to: '/play', label: 'Play Bots', icon: Swords },
  { to: '/progress', label: 'Progress', icon: LineChart },
  { to: '/settings', label: 'Settings', icon: Settings },
];
const MOBILE = ['/', '/puzzles', '/play', '/openings'];
const SHORT: Record<string, string> = { '/': 'Home', '/puzzles': 'Puzzles', '/play': 'Play', '/openings': 'Openings' };

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-jade-400 to-jade-700 shadow-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-ink-950" fill="currentColor"><path d="M8 20h8l-.7-2.2C17 16.6 18 14.6 18 12.4c0-1.6-.8-2.9-1.7-3.7l.8-2.1h-1.6l-.8 1.2c-.5-.2-1.1-.3-1.7-.3-2.5 0-4.2 2-4.2 4.4 0 .8.4 1.2.8 1.2l2.1-1.2c-.4 1.7-1.6 3.4-3 4.6zM7 21h10v1.5H7z" /></svg>
      </div>
      <div className="leading-tight">
        <div className="font-display text-[15px] font-semibold text-white">ChessMind<span className="text-jade-400"> AI</span></div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-ink-400">Chess Academy</div>
      </div>
    </div>
  );
}

function useTrainingTimer() {
  const add = useProgress((s) => s.addTrainingSeconds);
  const last = useRef(Date.now());
  useEffect(() => {
    const bump = () => { last.current = Date.now(); };
    const evs = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      // Count time only while the tab is visible and the user interacted within the last 90s.
      if (document.visibilityState === 'visible' && Date.now() - last.current < 90_000) add(15);
    }, 15_000);
    return () => { clearInterval(t); evs.forEach((e) => window.removeEventListener(e, bump)); };
  }, [add]);
}

export function Layout() {
  const s = useProgress();
  const streak = streakDays(s.trainingSeconds, s.activity);
  const elo = estimateElo(s);
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const ai = useAiStatus();
  useTrainingTimer();
  useEffect(() => { setOpen(false); window.scrollTo({ top: 0 }); }, [loc.pathname]);

  const navList = (
    <nav className="space-y-0.5">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end}
          className={({ isActive }) => clsx('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
            isActive ? 'bg-jade-500/10 text-jade-300 ring-1 ring-jade-500/20' : 'text-ink-300 hover:bg-ink-800 hover:text-white')}>
          <Icon className="h-[18px] w-[18px] shrink-0" />{label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-ink-950 bg-grid">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-ink-800 bg-ink-950/90 px-4 py-5 backdrop-blur lg:flex">
        <div className="px-2"><Logo /></div>
        <div className="mt-8 flex-1 overflow-y-auto">{navList}</div>
        <div className="mt-4 space-y-3 rounded-2xl border border-ink-700 bg-ink-900 p-4">
          <div className="flex items-center justify-between text-xs"><span className="text-ink-300">Estimated Elo</span><span className="font-semibold tabular-nums text-white">{elo}</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-ink-300">Daily streak</span><span className="flex items-center gap-1 font-semibold text-orange-300"><Flame className="h-3.5 w-3.5" />{streak}</span></div>
          <div className="flex items-center justify-between text-xs"><span className="text-ink-300">AI features</span>
            <span className={clsx('font-medium', ai.status === 'ready' ? 'text-jade-300' : 'text-yellow-300')}>{ai.status === 'ready' ? 'Connected' : ai.status === 'loading' ? '…' : 'Needs setup'}</span></div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-800 bg-ink-950/90 px-4 py-3 backdrop-blur lg:hidden">
        <Logo />
        <div className="flex items-center gap-3 text-xs">
          <span className="flex items-center gap-1 font-semibold text-orange-300"><Flame className="h-4 w-4" />{streak}</span>
          <span className="rounded-lg bg-ink-800 px-2 py-1 font-semibold tabular-nums">{elo}</span>
        </div>
      </header>

      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-2.5 pb-28 pt-4 sm:px-6 sm:pt-6 lg:px-10 lg:pb-12 lg:pt-10"><Outlet /></div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink-800 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.filter((n) => MOBILE.includes(n.to)).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx('flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium', isActive ? 'text-jade-300' : 'text-ink-400')}>
            <Icon className="h-5 w-5" />{SHORT[to] ?? label.split(' ')[0]}
          </NavLink>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium text-ink-400" aria-label="More navigation">
          <Menu className="h-5 w-5" />More
        </button>
      </nav>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80vh] overflow-y-auto rounded-t-3xl border-t border-ink-700 bg-ink-900 p-5 animate-fade-up">
            <div className="mb-4 flex items-center justify-between"><Logo /><button onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-ink-800" aria-label="Close"><X className="h-5 w-5" /></button></div>
            {navList}
          </div>
        </div>
      )}
      {!s.profile.onboarded && <Onboarding />}
    </div>
  );
}
