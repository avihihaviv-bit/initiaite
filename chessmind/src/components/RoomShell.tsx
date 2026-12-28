// The full-screen game screen shared by bot games and friend games. The board takes the whole height
// (landscape) or width (portrait); everything else lives in one panel. Layout is in index.css (.game-room).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Chess } from 'chess.js';
import clsx from 'clsx';
import { ArrowRight, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, FlipVertical2, LineChart, Settings2, Volume2, VolumeX, X } from 'lucide-react';
import { Board } from './Board';
import { Captured, PieceImg } from './PieceImg';
import { Button } from './ui';
import { useProgress, type GameRecord } from '../store/progress';

export const iconBtn = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-200 transition hover:bg-ink-700 hover:text-white active:scale-95 disabled:pointer-events-none disabled:opacity-30';

export interface ShellProps {
  label: string; boardId: string; game: Chess;
  bottom: 'w' | 'b'; // the colour shown at the bottom
  opp: SeatInfo; me: SeatInfo;
  canMove: boolean; onMove: (from: string, to: string, promotion?: string) => boolean;
  /** Drawn only on the live position, not while browsing earlier moves. */
  arrows?: [string, string, string?][]; highlights?: Record<string, string>;
  exitTitle?: string; onExit: () => void;
  menu?: ReactNode; notes?: ReactNode; liveNote?: ReactNode;
  boardCard?: ReactNode; onEscape?: () => void; // a card at the bottom of the board that needs an answer
  sheet?: { title: string; body: ReactNode; onClose: () => void } | null;
  result?: { title: string; note: string; tone: GameRecord['outcome']; piece: string; canReview: boolean; onReview: () => void; buttons: ReactNode } | null;
  actions: (live: boolean) => ReactNode;
}

