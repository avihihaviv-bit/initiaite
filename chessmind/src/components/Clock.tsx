import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';

export interface TimeControl { id: string; he: string; base: number; inc: number } // seconds
export const TIME_CONTROLS: TimeControl[] = [
  { id: 'none', he: 'ללא שעון', base: 0, inc: 0 },
  { id: '3+2', he: '3+2 בליץ', base: 180, inc: 2 },
  { id: '5+0', he: '5 דק׳', base: 300, inc: 0 },
  { id: '10+0', he: '10 דק׳', base: 600, inc: 0 },
  { id: '15+10', he: '15+10', base: 900, inc: 10 },
];

/**
 * A chess clock for two sides. `moved(side)` is called after `side` completes a move: their increment is
 * added and the other clock starts. Time only runs while the tab is visible would be unfair to the
 * opponent, so it runs on wall-clock time like a real clock. `onFlag(side)` fires once when a side runs out.
 */
export function useClock(onFlag: (side: 'w' | 'b') => void) {
  const [left, setLeft] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const [running, setRunning] = useState<'w' | 'b' | null>(null);
  const st = useRef({ left: { w: 0, b: 0 }, running: null as 'w' | 'b' | null, since: 0, inc: 0, enabled: false, flagged: false });
  const flagRef = useRef(onFlag); flagRef.current = onFlag;

  useEffect(() => {
    const t = setInterval(() => {
      const s = st.current;
      if (!s.enabled || !s.running || s.flagged) return;
      const now = Date.now();
      s.left[s.running] -= now - s.since; s.since = now;
      if (s.left[s.running] <= 0) { s.left[s.running] = 0; s.flagged = true; const side = s.running; s.running = null; setRunning(null); flagRef.current(side); }
      setLeft({ ...s.left });
    }, 100);
    return () => clearInterval(t);
  }, []);

  const api = useRef({
    reset(tc: TimeControl, toMove: 'w' | 'b') {
      const s = st.current;
      s.enabled = tc.base > 0; s.left = { w: tc.base * 1000, b: tc.base * 1000 }; s.inc = tc.inc * 1000; s.flagged = false;
      s.running = s.enabled ? toMove : null; s.since = Date.now();
      setLeft({ ...s.left }); setRunning(s.running);
    },
    moved(side: 'w' | 'b') {
      const s = st.current;
      if (!s.enabled || s.flagged) return;
      const now = Date.now();
      if (s.running === side) s.left[side] -= now - s.since;
      s.left[side] += s.inc;
      s.running = side === 'w' ? 'b' : 'w'; s.since = now;
      setLeft({ ...s.left }); setRunning(s.running);
    },
    /** Set both clocks from an external source (e.g. an online opponent's report). */
    sync(l: { w: number; b: number }, run: 'w' | 'b' | null) {
      const s = st.current; s.left = { ...l }; s.running = run; s.since = Date.now(); s.enabled = true; setLeft({ ...l }); setRunning(run);
    },
    stop() { st.current.running = null; setRunning(null); },
  }).current;
  return { left, running, ...api };
}

export const fmtClock = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  if (s < 20) return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s * 10) % 10)}`;
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

export function Clock({ ms, running }: { ms: number; running: boolean }) {
  const low = ms < 20_000;
  return (
    <div dir="ltr" className={clsx('shrink-0 rounded-lg px-2.5 py-1 font-mono text-base font-bold tabular-nums transition-colors',
      running ? (low ? 'bg-red-500 text-white keep-white' : 'bg-ink-100 text-ink-950 keep-white') : 'bg-ink-800 text-ink-300')}>
      {fmtClock(ms)}
    </div>
  );
}
