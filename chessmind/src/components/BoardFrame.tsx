// Board size, focus mode and flip — shared by every board in the app.
// Size: 0 = automatic (fits the screen), otherwise the user's chosen width in px (drag the corner grip or use −/+).
import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import clsx from 'clsx';
import { FlipVertical2, Minus, Plus, Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { useProgress } from '../store/progress';

const SIZE_KEY = 'cm-board-size';
const MIN = 260, MAX = 1400, STEP = 64;
let size = Number(localStorage.getItem(SIZE_KEY) ?? 0) || 0;
let focus = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

function apply() {
  const root = document.documentElement;
  if (size) root.style.setProperty('--board-user', `${size}px`); else root.style.removeProperty('--board-user');
  root.classList.toggle('focus-board', focus);
}
apply();

export const boardPrefs = {
  get: () => ({ size, focus }),
  setSize(px: number, persist = true) {
    size = px ? Math.round(Math.min(MAX, Math.max(MIN, px))) : 0;
    if (persist) { if (size) localStorage.setItem(SIZE_KEY, String(size)); else localStorage.removeItem(SIZE_KEY); }
    apply(); emit();
  },
  setFocus(on: boolean) { focus = on; apply(); emit(); window.dispatchEvent(new Event('resize')); },
};
let snap = boardPrefs.get();
const subscribe = (f: () => void) => { subs.add(f); return () => subs.delete(f); };
const getSnap = () => { const n = boardPrefs.get(); if (n.size !== snap.size || n.focus !== snap.focus) snap = n; return snap; };
export const useBoardPrefs = () => useSyncExternalStore(subscribe, getSnap);

/** Lets a page's toolbar flip the board that sits inside the same BoardArea. */
export const BoardFlipContext = createContext<{ flipped: boolean; toggle: () => void } | null>(null);

/** Start a corner-grip drag: the board grows as you pull down/right (centered boards grow on both sides). */
export function startResize(e: React.PointerEvent, el: HTMLElement | null) {
  if (!el) return;
  e.preventDefault(); e.stopPropagation();
  const start = el.getBoundingClientRect().width;
  const x0 = e.clientX, y0 = e.clientY;
  const move = (ev: PointerEvent) => boardPrefs.setSize(start + Math.max(2 * (ev.clientX - x0), ev.clientY - y0), false);
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); boardPrefs.setSize(boardPrefs.get().size || start); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}

/** Small row of board controls: flip, smaller, bigger, focus mode. */
export function BoardTools({ onFlip, className }: { onFlip?: () => void; className?: string }) {
  const { focus: on, size: px } = useBoardPrefs();
  const soundOn = useProgress((s) => s.profile.sound !== false);
  const cur = () => (document.querySelector('.board-fit') as HTMLElement | null)?.getBoundingClientRect().width ?? 480;
  const btn = 'grid h-8 w-8 place-items-center rounded-lg text-ink-300 transition hover:bg-ink-800 hover:text-white active:scale-95';
  return (
    <div dir="ltr" className={clsx('flex items-center justify-center gap-0.5', className)}>
      {onFlip && <button type="button" className={btn} onClick={onFlip} title="הפוך לוח (F)" aria-label="הפוך לוח"><FlipVertical2 className="h-4 w-4" /></button>}
      <button type="button" className={btn} onClick={() => boardPrefs.setSize(cur() - STEP)} title="הקטן לוח" aria-label="הקטן לוח"><Minus className="h-4 w-4" /></button>
      <button type="button" className={clsx(btn, 'w-auto px-2 text-[11px] font-semibold')} onClick={() => boardPrefs.setSize(0)} title="גודל אוטומטי — מתאים למסך" aria-label="גודל אוטומטי">{px ? 'אוטו' : 'גודל'}</button>
      <button type="button" className={btn} onClick={() => boardPrefs.setSize(cur() + STEP)} title="הגדל לוח" aria-label="הגדל לוח"><Plus className="h-4 w-4" /></button>
      <button type="button" className={btn} onClick={() => useProgress.getState().setProfile({ sound: !soundOn })} title={soundOn ? 'השתק צלילים' : 'הפעל צלילים'} aria-label={soundOn ? 'השתק צלילים' : 'הפעל צלילים'}>{soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</button>
      <button type="button" className={clsx(btn, on && 'bg-jade-500/20 text-jade-200')} onClick={() => boardPrefs.setFocus(!on)} title={on ? 'יציאה ממצב מיקוד (Esc)' : 'מצב מיקוד — לוח ענק בלי הסחות'} aria-label="מצב מיקוד">
        {on ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
    </div>
  );
}

/**
 * Wrapper for a game board with player bars: sizes it to the screen (or the user's size), bleeds to the
 * screen edges on phones, and offers the board tools + F to flip.
 */
export function BoardArea({ children, className, tools = true }: { children: ReactNode; className?: string; tools?: boolean }) {
  const [flipped, setFlipped] = useState(false);
  const toggle = () => setFlipped((f) => !f);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'f' || e.key === 'F' || e.key === 'כ') setFlipped((f) => !f);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <BoardFlipContext.Provider value={{ flipped, toggle }}>
      <div className={clsx('board-area board-fit board-bleed mx-auto w-full', className)}>
        {children}
        {tools && <BoardTools onFlip={toggle} className="mt-1" />}
      </div>
    </BoardFlipContext.Provider>
  );
}

export const useBoardFlip = () => useContext(BoardFlipContext);

/** Global keys + the floating exit button while focus mode is on. */
export function FocusModeLayer() {
  const { focus: on } = useBoardPrefs();
  useEffect(() => {
    if (!on) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') boardPrefs.setFocus(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [on]);
  if (!on) return null;
  return (
    <button type="button" onClick={() => boardPrefs.setFocus(false)} className="fixed left-3 top-3 z-50 flex items-center gap-1.5 rounded-xl border border-ink-700 bg-ink-900/90 px-3 py-2 text-xs font-medium text-ink-100 shadow-xl backdrop-blur hover:border-ink-500">
      <Minimize2 className="h-3.5 w-3.5" />יציאה ממצב מיקוד
    </button>
  );
}