export function RoomShell(p: ShellProps) {
  const { game, bottom } = p;
  const top = bottom === 'w' ? 'b' : 'w';
  const [flip, setFlip] = useState(false);
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<number | null>(null); // number of plies shown, null = live
  const [showResult, setShowResult] = useState(true);
  const soundOn = useProgress((s) => s.profile.sound !== false);
  const plies = game.history({ verbose: true });
  const at = Math.min(view ?? plies.length, plies.length);
  const live = at === plies.length;
  const shown = at === 0 ? plies[0]?.before ?? game.fen() : plies[at - 1].after;
  const base = plies[0]?.before ?? game.fen();
  const last = at > 0 ? plies[at - 1] : null;
  const go = (n: number) => setView(n >= plies.length ? null : Math.max(0, n));
  const over = Boolean(p.result);

  useEffect(() => { setView(null); }, [plies.length]);
  useEffect(() => { if (over) setShowResult(true); }, [over]);
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    if (e.key === 'Escape') { if (p.sheet) p.sheet.onClose(); else if (menu) setMenu(false); else if (p.boardCard && p.onEscape) p.onEscape(); else return; e.preventDefault(); return; }
    const t = e.target as HTMLElement;
    if (p.sheet || t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === 'ArrowRight') go(at + 1);
    else if (e.key.toLowerCase() === 'f' || e.key === 'כ') setFlip((x) => !x); else return;
    e.preventDefault();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', k);
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = old; };
  }, []);

  return createPortal(
    <div dir="rtl" className="game-room bg-ink-950 text-ink-100" role="main" aria-label={p.label}>
      <div className="gr-top flex items-center gap-1">
        <button type="button" className={clsx(iconBtn, 'w-auto gap-1.5 px-2.5 text-sm font-medium [grid-auto-flow:column]')} onClick={p.onExit} title={p.exitTitle}><ArrowRight className="h-5 w-5" />יציאה</button>
        <span className="flex-1" />
        <button type="button" className={iconBtn} onClick={() => setFlip((x) => !x)} aria-label="הפוך לוח" title="הפוך לוח (F)"><FlipVertical2 className="h-5 w-5" /></button>
        <button type="button" className={iconBtn} onClick={() => useProgress.getState().setProfile({ sound: !soundOn })} aria-label={soundOn ? 'השתק צלילים' : 'הפעל צלילים'} title={soundOn ? 'השתק צלילים' : 'הפעל צלילים'}>{soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
        {p.menu && <button type="button" className={clsx(iconBtn, menu && 'bg-ink-700 text-white')} onClick={() => setMenu((x) => !x)} aria-label="הגדרות משחק" aria-expanded={menu} title="הגדרות משחק"><Settings2 className="h-5 w-5" /></button>}
      </div>

      <Seat area="gr-opp" {...p.opp} fen={shown} base={base} side={top} />
      <div className="gr-board">
        <Board fen={shown} orientation={(bottom === 'w') !== flip ? 'white' : 'black'} onMove={p.onMove} allowMoves={p.canMove && live} lastMove={last ? [last.from, last.to] : null} id={p.boardId} fit={false} arrows={live ? p.arrows ?? [] : []} highlights={live ? p.highlights ?? {} : {}} />
        {p.boardCard && <div className="absolute inset-x-3 bottom-3 z-30 rounded-2xl bg-ink-900 p-4 shadow-2xl ring-1 ring-orange-400/50 pop-in" role="alertdialog">{p.boardCard}</div>}
        {p.result && showResult && (
          <div className="absolute inset-0 z-30 grid place-items-center rounded-md bg-black/55 p-4">
            <div className="pop-in relative w-full max-w-xs rounded-3xl bg-ink-900 p-5 text-center shadow-2xl" role="dialog" aria-label="תוצאת המשחק">
              <button type="button" className={clsx(iconBtn, 'absolute left-2 top-2')} onClick={() => setShowResult(false)} aria-label="סגור וראה את הלוח"><X className="h-5 w-5" /></button>
              <span className={clsx('mx-auto grid h-20 w-20 place-items-center rounded-2xl', p.result.tone === 'win' ? 'bg-[#81b64c]' : p.result.tone === 'loss' ? 'bg-[#b8473a]' : 'bg-ink-600')}><PieceImg code={p.result.piece} className="h-16 w-16" /></span>
              <div className="mt-3 font-display text-xl font-semibold text-white">{p.result.title}</div>
              <p className="mt-1 text-sm text-ink-300">{p.result.note}</p>
              <div className="mt-4 grid gap-2.5"><Button size="lg" icon={<LineChart className="h-4 w-4" />} disabled={!p.result.canReview} onClick={p.result.onReview}>ניתוח המשחק</Button>{p.result.buttons}</div>
            </div>
          </div>
        )}
      </div>
      <Seat area="gr-me" {...p.me} fen={shown} base={base} side={bottom} />

      <div className="gr-info">
        <Moves sans={plies.map((m) => m.san)} startsBlack={plies[0]?.color === 'b'} at={at} go={go} />
        {!live && <button type="button" onClick={() => setView(null)} className="m-2 mt-0 shrink-0 rounded-lg bg-jade-500/15 py-2 text-sm font-medium text-jade-200">אתם צופים במהלך קודם. חזרה למשחק</button>}
        {live && p.liveNote}{p.notes}
        {p.menu && menu && (
          <div className="gr-menu pop-in space-y-4 rounded-2xl bg-ink-800 p-4 shadow-2xl" role="dialog" aria-label="הגדרות משחק">
            <div className="flex items-center justify-between"><b className="text-white">הגדרות משחק</b><button type="button" className={iconBtn} onClick={() => setMenu(false)} aria-label="סגור"><X className="h-5 w-5" /></button></div>
            {p.menu}
          </div>
        )}
      </div>
      <div className="gr-act">{p.actions(live)}</div>

      {p.sheet && (
        <div className="absolute inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4" onClick={(e) => { if (e.target === e.currentTarget) p.sheet?.onClose(); }}>
          <div className="pop-in w-full max-w-md space-y-3 rounded-3xl bg-ink-900 p-5 shadow-2xl" role="dialog" aria-modal="true" aria-label={p.sheet.title}>
            <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold text-white">{p.sheet.title}</h2><button type="button" className={iconBtn} onClick={p.sheet.onClose} aria-label="סגור"><X className="h-5 w-5" /></button></div>
            {p.sheet.body}
          </div>
        </div>
      )}
    </div>, document.body);
}

