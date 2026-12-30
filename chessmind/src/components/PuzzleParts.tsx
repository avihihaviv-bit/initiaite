// The pieces of a puzzle screen, shared by the full-screen room and the puzzles embedded in lessons and daily training.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, Check, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Eye, Lightbulb, Loader2, RotateCcw, Search, X } from 'lucide-react';
import { Board } from './Board';
import { Button } from './ui';
import { Confetti } from './Confetti';
import { PieceImg } from './PieceImg';
import { Act, iconBtn } from './RoomShell';
import { tacticById } from '../data/tactics';
import { PUZZLES_HE } from '../data/puzzles-he';
import type { Puzzle } from '../data/puzzles';
import type { PuzzleState } from '../lib/usePuzzle';
import { getAnalysisEngine } from '../lib/engine';
import { fmtScore, scoreOf } from '../lib/puzzlelogic';
import { uciToSan } from '../lib/chess-utils';

export function PuzzleBoard({ h }: { h: PuzzleState }) {
  const { status, expected, hint, lastMove, track, at } = h;
  const live = at === track.length;
  const badge = !lastMove || !live ? null : status === 'wrong' ? 'wrong' as const : status === 'soft' ? 'inaccuracy' as const : status === 'solved' || status === 'reply' ? 'correct' as const : null;
  const hinting = status === 'playing' && expected;
  return (
    <div className="board-enter relative h-full w-full">
      <Confetti trigger={status === 'solved' && !h.failed ? 1 : 0} />
      <Board id={'pz-' + h.puzzle.id} fit={false} fen={h.fen} orientation={h.userColor === 'w' ? 'white' : 'black'} onMove={h.onMove} allowMoves={status === 'playing'} lastMove={lastMove}
        highlights={hinting && hint >= 2 ? { [expected.from]: 'rgba(250,204,21,.65)' } : {}}
        arrows={hinting && hint >= 3 ? [[expected.from, expected.to, 'rgba(250,204,21,0.9)']] : status === 'wrong' && h.threat ? [[...h.threat, 'rgba(239,68,68,0.85)']] : []}
        badge={badge && lastMove ? { square: lastMove[1], kind: badge } : null} />
    </div>
  );
}

const MOVES = /((?:\d+\.{1,3})?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?(?:\s+(?=(?:\d+\.{1,3})?(?:O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8])))?)+|[+-]\d+\.\d/g;
/** Chess moves and scores inside Hebrew text, kept left-to-right (otherwise 19.Ba6# reads as #Ba6.19). */
export const heb = (t: string) => t.replace(MOVES, (m) => `\u2066${m}\u2069`);

export const TONE = { idle: 'bg-ink-800 text-white', busy: 'bg-ink-700 text-white', good: 'bg-[#81b64c] keep-white text-[#fff]', bad: 'bg-[#b8473a] keep-white text-[#fff]', warn: 'bg-[#a87d1f] keep-white text-[#fff]' };
export function Banner({ tone, icon, title, text }: { tone: string; icon: ReactNode; title: string; text: string }) {
  return (
    <div className={clsx('flex min-h-[60px] items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200', tone)} role="status">
      <span className="grid h-9 w-9 shrink-0 place-items-center [&>svg]:h-6 [&>svg]:w-6">{icon}</span>
      <div className="min-w-0"><div className="font-display text-[17px] font-semibold leading-tight">{title}</div>{text && <div className="mt-0.5 text-[13px] leading-snug opacity-90">{heb(text)}</div>}</div>
    </div>
  );
}
/** The green button that moves on, the same everywhere. */
export const NextBtn = ({ onClick, label }: { onClick: () => void; label: string }) => <Button size="lg" className="min-w-0 flex-[1.6] !px-3" onClick={onClick}>{label}<ArrowLeft className="h-4 w-4" /></Button>;

