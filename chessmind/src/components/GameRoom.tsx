// Full-screen game against a bot. The board takes the whole height (landscape) or width (portrait);
// everything else lives in one panel. Layout is in index.css (.game-room).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Chess } from 'chess.js';
import clsx from 'clsx';
import { ArrowRight, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, FastForward, Flag, FlipVertical2, Lightbulb, LineChart, Settings2, ShieldAlert, Undo2, Volume2, VolumeX, X, RotateCcw } from 'lucide-react';
import { Board } from './Board';
import { BotFace, Captured, PieceImg } from './PieceImg';
import { Clock } from './Clock';
import { Button } from './ui';
import { PacePicker, TrainingAids, type Aids } from './BotLobby';
import { BOT_LEVELS, type BotLevel } from '../lib/engine';
import { hangingSquares } from '../lib/scan';
import type { BotSeconds } from '../lib/activegame';
import { useProgress } from '../store/progress';

export interface RoomProps {
  game: Chess; level: BotLevel; userColor: 'w' | 'b'; playing: boolean;
  think: { ms: number; id: number } | null; onSkip: () => void;
  onMove: (from: string, to: string, promotion?: string) => boolean;
  pending: { msg: string } | null; onPendingBack: () => void; onPendingPlay: () => void;
  hint: { uci: string; san: string } | null; hints: number; hintBusy: boolean; onHint: () => void;
  onUndo: () => void; onResign: () => void; onExit: () => void; onReview: () => void; onRematch: () => void;
  result: { text: string; outcome: string } | null; error: string | null; onRetry: () => void;
  clock: { left: { w: number; b: number }; running: 'w' | 'b' | null } | null;
  pace: BotSeconds; setPace: (s: BotSeconds) => void; aids: Aids;
}

const iconBtn = 'grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-200 transition hover:bg-ink-700 hover:text-white active:scale-95 disabled:pointer-events-none disabled:opacity-30';