export interface SeatInfo { name: string; face?: ReactNode; active: boolean; status?: string | null; clock?: ReactNode; action?: ReactNode; bar?: ReactNode }
function Seat({ area, active, face, name, fen, base, side, clock, status, action, bar }: SeatInfo & { area: string; fen: string; base: string; side: 'w' | 'b' }) {
  return (
    <div className={clsx(area, 'relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl p-2 transition-colors duration-200', active ? 'bg-ink-700' : 'bg-ink-850')}>
      {face ?? <span className={clsx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', side === 'w' ? 'bg-ink-600' : 'bg-ink-400')}><PieceImg code={side + 'K'} className="h-9 w-9" /></span>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-white">{name}</div>
        <div className="flex h-5 items-center gap-2">{status && <span className="shrink-0 text-xs font-medium text-jade-300" role="status">{status}</span>}<Captured fen={fen} base={base} side={side} /></div>
      </div>
      {action}{clock}{bar}
    </div>
  );
}

export function Act({ icon, label, ...rest }: { icon: ReactNode; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={clsx('flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink-800 px-1.5 text-[13px] font-medium text-ink-100 transition hover:bg-ink-700 active:scale-[.97] disabled:pointer-events-none disabled:opacity-40 [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:shrink-0', rest.className)}>{icon}<span className="truncate">{label}</span></button>;
}

/** An action that ends the game takes two taps, so a slip never loses one. */
export function ConfirmAct({ onConfirm, icon, label, title, disabled }: { disabled?: boolean; onConfirm: () => void; icon: ReactNode; label: string; title?: string }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]);
  return <Act icon={icon} label={sure ? 'בטוחים?' : label} title={title} disabled={disabled} className={sure ? '!bg-red-600 !text-white keep-white' : undefined} onClick={() => { if (sure) { setSure(false); onConfirm(); } else setSure(true); }} />;
}

function Moves({ sans, startsBlack, at, go }: { sans: string[]; startsBlack: boolean; at: number; go: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current; const el = b?.querySelector('[aria-current]') as HTMLElement | null;
    if (!b || !el) return;
    // Scroll only this list (never the page), in whichever direction the layout uses.
    const r = el.getBoundingClientRect(), q = b.getBoundingClientRect();
    b.scrollBy({ top: r.top - q.top - q.height / 2 + r.height / 2, left: r.left - q.left - q.width / 2 + r.width / 2 });
  }, [at, sans.length]);
  const cells: (number | null)[] = [...(startsBlack ? [null] : []), ...sans.map((_, i) => i)];
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, r) => [cells[2 * r], cells[2 * r + 1] ?? null]);
  const cell = (i: number | null, k: number) => i === null ? <span key={k} className="gr-san text-ink-400">{k === 0 ? '…' : ''}</span>
    : <button key={k} type="button" onClick={() => go(i + 1)} aria-current={at === i + 1 ? 'step' : undefined} className={clsx('gr-san rounded-md text-start font-semibold transition-colors', at === i + 1 ? 'bg-ink-600 text-white' : 'text-ink-100 hover:bg-ink-700')}>{sans[i]}</button>;
  return (
    <>
      <div ref={box} dir="ltr" className="gr-moves" aria-label="מהלכי המשחק">
        {rows.length ? rows.map((r, n) => <div key={n} className="gr-row"><span className="text-xs tabular-nums text-ink-400">{n + 1}.</span>{r.map(cell)}</div>)
          : <p dir="rtl" className="w-full p-3 text-center text-sm text-ink-300">המהלכים יופיעו כאן. לחיצה על מהלך מחזירה את הלוח לאותו רגע.</p>}
      </div>
      <div dir="ltr" className="gr-nav">
        <button type="button" className={iconBtn} disabled={at === 0} onClick={() => go(0)} aria-label="להתחלה"><ChevronFirst className="h-5 w-5" /></button>
        <button type="button" className={iconBtn} disabled={at === 0} onClick={() => go(at - 1)} aria-label="מהלך קודם"><ChevronLeft className="h-5 w-5" /></button>
        <button type="button" className={iconBtn} disabled={at === sans.length} onClick={() => go(at + 1)} aria-label="מהלך הבא"><ChevronRight className="h-5 w-5" /></button>
        <button type="button" className={iconBtn} disabled={at === sans.length} onClick={() => go(sans.length)} aria-label="למהלך האחרון"><ChevronLast className="h-5 w-5" /></button>
      </div>
    </>
  );
}