/** One banner that always says what is going on: whose move, what to find, and the result. */
export function PuzzleAsk({ h }: { h: PuzzleState }) {
  const { status, puzzle, total, note, delta, failed } = h;
  const side = h.userColor === 'w' ? 'לבן' : 'שחור';
  const goal = puzzle.mateIn ? (puzzle.mateIn === 1 ? 'מצאו מט במהלך אחד' : `מצאו מט ב־${puzzle.mateIn} מהלכים`) : 'מצאו את המהלך הטוב ביותר';
  const pts = h.usedHint ? 'נפתר בעזרת רמז. החידה תחזור במחברת הטעויות.' : delta ? `\u2066${delta > 0 ? '+' : ''}${delta}\u2069 לדירוג החידות` : 'כל הכבוד!';
  const view: { tone: string; icon: ReactNode; title: string; text: string } =
    status === 'solved' ? { tone: 'bg-[#81b64c] keep-white text-[#fff]', icon: <Check />, title: failed ? 'עכשיו זה נכון!' : 'נפתר!', text: note ?? (failed ? 'החידה תחזור אליכם במחברת הטעויות.' : pts) }
      : status === 'wrong' ? { tone: 'bg-[#b8473a] keep-white text-[#fff]', icon: <X />, title: 'לא המהלך הזה', text: note ?? '' }
        : status === 'revealed' ? { tone: 'bg-ink-700 text-white', icon: <Eye />, title: 'זה הפתרון', text: 'עברו על המהלכים עם החצים.' }
          : status === 'checking' ? { tone: 'bg-ink-800 text-white', icon: <Loader2 className="animate-spin" />, title: 'בודק את המהלך…', text: 'Stockfish משווה אותו לפתרון' }
            : status === 'soft' ? { tone: 'bg-[#a87d1f] keep-white text-[#fff]', icon: <RotateCcw />, title: 'כמעט', text: note ?? '' }
              : status === 'reply' ? { tone: 'bg-ink-700 text-white', icon: <Check />, title: note ?? 'נכון!', text: 'היריב עונה…' }
                : { tone: 'bg-ink-800 text-white', icon: <PieceImg code={h.userColor + 'K'} className="h-9 w-9" />, title: `${side} משחק`, text: h.track.length ? `נכון! מהלך ${h.moveNo} מתוך ${total}: מה ממשיכים?` : goal };
  return <Banner {...view} />;
}