export function GameRoom(p: RoomProps) {
  const { game, userColor, playing, think } = p;
  const bot = userColor === 'w' ? 'b' : 'w';
  const [flip, setFlip] = useState(false);
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<number | null>(null); // number of plies shown, null = live
  const [showResult, setShowResult] = useState(true);
  const profile = useProgress((s) => s.profile);
  const soundOn = profile.sound !== false;
  const plies = game.history({ verbose: true });
  const at = view ?? plies.length;
  const live = at === plies.length;
  const shown = at === 0 ? plies[0]?.before ?? game.fen() : plies[at - 1].after;
  const base = plies[0]?.before ?? game.fen();
  const last = at > 0 ? plies[at - 1] : null;
  const myTurn = playing && game.turn() === userColor && !think;
  const go = (n: number) => setView(n >= plies.length ? null : Math.max(0, n));

  useEffect(() => { setView(null); }, [plies.length]);
  useEffect(() => { if (p.result) setShowResult(true); }, [p.result]);
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (t?.tagName === 'INPUT' || t?.tagName === 'TEXTAREA' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') go(at - 1); else if (e.key === 'ArrowRight') go(at + 1);
    else if (e.key.toLowerCase() === 'f' || e.key === 'כ') setFlip((x) => !x);
    else if (e.key === 'Escape') { if (menu) setMenu(false); else if (p.pending) p.onPendingBack(); else return; } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', k);
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = old; };
  }, []);

  const status = !playing ? null : think ? null : myTurn ? (game.inCheck() ? 'שח! תורכם' : 'תורכם') : null;
  const clockOf = (c: 'w' | 'b') => p.clock && <Clock ms={p.clock.left[c]} running={playing && p.clock.running === c} />;

  return createPortal(
    <div dir="rtl" className="game-room bg-ink-950 text-ink-100" role="main" aria-label="משחק נגד בוט">
      <div className="gr-top flex items-center gap-1">
        <button type="button" className={clsx(iconBtn, 'w-auto gap-1.5 px-2.5 text-sm font-medium [grid-auto-flow:column]')} onClick={p.onExit} title={playing && plies.length ? 'המשחק נשמר ותוכלו להמשיך אותו' : undefined}><ArrowRight className="h-5 w-5" />יציאה</button>
        <span className="flex-1" />
        <button type="button" className={iconBtn} onClick={() => setFlip((x) => !x)} aria-label="הפוך לוח" title="הפוך לוח (F)"><FlipVertical2 className="h-5 w-5" /></button>
        <button type="button" className={iconBtn} onClick={() => useProgress.getState().setProfile({ sound: !soundOn })} aria-label={soundOn ? 'השתק צלילים' : 'הפעל צלילים'} title={soundOn ? 'השתק צלילים' : 'הפעל צלילים'}>{soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}</button>
        <button type="button" className={clsx(iconBtn, menu && 'bg-ink-700 text-white')} onClick={() => setMenu((x) => !x)} aria-label="הגדרות משחק" aria-expanded={menu} title="הגדרות משחק"><Settings2 className="h-5 w-5" /></button>
      </div>

      <Seat area="gr-opp" active={Boolean(think)} face={<BotFace level={p.level} className="h-11 w-11" />} name={`בוט ${BOT_LEVELS[p.level].approxElo}`} fen={shown} base={base} side={bot} clock={clockOf(bot)} status={think ? 'חושב…' : null}
        action={think ? <button type="button" onClick={p.onSkip} title="הבוט ישחק מיד" className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-ink-700 px-2.5 text-xs font-semibold text-ink-100 transition hover:bg-ink-600 active:scale-95"><FastForward className="h-3.5 w-3.5 rotate-180" />שחק עכשיו</button> : null}
        bar={think ? <span key={think.id} className="gr-think" style={{ animationDuration: `${think.ms}ms` }} /> : null} />

      <div className="gr-board">
        <Board fen={shown} orientation={(userColor === 'w') !== flip ? 'white' : 'black'} onMove={p.onMove} allowMoves={myTurn && live && !p.pending} lastMove={last ? [last.from, last.to] : null} id="play-board" fit={false}
          arrows={live && p.hint ? [[p.hint.uci.slice(0, 2), p.hint.uci.slice(2, 4), 'rgba(74,222,128,0.85)']] : []}
          highlights={live && p.aids.danger && myTurn ? Object.fromEntries(hangingSquares(game.fen(), userColor).map((sq) => [sq, 'rgba(239,68,68,0.45)'])) : {}} />
        {p.pending && (
          <div className="absolute inset-x-3 bottom-3 z-30 rounded-2xl bg-ink-900 p-4 shadow-2xl ring-1 ring-orange-400/50 pop-in" role="alertdialog" aria-label="אזהרה לפני מהלך">
            <div className="flex items-start gap-2 text-sm leading-6 text-orange-100"><ShieldAlert className="h-5 w-5 shrink-0 text-orange-300" /><div><b>רגע, שווה לבדוק.</b> {p.pending.msg}</div></div>
            <div className="mt-3 flex flex-wrap gap-2"><Button onClick={p.onPendingBack}>אחשוב שוב</Button><Button variant="ghost" onClick={p.onPendingPlay}>לשחק בכל זאת</Button></div>
          </div>
        )}
        {!playing && p.result && showResult && (
          <div className="absolute inset-0 z-30 grid place-items-center rounded-md bg-black/55 p-4">
            <div className="pop-in relative w-full max-w-xs rounded-3xl bg-ink-900 p-5 text-center shadow-2xl" role="dialog" aria-label="תוצאת המשחק">
              <button type="button" className={clsx(iconBtn, 'absolute left-2 top-2')} onClick={() => setShowResult(false)} aria-label="סגור וראה את הלוח"><X className="h-5 w-5" /></button>
              <span className={clsx('mx-auto grid h-20 w-20 place-items-center rounded-2xl', p.result.outcome === 'win' ? 'bg-[#81b64c]' : p.result.outcome === 'loss' ? 'bg-[#b8473a]' : 'bg-ink-600')}><PieceImg code={(p.result.outcome === 'loss' ? bot : userColor) + 'K'} className="h-16 w-16" /></span>
              <div className="mt-3 font-display text-xl font-semibold text-white">{p.result.text}</div>
              <p className="mt-1 text-sm text-ink-300">{plies.length >= 2 ? 'המשחק נשמר. בניתוח תראו את 3 הטעויות הגדולות.' : 'המשחק קצר מדי לניתוח.'}</p>
              <div className="mt-4 grid gap-2.5"><Button size="lg" icon={<LineChart className="h-4 w-4" />} disabled={plies.length < 2} onClick={p.onReview}>ניתוח המשחק</Button><Button variant="secondary" onClick={p.onRematch}>משחק חוזר</Button><Button variant="ghost" onClick={p.onExit}>החלפת יריב</Button></div>
            </div>
          </div>
        )}
      </div>

      <Seat area="gr-me" active={myTurn} face={<span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-ink-600"><PieceImg code={userColor + 'K'} className="h-9 w-9" /></span>} name={profile.name || 'אתם'} fen={shown} base={base} side={userColor} clock={clockOf(userColor)} status={status} />

      <div className="gr-info">
        <Moves sans={plies.map((m) => m.san)} startsBlack={plies[0]?.color === 'b'} at={at} go={go} />
        {!live && <button type="button" onClick={() => setView(null)} className="m-2 mt-0 shrink-0 rounded-lg bg-jade-500/15 py-2 text-sm font-medium text-jade-200">אתם צופים במהלך קודם. חזרה למשחק</button>}
        {live && p.hint && <p className="mx-3 mb-2 shrink-0 text-sm text-jade-200">רמז מ־Stockfish: <b dir="ltr">{p.hint.san}</b></p>}
        {p.error && <p className="mx-3 mb-2 shrink-0 text-sm text-red-300">שגיאת מנוע: {p.error} <button type="button" className="underline" onClick={p.onRetry}>נסו שוב</button></p>}
        {menu && (
          <div className="gr-menu pop-in space-y-4 rounded-2xl bg-ink-800 p-4 shadow-2xl" role="dialog" aria-label="הגדרות משחק">
            <div className="flex items-center justify-between"><b className="text-white">הגדרות משחק</b><button type="button" className={iconBtn} onClick={() => setMenu(false)} aria-label="סגור"><X className="h-5 w-5" /></button></div>
            <div><div className="mb-1.5 text-sm text-ink-200">כמה זמן הבוט חושב</div><PacePicker pace={p.pace} setPace={p.setPace} /><p className="mt-1.5 text-xs text-ink-300">חל מהמהלך הבא של הבוט.</p></div>
            <TrainingAids aids={p.aids} />
          </div>
        )}
      </div>

      <div className="gr-act">
        {playing ? (
          <>
            <Act icon={<Undo2 />} label="ביטול" title="ביטול המהלך האחרון" disabled={!plies.some((m) => m.color === userColor)} onClick={p.onUndo} />
            <Act icon={<Lightbulb />} label={p.hintBusy ? 'מחשב…' : p.hints ? `רמז (${p.hints})` : 'רמז'} disabled={!myTurn || p.hintBusy || Boolean(p.hint) || !live} onClick={p.onHint} />
            <Resign onResign={p.onResign} />
          </>
        ) : (
          <>
            <Act icon={<LineChart />} label="ניתוח" disabled={plies.length < 2} onClick={p.onReview} />
            <Act icon={<RotateCcw />} label="משחק חוזר" onClick={p.onRematch} />
          </>
        )}
      </div>
    </div>, document.body);
}

function Seat({ area, active, face, name, fen, base, side, clock, status, action, bar }: { area: string; active: boolean; face: ReactNode; name: string; fen: string; base: string; side: 'w' | 'b'; clock: ReactNode; status: string | null; action?: ReactNode; bar?: ReactNode }) {
  return (
    <div className={clsx(area, 'relative flex min-w-0 items-center gap-3 overflow-hidden rounded-2xl p-2 transition-colors duration-200', active ? 'bg-ink-700' : 'bg-ink-850')}>
      {face}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-semibold text-white">{name}</div>
        <div className="flex h-5 items-center gap-2">{status && <span className="shrink-0 text-xs font-medium text-jade-300" role="status">{status}</span>}<Captured fen={fen} base={base} side={side} /></div>
      </div>
      {action}{clock}{bar}
    </div>
  );
}

function Act({ icon, label, ...rest }: { icon: ReactNode; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...rest} className={clsx('flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-ink-800 px-1.5 text-[13px] font-medium text-ink-100 transition hover:bg-ink-700 active:scale-[.97] disabled:pointer-events-none disabled:opacity-40 [&>svg]:h-[18px] [&>svg]:w-[18px] [&>svg]:shrink-0', rest.className)}>{icon}<span className="truncate">{label}</span></button>;
}

/** Resigning takes two taps, so a slip never loses a game. */
function Resign({ onResign }: { onResign: () => void }) {
  const [sure, setSure] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 3500); return () => clearTimeout(t); }, [sure]);
  return <Act icon={<Flag />} label={sure ? 'בטוחים?' : 'כניעה'} className={sure ? '!bg-red-600 !text-white keep-white' : undefined} onClick={() => (sure ? onResign() : setSure(true))} />;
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
