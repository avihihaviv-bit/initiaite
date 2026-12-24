import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FlipVertical2, Target, Search, Eye, CheckCircle2, XCircle } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';
import { Chess } from 'chess.js';
import { Board, EvalBar } from './Board';
import { Button, Card, Notice, Progress, Badge } from './ui';
import { CoachExplain } from './CoachExplain';
import { reviewGame, CLASS_STYLE, CLASS_ORDER, type GameReview, type ReviewedMove } from '../lib/review';
import { detectOpening } from '../lib/opening-detect';
import { Link } from 'react-router-dom';
import { getAnalysisEngine, type EngineLine } from '../lib/engine';
import { hangingSquares, PIECE_HE } from '../lib/scan';
import { Spinner } from './ui';
import type { Square } from 'chess.js';

const fmt = (cp: number) => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'M' : '-M') : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);

/** Runs a real Stockfish review of a game and shows it with a navigable board. */
export function GameReviewView({ sanMoves, startFen, orientation: initialOrientation = 'white', depth = 12, onReviewed, userColor }: {
  sanMoves: string[]; startFen?: string; orientation?: 'white' | 'black'; depth?: number; onReviewed?: (r: GameReview) => void; userColor?: 'w' | 'b';
}) {
  const [review, setReview] = useState<GameReview | null>(null);
  const [progress, setProgress] = useState({ done: 0, total: sanMoves.length + 1 });
  const [error, setError] = useState<string | null>(null);
  const [ply, setPly] = useState(-1); // -1 = start position
  const [orientation, setOrientation] = useState(initialOrientation);
  const [quest, setQuest] = useState<number | null>(null); // ply of a mistake the user is trying to fix
  const listRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef(onReviewed);
  cbRef.current = onReviewed;

  useEffect(() => {
    const signal = { cancelled: false };
    setReview(null); setError(null); setPly(-1);
    reviewGame(sanMoves, { depth, startFen, signal, onProgress: (done, total) => setProgress({ done, total }) })
      .then((r) => { if (!signal.cancelled) { setReview(r); cbRef.current?.(r); } })
      .catch((e) => { if (!signal.cancelled) setError((e as Error).message); });
    return () => { signal.cancelled = true; };
  }, [sanMoves, startFen, depth]);

  const startPos = useMemo(() => new Chess(startFen).fen(), [startFen]);
  const current: ReviewedMove | null = review && ply >= 0 ? review.moves[ply] : null;
  const fen = current ? current.fenAfter : startPos;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!review || (e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowLeft') setPly((p) => Math.max(-1, p - 1));
      if (e.key === 'ArrowRight') setPly((p) => Math.min(review.moves.length - 1, p + 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [review]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-ply="${ply}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [ply]);

  if (error) return <Notice tone="error" title="הניתוח נכשל">{error}</Notice>;
  if (!review) {
    const pct = (progress.done / progress.total) * 100;
    return (
      <Card>
        <div className="flex items-center justify-between text-sm"><span className="text-ink-200">Stockfish מנתח כל עמדה במשחק (עומק {depth})…</span><span className="tabular-nums text-ink-300">{progress.done}/{progress.total}</span></div>
        <Progress className="mt-3" value={pct} />
        <p className="mt-2 text-xs text-ink-400">הניתוח רץ כולו בדפדפן שלכם. משחקים ארוכים לוקחים קצת יותר זמן.</p>
      </Card>
    );
  }

  const arrows: [string, string, string?][] = [];
  if (current && current.bestUci && current.bestUci !== current.uci && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(current.classification)) {
    arrows.push([current.bestUci.slice(0, 2), current.bestUci.slice(2, 4), 'rgba(74,222,128,0.9)']);
  }
  const evalNow = current ? current.evalAfter : review.moves[0]?.evalBefore ?? 0;
  const chartData = [{ ply: 0, label: 'התחלה', v: Math.max(-1000, Math.min(1000, review.moves[0]?.evalBefore ?? 0)) }, ...review.moves.map((m, i) => ({ ply: i + 1, label: `${Math.floor(i / 2) + 1}${m.color === 'w' ? '.' : '...'} ${m.san}`, v: Math.max(-1000, Math.min(1000, m.evalAfter)) }))];
  const keyMoments = review.moves.filter((m) => ['blunder', 'mistake', 'miss', 'brilliant', 'great'].includes(m.classification) || m.tags.includes('missedMate'));
  const opening = detectOpening(sanMoves);

  const top3 = userColor ? review.moves.filter((m) => m.color === userColor && m.loss >= 60).sort((a, b) => b.loss - a.loss).slice(0, 3) : [];

  // Pieces of the side that just moved that can be won after the move (drawn red on the board).
  const danger = current ? hangingSquares(current.fenAfter, current.color) : [];
  const highlights: Record<string, string> = {};
  if (current && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(current.classification)) for (const sq of danger) highlights[sq] = 'rgba(239,68,68,0.45)';

  return (
    <div dir="rtl" className="space-y-5">
      {userColor && (
        <div dir="rtl" className="card p-4">
          <div className="font-display text-lg font-semibold text-white">3 הטעויות הגדולות שלכם</div>
          <p className="mt-0.5 text-xs text-ink-400">לפני שמגלים את התשובה — נסו למצוא בעצמכם את המהלך הטוב יותר. כך לומדים הכי הרבה.</p>
          {top3.length === 0 ? <p className="mt-1 text-sm text-jade-200">Stockfish לא מצא אצלכם אף טעות משמעותית (הפסד של יותר מ־0.6) — יפה מאוד!</p> : (
            <ol className="mt-2 grid gap-2 sm:grid-cols-3">
              {top3.map((m, k) => (
                <li key={m.ply}>
                  <div className={clsx('lift w-full rounded-xl border p-3 text-right text-sm', ply === m.ply || quest === m.ply ? 'border-jade-500 bg-jade-500/10' : 'border-ink-700 bg-ink-850')}>
                    <div className="flex items-center justify-between"><span className="font-bold text-white">#{k + 1}</span><span style={{ color: CLASS_STYLE[m.classification].color }} className="text-xs font-semibold">-{(m.loss / 100).toFixed(1)}</span></div>
                    <div className="mt-1 text-ink-200">שיחקתם <b dir="ltr" className="font-mono text-red-300">{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '...'}{m.san}</b></div>
                    {m.tags.includes('hangsMaterial') && <div className="mt-1 text-[11px] text-orange-300">איבד חומר</div>}
                    {m.tags.includes('allowsMate') && <div className="mt-1 text-[11px] text-orange-300">אפשר מט</div>}
                    {m.tags.includes('missedMate') && <div className="mt-1 text-[11px] text-orange-300">פספס מט</div>}
                    {m.tags.includes('missedTactic') && <div className="mt-1 text-[11px] text-orange-300">פספס טקטיקה</div>}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button size="sm" icon={<Search className="h-3.5 w-3.5" />} onClick={() => { setQuest(m.ply); setPly(m.ply); }}>מצאו בעצמכם</Button>
                      <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => { setQuest(null); setPly(m.ply); }}>הראו</Button>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {quest !== null && review.moves[quest] && <FindBetter key={quest} move={review.moves[quest]} orientation={orientation} onClose={() => setQuest(null)} />}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <div className="flex gap-2">
            <EvalBar score={evalNow} label={fmt(evalNow)} orientation={orientation} className="h-auto" />
            <Board fen={fen} orientation={orientation} arrows={arrows} highlights={highlights} badge={current ? { square: current.uci.slice(2, 4), kind: current.classification } : null} lastMove={current ? [current.uci.slice(0, 2), current.uci.slice(2, 4)] : null} className="min-w-0 flex-1" id="review-board" />
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5">
            <Button size="sm" variant="secondary" aria-label="מהלך ראשון" onClick={() => setPly(-1)}><ChevronsLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="מהלך קודם" onClick={() => setPly((p) => Math.max(-1, p - 1))}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="מהלך הבא" onClick={() => setPly((p) => Math.min(review.moves.length - 1, p + 1))}><ChevronRight className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="מהלך אחרון" onClick={() => setPly(review.moves.length - 1)}><ChevronsRight className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" aria-label="היפוך לוח" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}><FlipVertical2 className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="mb-2 flex items-center justify-between"><div className="h-display text-white">סקירת המשחק</div>{opening && <Link to={`/openings/${opening.id}`} className="truncate text-xs text-jade-300 hover:underline">📖 {opening.name}{opening.variation ? ` · ${opening.variation}` : ''}</Link>}</div>
            <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1 text-sm">
              <span />
              {(['w', 'b'] as const).map((side) => <span key={side} className="text-center text-xs text-ink-300">{side === 'w' ? 'לבן' : 'שחור'}{userColor === side ? ' (אתם)' : ''}</span>)}
              <span className="text-ink-200">דיוק</span>
              {(['w', 'b'] as const).map((side) => <span key={side} className={clsx('rounded-lg px-3 py-1 text-center font-display text-lg font-bold tabular-nums', side === 'w' ? 'bg-white text-ink-950 keep-white' : 'bg-ink-950 text-white ring-1 ring-ink-700')}>{review.accuracy[side]}</span>)}
              {CLASS_ORDER.map((c) => (
                <div key={c} className="contents">
                  <span className="flex items-center gap-2 text-ink-200"><span className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-extrabold text-white keep-white" style={{ background: CLASS_STYLE[c].color }}>{CLASS_STYLE[c].symbol}</span>{CLASS_STYLE[c].label}</span>
                  {(['w', 'b'] as const).map((side) => <span key={side} className="text-center font-semibold tabular-nums" style={{ color: review.counts[side][c] ? CLASS_STYLE[c].color : undefined }}>{review.counts[side][c]}</span>)}
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-ink-400">מנוע: Stockfish 18 בדפדפן, עומק {review.depth}. הדיוק מחושב לפי הירידה בסיכויי הניצחון בכל מהלך. "מבריק" = הקרבה אמיתית שהמנוע מאשר; "נהדר" = המהלך הטוב היחיד; "החמצה" = פספוס הזדמנות לזכות.</p>
          </Card>
          <Card className="!p-0">
            <div ref={listRef} className="max-h-[320px] overflow-y-auto p-2">
              <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-x-1 gap-y-0.5 text-sm">
                {Array.from({ length: Math.ceil(review.moves.length / 2) }).map((_, row) => (
                  [<div key={'n' + row} className="py-1 ps-2 text-ink-500 tabular-nums">{row + 1}.</div>,
                    ...[0, 1].map((k) => {
                      const i = row * 2 + k;
                      const m = review.moves[i];
                      if (!m) return <div key={i} />;
                      const st = CLASS_STYLE[m.classification];
                      return (
                        <button key={i} data-ply={i} onClick={() => setPly(i)} className={clsx('flex items-center justify-between rounded-md px-2 py-1 text-start transition', ply === i ? 'bg-ink-700 text-white' : 'text-ink-200 hover:bg-ink-800')}>
                          <span dir="ltr">{m.san}</span>
                          {!['good', 'excellent'].includes(m.classification) && <span className="grid h-4 min-w-4 place-items-center rounded-full px-0.5 text-[9px] font-extrabold text-white keep-white" style={{ background: st.color }}>{st.symbol}</span>}
                        </button>
                      );
                    })]
                ))}
              </div>
            </div>
          </Card>
          {current ? (
            <Card>
              <div className="flex items-center gap-2">
                <Badge className="!border-transparent" ><span style={{ color: CLASS_STYLE[current.classification].color }}>{CLASS_STYLE[current.classification].symbol} {CLASS_STYLE[current.classification].label}</span></Badge>
                <span dir="ltr" className="text-sm text-ink-300">{Math.floor(current.ply / 2) + 1}{current.color === 'w' ? '.' : '...'} {current.san}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-100">{current.explanation}</p>
              <div className="mt-2"><Button size="sm" variant="secondary" to={`/play?fen=${encodeURIComponent(current.fenAfter)}`}>המשיכו מכאן נגד בוט</Button></div>
              {current.bestSan && current.bestUci !== current.uci && <p className="mt-2 text-xs text-ink-300">הווריאציה של המנוע: <span dir="ltr" className="font-mono text-jade-300">{current.bestLine.join(' ')}</span></p>}
              {danger.length > 0 && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(current.classification) && <p className="mt-2 text-xs text-orange-200">אחרי המהלך הזה בסכנה (מסומן באדום): {danger.map((sq) => `${PIECE_HE[new Chess(current.fenAfter).get(sq as Square)!.type]} ב־${sq}`).join(', ')}.</p>}
            </Card>
          ) : <Notice tone="info">בחרו מהלך (או השתמשו בחצים ← →) כדי לראות את הערכת המנוע ואת המהלך הטוב יותר בחץ ירוק.</Notice>}
        </div>
      </div>

      <Card>
        <div className="mb-2 flex items-center justify-between"><div className="h-display text-white">גרף ההערכה</div><span className="text-xs text-ink-400">מעל הקו — יתרון ללבן</span></div>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} onClick={(e) => { const p = (e as { activeLabel?: number } | null)?.activeLabel; if (typeof p === 'number') setPly(p - 1); }}>
              <defs><linearGradient id="evalFill" x1="0" y1="0" x2="0" y2="1"><stop offset="50%" stopColor="#e3e8e7" stopOpacity={0.7} /><stop offset="50%" stopColor="#e3e8e7" stopOpacity={0.05} /></linearGradient></defs>
              <XAxis dataKey="ply" hide />
              <YAxis domain={[-1000, 1000]} hide />
              <ReferenceLine y={0} stroke="#3a4648" />
              {ply >= 0 && <ReferenceLine x={ply + 1} stroke="#4ade80" />}
              <Tooltip contentStyle={{ background: '#0d1112', border: '1px solid #2a3436', borderRadius: 10, fontSize: 12 }} labelFormatter={(_, p) => (p?.[0]?.payload?.label as string) ?? ''} formatter={(v: number) => [fmt(v), 'הערכה']} />
              <Area type="monotone" dataKey="v" stroke="#4ade80" strokeWidth={1.5} fill="url(#evalFill)" baseValue={0} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <div className="h-display mb-3 flex items-center gap-2 text-white"><Target className="h-4 w-4 text-jade-400" />רגעי מפתח</div>
          {keyMoments.length ? (
            <ul className="space-y-2">
              {keyMoments.slice(0, 8).map((m) => (
                <li key={m.ply}><button onClick={() => setPly(m.ply)} className="w-full rounded-lg bg-ink-850 p-2.5 text-right text-sm hover:bg-ink-800">
                  <span dir="ltr" className="font-semibold" style={{ color: CLASS_STYLE[m.classification].color }}>{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '...'} {m.san} {CLASS_STYLE[m.classification].symbol}</span>
                  <span className="text-ink-300"> — עדיף היה <span dir="ltr">{m.bestSan}</span>{m.tags.includes('missedMate') ? ' (מט כפוי)' : ''}</span>
                </button></li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-300">אין טעויות משמעותיות בעומק הזה.</p>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">איך להשתפר</div>
          <ul className="space-y-2 text-sm text-ink-200">{review.improvements.map((t) => <li key={t} className="flex gap-2"><span className="text-jade-400">•</span>{t}</li>)}</ul>
          <div className="mt-3 space-y-1 text-xs text-ink-400">{review.summary.map((t) => <div key={t}>{t}</div>)}</div>
        </Card>
      </div>
      {current && (
        <Card>
          <div className="h-display mb-3 text-white">שאלו את מאמן ה־AI על הרגע הזה</div>
          <CoachExplain fen={current.fenBefore}
            engine={`Move played: ${current.san} (${CLASS_STYLE[current.classification].label}). Engine best: ${current.bestSan ?? 'n/a'}; line ${current.bestLine.join(' ')}. Eval before ${fmt(current.evalBefore)}, after ${fmt(current.evalAfter)} (White POV, Stockfish depth ${review.depth}).`}
            question={`למה ${current.san} מסווג כאן כ־${CLASS_STYLE[current.classification].label}, ומה הרעיון מאחורי ${current.bestSan ?? 'המהלך הטוב ביותר'}?`} />
        </Card>
      )}
    </div>
  );
}

const evalOf = (l?: EngineLine) => (l ? (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate * 10 : -10000 - l.mate * 10) : l.cp ?? 0) : 0);

/** "Find it yourself": replay the position before a mistake; the user's move is graded by Stockfish. */
function FindBetter({ move, orientation, onClose }: { move: ReviewedMove; orientation: 'white' | 'black'; onClose: () => void }) {
  const [fen, setFen] = useState(move.fenBefore);
  const [last, setLast] = useState<[string, string] | null>(null);
  const [state, setState] = useState<'try' | 'checking' | 'right' | 'wrong' | 'shown'>('try');
  const [msg, setMsg] = useState('');
  const [tries, setTries] = useState(0);
  const me = move.color;
  const hanging = hangingSquares(move.fenBefore, me);
  const [hint, setHint] = useState(false);
  const highlights: Record<string, string> = {};
  if (hint) for (const sq of hanging) highlights[sq] = 'rgba(250,204,21,0.5)';
  const arrows: [string, string, string?][] = state === 'shown' || state === 'right' ? (move.bestUci ? [[move.bestUci.slice(0, 2), move.bestUci.slice(2, 4), 'rgba(74,222,128,0.9)']] : []) : [];

  const onMove = (from: string, to: string, promotion?: string) => {
    if (state !== 'try' && state !== 'wrong') return false;
    const c = new Chess(move.fenBefore);
    let m; try { m = c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    if (!m) return false;
    setFen(c.fen()); setLast([from, to]); setState('checking');
    const uci = m.from + m.to + (m.promotion ?? '');
    if (uci === move.uci) { setState('wrong'); setTries((t) => t + 1); setMsg(`${m.san} — זה המהלך ששיחקתם במשחק. חפשו משהו טוב יותר.`); return true; }
    if (uci === move.bestUci) { setState('right'); setMsg(`${m.san} — בדיוק! זה המהלך של Stockfish.`); return true; }
    const eng = getAnalysisEngine();
    Promise.all([eng.analyse(move.fenBefore, { depth: 14 }), c.isGameOver() ? Promise.resolve([] as EngineLine[]) : eng.analyse(c.fen(), { depth: 14 })]).then(([b, a]) => {
      const best = evalOf(b[0]);
      const mine = c.isCheckmate() ? 10000 : c.isDraw() ? 0 : -evalOf(a[0]);
      const loss = best - mine;
      if (loss <= 50) { setState('right'); setMsg(`${m!.san} — מצוין! Stockfish מאשר שזה טוב כמעט כמו ${move.bestSan} (הפרש ${(Math.max(0, loss) / 100).toFixed(2)}).`); }
      else { setState('wrong'); setTries((t) => t + 1); setMsg(`${m!.san} — ${loss < move.loss - 30 ? 'טוב יותר ממה ששיחקתם, אבל ' : ''}עדיין מפסיד כ־${(loss / 100).toFixed(1)} לעומת המהלך הטוב ביותר. נסו שוב.`); }
    }).catch(() => { setState('wrong'); setMsg('המנוע לא זמין לבדוק את המהלך.'); });
    return true;
  };
  const retry = () => { setFen(move.fenBefore); setLast(null); setState('try'); setMsg(''); };

  return (
    <div className="card p-4 pop-in">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-display text-lg font-semibold text-white">מצאו בעצמכם: מהלך <span dir="ltr">{Math.floor(move.ply / 2) + 1}{me === 'w' ? '.' : '...'}</span></div>
          <p className="text-sm text-ink-300">במשחק שיחקתם <b dir="ltr" className="font-mono text-red-300">{move.san}</b> ואיבדתם כ־{(move.loss / 100).toFixed(1)}. העמדה לפני המהלך — מה הייתם משחקים עכשיו?</p>
        </div>
        <Button size="sm" variant="ghost" onClick={onClose}>סגור</Button>
      </div>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_300px]">
        <Board id={'find-' + move.ply} fen={fen} orientation={orientation} lastMove={last} arrows={arrows} highlights={highlights} onMove={state === 'try' || state === 'wrong' ? onMove : undefined} />
        <div className="space-y-2 text-sm">
          {state === 'checking' && <Spinner label="Stockfish בודק…" />}
          {msg && <div className={clsx('flex gap-2 rounded-xl p-3', state === 'right' ? 'bg-jade-500/10 text-jade-100' : 'bg-red-500/10 text-red-100')}>{state === 'right' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}<span>{msg}</span></div>}
          {state === 'wrong' && <Button size="sm" variant="secondary" onClick={retry}>נסו שוב</Button>}
          {(state === 'try' || state === 'wrong') && (
            <div className="flex flex-wrap gap-2">
              {!hint && <Button size="sm" variant="secondary" onClick={() => setHint(true)}>רמז</Button>}
              {tries >= 1 && <Button size="sm" variant="ghost" icon={<Eye className="h-3.5 w-3.5" />} onClick={() => { setFen(move.fenBefore); setLast(null); setState('shown'); setMsg(''); }}>הראו את התשובה</Button>}
            </div>
          )}
          {hint && (state === 'try' || state === 'wrong') && <p className="rounded-lg bg-ink-850 p-2 text-ink-200">{move.tags.includes('missedMate') ? 'יש כאן מט כפוי — התחילו מהשחים.' : move.tags.includes('missedTactic') ? 'יש כאן מהלך כופה (שח או הכאה) שזוכה במשהו.' : hanging.length ? `שימו לב לכלים המסומנים בצהוב — הם בסכנה עכשיו.` : 'בדקו מה היריב מאיים, ומה המהלך שלכם השאיר לא מוגן.'}</p>}
          {(state === 'shown' || state === 'right') && move.bestSan && (
            <div className="rounded-xl bg-ink-850 p-3">
              <div className="text-ink-200">המהלך הטוב ביותר: <b dir="ltr" className="font-mono text-jade-300">{move.bestSan}</b></div>
              {move.bestLine.length > 1 && <div className="mt-1 text-xs text-ink-400">וריאציה: <span dir="ltr" className="font-mono">{move.bestLine.join(' ')}</span></div>}
              <p className="mt-2 text-xs text-ink-300">{move.explanation}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
