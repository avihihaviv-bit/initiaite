import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Chess } from 'chess.js';
import clsx from 'clsx';
import { Lightbulb, RotateCcw, SkipForward, Eye, CheckCircle2, XCircle, Search, Undo2 } from 'lucide-react';
import { Board } from './Board';
import { Button, Badge, Notice } from './ui';
import { Confetti } from './Confetti';
import { useProgress } from '../store/progress';
import { tacticById } from '../data/tactics';
import { PUZZLES_HE } from '../data/puzzles-he';
import { getAnalysisEngine, type EngineLine } from '../lib/engine';
import { uciToMove } from '../lib/chess-utils';
import { playSound } from '../lib/sound';
import type { PuzzleDef } from '../pages/Puzzles';
import type { PuzzleMeta } from '../data/puzzles';

type Status = 'playing' | 'checking' | 'wrong' | 'solved' | 'revealed';

const sanLine = (fen: string, ucis: string[]) => {
  const c = new Chess(fen);
  return ucis.map((u) => uciToMove(c, u)?.san ?? u);
};
const evalFor = (l: EngineLine | undefined) => (l ? (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp ?? 0) : 0);
const fmtEval = (v: number) => (Math.abs(v) >= 9000 ? (v > 0 ? 'מט בכוח' : 'מקבלים מט') : `${v > 0 ? '+' : ''}${(v / 100).toFixed(1)}`);

/** Squares in the 3×3 area around a square (hint level 2: "look here"). */
const areaAround = (sq: string) => {
  const f = 'abcdefgh'.indexOf(sq[0]); const r = Number(sq[1]);
  const out: string[] = [];
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const ff = f + df; const rr = r + dr;
    if (ff >= 0 && ff < 8 && rr >= 1 && rr <= 8) out.push('abcdefgh'[ff] + rr);
  }
  return out;
};

/**
 * Hebrew puzzle solver: legal-move validation, alternative wins confirmed by Stockfish, a three-stage hint
 * (idea → area → first move), reset, move history, the full solution line with the opponent's best replies,
 * and an on-demand engine comparison of alternative first moves. Results are recorded to progress.
 */