export function PuzzleActions({ h, onNext, nextLabel = 'החידה הבאה' }: { h: PuzzleState; onNext?: () => void; nextLabel?: string }) {
  const { status, done } = h;
  // Enter or Space goes on, so a mouse trip to the button is never needed.
  useEffect(() => {
    if (!done || !onNext) return;
    const k = (e: KeyboardEvent) => { const t = (e.target as HTMLElement).tagName; if ((e.key === 'Enter' || e.key === ' ') && !['BUTTON', 'A', 'INPUT', 'TEXTAREA', 'SUMMARY'].includes(t)) { e.preventDefault(); onNext(); } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [done, onNext]);
  const next = onNext && <NextBtn onClick={onNext} label={nextLabel} />;
  return (
    <div className="flex gap-2">
      {status === 'wrong' ? <><Button size="lg" className="min-w-0 flex-[1.6] !px-3" icon={<RotateCcw className="h-4 w-4" />} onClick={h.retry}>נסו שוב</Button><Act icon={<Eye />} label="פתרון" onClick={h.reveal} />{onNext && <Act icon={<ArrowLeft />} label="דלגו" onClick={onNext} />}</>
        : done ? <><Act icon={<RotateCcw />} label="הצג פתרון" onClick={h.showSolution} />{next}</>
          : <><Act icon={<Lightbulb />} label={h.hint ? `רמז ${Math.min(3, h.hint + 1)} מתוך 3` : 'רמז'} disabled={!h.canHint} onClick={h.nextHint} /><Act icon={<Eye />} label="פתרון" disabled={status === 'reply'} onClick={h.reveal} /></>}
    </div>
  );
}

export function PuzzleInfo({ h }: { h: PuzzleState }) {
  const { puzzle, hint, done, status, track, at } = h;
  const he = PUZZLES_HE[puzzle.id]; const meta = puzzle as Puzzle;
  const tactic = puzzle.themes.map((t) => tacticById(t)).find(Boolean);
  const [alts, setAlts] = useState<{ san: string; v: number; best: boolean }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const compare = async () => {
    setBusy(true);
    try { setAlts((await getAnalysisEngine().analyse(puzzle.fen, { depth: 14, multipv: 4 })).map((l) => ({ san: uciToSan(puzzle.fen, l.move), v: scoreOf(l), best: l.move === puzzle.solution[0] }))); } catch { setAlts([]); }
    setBusy(false);
  };
  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-ink-100">
      {hint > 0 && status === 'playing' && (
        <div className="pop-in rounded-xl bg-yellow-400/15 p-3" key={hint}><b className="text-yellow-300">רמז: </b>{hint === 1 ? heb(he?.hint ?? puzzle.hint) : hint === 2 ? 'הכלי המסומן בצהוב הוא זה שזז.' : 'זה המהלך. שחקו אותו ונסו להבין למה הוא עובד.'}</div>
      )}
      {done && <p className="pop-in">{heb(he?.explanation ?? puzzle.explanation)}</p>}
      {done && track.length > 0 && (
        <div>
          <div dir="ltr" className="flex flex-wrap gap-1">{track.map((s, i) => <button key={i} type="button" onClick={() => h.go(i + 1)} aria-current={at === i + 1 ? 'step' : undefined} className={clsx('rounded-lg px-2 py-1 text-sm font-semibold transition-colors', at === i + 1 ? 'bg-ink-600 text-white' : i % 2 ? 'text-ink-300 hover:bg-ink-700' : 'text-jade-200 hover:bg-ink-700')}>{s.san}</button>)}</div>
          <div dir="ltr" className="mt-1 flex items-center">
            {([[ChevronFirst, 0, 'להתחלה'], [ChevronLeft, at - 1, 'מהלך קודם'], [ChevronRight, at + 1, 'מהלך הבא'], [ChevronLast, track.length, 'לסוף']] as const).map(([I, n, l]) => <button key={l} type="button" className={iconBtn} aria-label={l} disabled={n < 0 || n > track.length || n === at} onClick={() => h.go(n)}><I className="h-5 w-5" /></button>)}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {puzzle.followUp && <Button size="sm" variant="secondary" onClick={h.showFollowUp}>מה אם היריב לוקח?</Button>}
            <Button size="sm" variant="secondary" icon={<Search className="h-3.5 w-3.5" />} loading={busy} onClick={compare}>השוואה למהלכים אחרים</Button>
          </div>
          {alts && (alts.length ? <ul className="mt-2 space-y-1 text-sm">{alts.map((a) => <li key={a.san} className={clsx('flex justify-between rounded-lg px-2.5 py-1.5', a.best ? 'bg-jade-500/15 text-jade-200' : 'bg-ink-800')}><b dir="ltr">{a.san}</b><span>{a.best && 'הפתרון · '}<span dir="ltr">{fmtScore(a.v)}</span></span></li>)}</ul> : <p className="mt-2 text-sm text-ink-300">המנוע לא זמין כרגע.</p>)}
        </div>
      )}
      {/* The theme is a hint in itself, so it stays hidden until the player asks for one. */}
      {tactic && (done || hint > 0) && (
        <details className="group rounded-xl bg-ink-800 px-3 py-2.5">
          <summary className="flex cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden"><span className="text-ink-300">נושא:</span><b className="text-white">{tactic.he}</b><span className="ms-auto text-sm text-jade-300 group-open:hidden">מה זה?</span></summary>
          <p className="mt-2">{tactic.what}</p><p className="mt-1.5"><b className="text-jade-300">איך מזהים: </b>{tactic.spot}</p>
          <Link to={`/concepts?theme=${tactic.id}`} className="mt-1.5 inline-block text-sm text-jade-300 underline">לשיעור המונפש</Link>
        </details>
      )}
      <p className="text-[13px] text-ink-300">דירוג החידה {puzzle.rating}{meta.source === 'lichess' && <> · <a href={meta.url} target="_blank" rel="noopener noreferrer" className="underline">ממשחק אמיתי ב־Lichess</a></>}</p>
    </div>
  );
}