export function PuzzleSolver({ puzzle, onNext, onResult, nextLabel = 'החידה הבאה', compact }: {
  puzzle: PuzzleDef; onNext?: () => void; onResult?: (solved: boolean, ms: number) => void; nextLabel?: string; compact?: boolean;
}) {
  const record = useProgress((s) => s.recordPuzzle);
  const he = PUZZLES_HE[puzzle.id];
  const [fen, setFen] = useState(puzzle.fen);
  const [ply, setPly] = useState(0);
  const [status, setStatus] = useState<Status>('playing');
  const [hint, setHint] = useState(0);
  const meta = puzzle as PuzzleDef & PuzzleMeta;
  // Lichess puzzles start right after the opponent's move: show it, like on lichess / chess.com.
  const setupMove: [string, string] | null = meta.lastMove ? [meta.lastMove.slice(0, 2), meta.lastMove.slice(2, 4)] : null;
  const [lastMove, setLastMove] = useState<[string, string] | null>(setupMove);
  const [history, setHistory] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const [offBook, setOffBook] = useState(false);
  const [refutation, setRefutation] = useState<string | null>(null);
  const [alts, setAlts] = useState<{ san: string; v: number; best: boolean }[] | null>(null);
  const [altLoading, setAltLoading] = useState(false);
  const [follow, setFollow] = useState(false);
  const [burst, setBurst] = useState(0);
  const recorded = useRef(false);
  const started = useRef(Date.now());
  const userColor = puzzle.fen.split(' ')[1] as 'w' | 'b';
  const userMovesTotal = Math.ceil(puzzle.solution.length / 2);
  const solutionSan = useMemo(() => sanLine(puzzle.fen, puzzle.solution), [puzzle]);
  const tactic = puzzle.themes.map((t) => tacticById(t)).find(Boolean);

  const finish = (solved: boolean, failMove?: number) => {
    if (recorded.current) return;
    recorded.current = true;
    const ms = Date.now() - started.current;
    const r = record({ id: puzzle.id, ts: Date.now(), solved, usedHint: hint > 0, themes: puzzle.themes, rating: puzzle.rating, ms, ...(solved ? {} : { failMove: failMove ?? Math.floor(ply / 2) + 1 }) });
    setDelta(r.delta);
    if (solved) setBurst((b) => b + 1);
    if (useProgress.getState().profile.sound !== false) setTimeout(() => playSound(solved ? 'success' : 'error'), 220);
    onResult?.(solved, ms);
  };

  const playReply = (chess: Chess, uci: string, nextPly: number) => {
    setTimeout(() => {
      const m = uciToMove(chess, uci);
      if (!m) return;
      setFen(chess.fen()); setLastMove([m.from, m.to]); setPly(nextPly); setHistory((h) => [...h, m.san]);
    }, 500);
  };

  /** After a wrong move, ask the engine for the opponent's best reply so we can explain the refutation. */
  const explainWrong = (chess: Chess) => {
    getAnalysisEngine().analyse(chess.fen(), { depth: 12 }).then((lines) => {
      const l = lines[0];
      if (!l) return;
      const san = sanLine(chess.fen(), [l.move])[0];
      const forUser = -evalFor(l);
      setRefutation(`היריב יכול לענות ${san}${chess.turn() !== userColor && Math.abs(forUser) < 9000 ? ` — וההערכה שלכם יורדת ל־${fmtEval(forUser)}` : forUser <= -9000 ? ' — ולתת לכם מט' : ''}.`);
    }).catch(() => setRefutation(null));
  };

  const onMove = (from: string, to: string, promotion?: string): boolean => {
    if (status !== 'playing') return false;
    const chess = new Chess(fen);
    let move;
    try { move = chess.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    const uci = move.from + move.to + (move.promotion ?? '');
    const expected = puzzle.solution[ply];
    const correct = !offBook && uci === expected;
    const mates = chess.isCheckmate();
    if (correct || mates) {
      setFen(chess.fen()); setLastMove([move.from, move.to]); setMessage(null); setHistory((h) => [...h, move!.san]);
      const nextPly = ply + 1;
      if (mates || nextPly >= puzzle.solution.length) { setStatus('solved'); setPly(nextPly); finish(true); return true; }
      setPly(nextPly);
      setMessage('נכון! עכשיו היריב עונה…');
      playReply(chess, puzzle.solution[nextPly], nextPly + 1);
      return true;
    }
    // A different move may also win: let Stockfish decide instead of rejecting it outright.
    if (puzzle.mateIn || ply > 0 || offBook) {
      setFen(chess.fen()); setLastMove([move.from, move.to]); setStatus('checking'); setHistory((h) => [...h, move!.san]);
      const remaining = userMovesTotal - Math.ceil(ply / 2) - 1;
      getAnalysisEngine().analyse(chess.fen(), { depth: 16 }).then(async (lines) => {
        const l = lines[0];
        const okMate = puzzle.mateIn ? Boolean(l && l.mate !== null && l.mate < 0 && -l.mate <= remaining) : false;
        let okEval = false;
        if (!puzzle.mateIn) {
          const ref = new Chess(fen);
          const refMove = expected ? uciToMove(ref, expected) : null;
          const refLine = refMove ? (await getAnalysisEngine().analyse(ref.fen(), { depth: 16 }))[0] : undefined;
          okEval = Boolean(l && -evalFor(l) >= 150 && (!refLine || -evalFor(l) >= -evalFor(refLine) - 60));
        }
        if ((okMate || okEval) && l) {
          setMessage('מהלך אחר שעובד באותה מידה — Stockfish מאשר!');
          setOffBook(true);
          if (ply + 1 >= puzzle.solution.length) { setStatus('solved'); finish(true); return; }
          setStatus('playing');
          playReply(chess, l.move, ply + 2);
        } else {
          setStatus('wrong'); setMessage(`${move!.san} הוא לא הפתרון.`); finish(false); explainWrong(chess);
        }
      }).catch(() => { setStatus('wrong'); setMessage(`${move!.san} הוא לא המהלך הצפוי (המנוע לא זמין לבדוק חלופות).`); finish(false); });
      return true;
    }
    setFen(chess.fen()); setLastMove([move.from, move.to]); setHistory((h) => [...h, move!.san]);
    setStatus('wrong'); setMessage(`${move.san} הוא לא הפתרון.`); finish(false); explainWrong(chess);
    return true;
  };

  const reset = () => { setFen(puzzle.fen); setPly(0); setStatus('playing'); setLastMove(setupMove); setMessage(null); setOffBook(false); setHistory([]); setRefutation(null); };
  const reveal = async () => {
    finish(false);
    setStatus('revealed'); setOffBook(false); setHistory([]);
    const chess = new Chess(puzzle.fen);
    setFen(puzzle.fen); setLastMove(null);
    for (const u of puzzle.solution) {
      await new Promise((r) => setTimeout(r, 700));
      const m = uciToMove(chess, u);
      if (m) { setFen(chess.fen()); setLastMove([m.from, m.to]); setHistory((h) => [...h, m.san]); }
    }
  };
  const replaySolution = async () => {
    setFollow(true);
    const chess = new Chess(puzzle.fen);
    setFen(puzzle.fen); setLastMove(null); setHistory([]);
    for (const u of puzzle.solution) {
      await new Promise((r) => setTimeout(r, 750));
      const m = uciToMove(chess, u);
      if (m) { setFen(chess.fen()); setLastMove([m.from, m.to]); setHistory((h) => [...h, m.san]); }
    }
    setFollow(false);
  };
  const playFollowUp = async () => {
    if (!puzzle.followUp) return;
    setFollow(true);
    const c = new Chess(puzzle.fen);
    for (const u of puzzle.solution.slice(0, puzzle.followUp.after)) uciToMove(c, u);
    setFen(c.fen()); setLastMove(null);
    for (const san of puzzle.followUp.moves) {
      await new Promise((r) => setTimeout(r, 750));
      const m = c.move(san);
      setFen(c.fen()); setLastMove([m.from, m.to]);
    }
    setFollow(false);
  };
  const compareAlternatives = async () => {
    setAltLoading(true);
    try {
      const lines = await getAnalysisEngine().analyse(puzzle.fen, { depth: 14, multipv: 4 });
      const best = puzzle.solution[0];
      setAlts(lines.map((l) => ({ san: sanLine(puzzle.fen, [l.move])[0], v: evalFor(l), best: l.move === best })));
    } catch { setAlts([]); }
    setAltLoading(false);
  };

  const done = status === 'solved' || status === 'revealed';
  const nextUser = puzzle.solution[ply];
  const highlights: Record<string, string> = {};
  if (status === 'playing' && !offBook && nextUser && ply % 2 === 0) {
    if (hint === 2) for (const sq of areaAround(nextUser.slice(2, 4))) highlights[sq] = 'rgba(56,189,248,.28)';
    if (hint >= 3) highlights[nextUser.slice(0, 2)] = 'rgba(250,204,21,.6)';
  }
  const arrows: [string, string, string?][] = hint >= 3 && status === 'playing' && !offBook && nextUser && ply % 2 === 0 && userMovesTotal > 1 ? [[nextUser.slice(0, 2), nextUser.slice(2, 4), 'rgba(250,204,21,0.85)']] : [];
  const hintText = he?.hint ?? puzzle.hint;

  return (
    <div dir="rtl" className={clsx('grid gap-3 sm:gap-4', !compact && 'xl:grid-cols-[minmax(0,1fr)_300px] xl:grid-rows-[auto_1fr]')}>
      <div className={clsx('relative w-full board-enter', !compact && 'board-bleed xl:row-span-2', status === 'wrong' && 'shake', status === 'solved' && 'solved-glow')} key={status === 'wrong' ? 'w' + fen : status === 'solved' ? 'solved' : 'ok'}>
        <Confetti trigger={burst} />
        <Board id={'pz-' + puzzle.id} fen={fen} orientation={userColor === 'w' ? 'white' : 'black'} onMove={onMove} allowMoves={status === 'playing' && ply % 2 === 0} lastMove={lastMove}
          highlights={highlights} arrows={arrows}
          badge={lastMove && !follow ? (status === 'wrong' ? { square: lastMove[1], kind: 'wrong' } : status === 'solved' || (status === 'playing' && ply > 0 && ply % 2 === 0) ? { square: lastMove[1], kind: 'correct' } : null) : null} />
      </div>
      <div className={clsx('space-y-3', !compact && 'order-last xl:order-none')}>
        <div className="card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-semibold text-white">{he?.title ?? puzzle.title}</div>
            <Badge tone="blue">דירוג {puzzle.rating}</Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-2 text-sm text-ink-200">
            <span className={clsx('h-3.5 w-3.5 rounded-full ring-2 ring-ink-500', userColor === 'w' ? 'bg-[#f0f0f0]' : 'bg-[#3c3c3c]')} />
            {userColor === 'w' ? 'לבן' : 'שחור'} משחק{puzzle.mateIn ? ` — מט ב־${puzzle.mateIn}` : ' — מצאו את המהלך הטוב ביותר'}
          </div>
          {tactic && (
            <details className="group mt-3 rounded-xl bg-ink-850 p-2.5 text-sm">
              <summary className="cursor-pointer list-none text-ink-200 [&::-webkit-details-marker]:hidden">
                <span className="text-ink-400">נושא: </span><b className="text-jade-300">{tactic.he}</b> <span className="text-[11px] text-ink-500" dir="ltr">({tactic.en})</span>
                <span className="mr-1 text-[11px] text-ink-400 underline group-open:hidden">מה זה?</span>
              </summary>
              <p className="mt-2 leading-relaxed text-ink-200 pop-in">{tactic.what}</p>
              <Link to={`/concepts?theme=${tactic.id}`} className="mt-1 inline-block text-xs text-jade-300 hover:underline">לשיעור המונפש ←</Link>
            </details>
          )}
          {history.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1 text-xs" dir="ltr">
              {history.map((san, i) => <span key={i} className={clsx('rounded-md px-1.5 py-0.5 font-mono pop-in', i % 2 === 0 ? 'bg-ink-700 text-white' : 'bg-ink-850 text-ink-300')}>{san}</span>)}
            </div>
          )}
          {meta.source === 'lichess' && <div className="mt-2 text-[11px] text-ink-400">ממשחק אמיתי · <a href={meta.url} target="_blank" rel="noopener noreferrer" className="underline hover:text-ink-200">Lichess</a>{meta.lichessRating ? ` (דירוג שם ${meta.lichessRating})` : ''} · נבדקה עם Stockfish</div>}
          <div className="mt-2 text-[11px] text-ink-400">מהלך {Math.min(Math.ceil(ply / 2) + (status === 'playing' ? 1 : 0), userMovesTotal)} מתוך {userMovesTotal}</div>
        </div>

        {status === 'checking' && <Notice tone="info" title="בודק את המהלך עם Stockfish…" />}
        {message && status === 'playing' && <Notice tone="success">{message}</Notice>}
        {status === 'wrong' && <Notice tone="error" title="לא בדיוק">{message} {refutation}</Notice>}
        {status === 'solved' && <Notice tone="success" title={`נפתר!${delta !== null ? ` ${delta >= 0 ? '+' : ''}${delta}` : ''}`}>{he?.explanation ?? puzzle.explanation}</Notice>}
        {status === 'revealed' && <Notice tone="info" title="הפתרון">{he?.explanation ?? puzzle.explanation}</Notice>}
        {status === 'playing' && hint >= 1 && (
          <div className="pop-in rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 text-sm text-sky-100">
            <b>רמז {hint}/3: </b>{hint === 1 ? hintText : hint === 2 ? 'הסתכלו על האזור המסומן בכחול — שם קורה הדבר החשוב.' : userMovesTotal > 1 ? 'הכלי המסומן בצהוב זז ראשון, לפי החץ. משם תמשיכו לבד!' : 'הכלי המסומן בצהוב הוא זה שזז. לאן?'}
          </div>
        )}

        {done && (
          <div className="card p-3 text-sm pop-in">
            <div className="mb-1.5 font-semibold text-white">הקו המלא</div>
            <div className="flex flex-wrap gap-1" dir="ltr">
              {solutionSan.map((san, i) => (
                <span key={i} className={clsx('rounded-md px-1.5 py-0.5 font-mono text-xs', i % 2 === 0 ? 'bg-jade-500/15 text-jade-200' : 'bg-ink-800 text-ink-300')}>{i % 2 === 0 ? '' : '… '}{san}</span>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-ink-400">ירוק = המהלכים שלכם · אפור = התשובה הטובה ביותר של היריב (לפי Stockfish)</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Button size="sm" variant="secondary" loading={follow} onClick={replaySolution}>▶ הצג שוב</Button>
              {puzzle.followUp && <Button size="sm" variant="secondary" disabled={follow} onClick={playFollowUp}>▶ מה אם היריב לוקח?</Button>}
              <Button size="sm" variant="ghost" icon={<Search className="h-3.5 w-3.5" />} loading={altLoading} onClick={compareAlternatives}>למה מהלכים אחרים חלשים?</Button>
            </div>
            {alts && (alts.length ? (
              <ul className="mt-2 space-y-1">
                {alts.map((a) => (
                  <li key={a.san} className={clsx('flex items-center justify-between rounded-lg px-2 py-1 text-xs', a.best ? 'bg-jade-500/10 text-jade-200' : 'bg-ink-850 text-ink-300')}>
                    <span dir="ltr" className="font-mono">{a.san}</span><span>{fmtEval(a.v)}{a.best ? ' ← הפתרון' : ''}</span>
                  </li>
                ))}
                <li className="text-[11px] text-ink-500">הערכת Stockfish (עומק 14) מנקודת המבט שלכם. +1.0 ≈ רגלי אחד יותר.</li>
              </ul>
            ) : <p className="mt-2 text-xs text-ink-400">המנוע לא זמין כרגע.</p>)}
          </div>
        )}

      </div>
      {/* Actions: sticky at the bottom of the screen while the board is visible, so "next" never needs scrolling. */}
      <div className={clsx(!compact && 'sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-20 -mx-1 rounded-2xl border border-ink-700/70 bg-ink-950/85 p-2 shadow-2xl backdrop-blur lg:bottom-3 xl:static xl:col-start-2 xl:mx-0 xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none xl:backdrop-blur-none')}>
        {!compact && (status === 'solved' || status === 'wrong' || status === 'revealed') && (
          <div key={status} className={clsx('mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold pop-in xl:hidden', status === 'solved' ? 'bg-jade-500/15 text-jade-200' : status === 'wrong' ? 'bg-red-500/15 text-red-200' : 'bg-sky-500/10 text-sky-200')}>
            {status === 'solved' ? <CheckCircle2 className="h-4 w-4" /> : status === 'wrong' ? <XCircle className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {status === 'solved' ? `נפתר!${delta !== null ? ` ${delta >= 0 ? '+' : ''}${delta}` : ''}` : status === 'wrong' ? 'לא בדיוק — ההסבר למטה' : 'הפתרון מוצג — ההסבר למטה'}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          {status === 'playing' && hint < 3 && <Button variant="secondary" icon={<Lightbulb className="h-4 w-4" />} onClick={() => setHint((h) => Math.min(3, h + 1))} disabled={offBook}>{hint === 0 ? 'רמז' : `רמז ${hint + 1}`}</Button>}
          {status === 'playing' && history.length > 0 && <Button variant="ghost" icon={<Undo2 className="h-4 w-4" />} onClick={reset}>התחל מחדש</Button>}
          {status === 'wrong' && <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={reset}>נסו שוב</Button>}
          {!done && <Button variant="ghost" icon={<Eye className="h-4 w-4" />} onClick={reveal}>פתרון</Button>}
          {(done || status === 'wrong') && onNext && <Button className="col-span-2 next-pulse" icon={done ? <CheckCircle2 className="h-4 w-4" /> : <SkipForward className="h-4 w-4" />} onClick={onNext}>{nextLabel}</Button>}
        </div>
        {(done || status === 'wrong') && <p className="mt-1.5 hidden items-center gap-1.5 text-[11px] text-ink-400 xl:flex">{status === 'solved' ? <CheckCircle2 className="h-3 w-3 text-jade-400" /> : <XCircle className="h-3 w-3 text-red-400" />}התוצאה נשמרה בהתקדמות שלכם{hint > 0 ? ' (עם רמז: חצי ניקוד)' : ''}.</p>}
      </div>
    </div>
  );
}
