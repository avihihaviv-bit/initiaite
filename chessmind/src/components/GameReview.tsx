import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FlipVertical2, Target } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine, ResponsiveContainer } from 'recharts';
import { Chess } from 'chess.js';
import { Board, EvalBar } from './Board';
import { Button, Card, Notice, Progress, Badge } from './ui';
import { CoachExplain } from './CoachExplain';
import { reviewGame, CLASS_STYLE, type GameReview, type ReviewedMove } from '../lib/review';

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

  if (error) return <Notice tone="error" title="Review failed">{error}</Notice>;
  if (!review) {
    const pct = (progress.done / progress.total) * 100;
    return (
      <Card>
        <div className="flex items-center justify-between text-sm"><span className="text-ink-200">Stockfish is analysing every position (depth {depth})…</span><span className="tabular-nums text-ink-300">{progress.done}/{progress.total}</span></div>
        <Progress className="mt-3" value={pct} />
        <p className="mt-2 text-xs text-ink-400">This runs entirely in your browser. Longer games take a little longer.</p>
      </Card>
    );
  }

  const arrows: [string, string, string?][] = [];
  if (current && current.bestUci && current.bestUci !== current.uci && ['inaccuracy', 'mistake', 'blunder'].includes(current.classification)) {
    arrows.push([current.bestUci.slice(0, 2), current.bestUci.slice(2, 4), 'rgba(74,222,128,0.9)']);
  }
  const evalNow = current ? current.evalAfter : review.moves[0]?.evalBefore ?? 0;
  const chartData = [{ ply: 0, label: 'Start', v: Math.max(-1000, Math.min(1000, review.moves[0]?.evalBefore ?? 0)) }, ...review.moves.map((m, i) => ({ ply: i + 1, label: `${Math.floor(i / 2) + 1}${m.color === 'w' ? '.' : '...'} ${m.san}`, v: Math.max(-1000, Math.min(1000, m.evalAfter)) }))];
  const keyMoments = review.moves.filter((m) => m.classification === 'blunder' || m.classification === 'mistake' || m.tags.includes('missedMate'));

  const top3 = userColor ? review.moves.filter((m) => m.color === userColor && m.loss >= 60).sort((a, b) => b.loss - a.loss).slice(0, 3) : [];

  return (
    <div className="space-y-5">
      {userColor && (
        <div dir="rtl" className="card p-4">
          <div className="font-display text-lg font-semibold text-white">3 הטעויות הגדולות שלכם</div>
          {top3.length === 0 ? <p className="mt-1 text-sm text-jade-200">Stockfish לא מצא אצלכם אף טעות משמעותית (הפסד של יותר מ־0.6) — יפה מאוד!</p> : (
            <ol className="mt-2 grid gap-2 sm:grid-cols-3">
              {top3.map((m, k) => (
                <li key={m.ply}>
                  <button onClick={() => setPly(m.ply)} className={clsx('lift w-full rounded-xl border p-3 text-right text-sm', ply === m.ply ? 'border-jade-500 bg-jade-500/10' : 'border-ink-700 bg-ink-850')}>
                    <div className="flex items-center justify-between"><span className="font-bold text-white">#{k + 1}</span><span style={{ color: CLASS_STYLE[m.classification].color }} className="text-xs font-semibold">-{(m.loss / 100).toFixed(1)}</span></div>
                    <div className="mt-1 text-ink-200">שיחקתם <b dir="ltr" className="font-mono text-red-300">{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '...'}{m.san}</b></div>
                    {m.bestSan && <div className="text-ink-300">עדיף: <b dir="ltr" className="font-mono text-jade-300">{m.bestSan}</b></div>}
                    {m.tags.includes('hangsPiece') && <div className="mt-1 text-[11px] text-orange-300">השאיר כלי תלוי</div>}
                    {m.tags.includes('missedMate') && <div className="mt-1 text-[11px] text-orange-300">פספס מט</div>}
                    {m.tags.includes('missedTactic') && <div className="mt-1 text-[11px] text-orange-300">פספס טקטיקה</div>}
                  </button>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-2 text-[11px] text-ink-500">לחצו על טעות כדי לראות אותה על הלוח, עם חץ ירוק למהלך הטוב יותר.</p>
        </div>
      )}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div>
          <div className="flex gap-2">
            <EvalBar score={evalNow} label={fmt(evalNow)} orientation={orientation} className="h-auto" />
            <Board fen={fen} orientation={orientation} arrows={arrows} lastMove={current ? [current.uci.slice(0, 2), current.uci.slice(2, 4)] : null} className="min-w-0 flex-1" id="review-board" />
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5">
            <Button size="sm" variant="secondary" aria-label="First move" onClick={() => setPly(-1)}><ChevronsLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="Previous move" onClick={() => setPly((p) => Math.max(-1, p - 1))}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="Next move" onClick={() => setPly((p) => Math.min(review.moves.length - 1, p + 1))}><ChevronRight className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" aria-label="Last move" onClick={() => setPly(review.moves.length - 1)}><ChevronsRight className="h-4 w-4" /></Button>
            <Button size="sm" variant="ghost" aria-label="Flip board" onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}><FlipVertical2 className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="space-y-4">
          <Card>
            <div className="grid grid-cols-2 gap-3">
              {(['w', 'b'] as const).map((side) => (
                <div key={side} className="rounded-xl bg-ink-850 p-3">
                  <div className="label">{side === 'w' ? 'White' : 'Black'} accuracy</div>
                  <div className="mt-1 font-display text-2xl font-semibold text-white tabular-nums">{review.accuracy[side]}%</div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[11px]">
                    {(['blunder', 'mistake', 'inaccuracy'] as const).map((c) => <span key={c} style={{ color: CLASS_STYLE[c].color }}>{review.counts[side][c]} {CLASS_STYLE[c].symbol}</span>)}
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-ink-400">Engine: Stockfish 18 (in-browser), depth {review.depth}. Accuracy uses win-probability loss per move.</p>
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
                          <span>{m.san}</span>
                          {['inaccuracy', 'mistake', 'blunder', 'best'].includes(m.classification) && <span className="text-[11px] font-bold" style={{ color: st.color }}>{st.symbol}</span>}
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
                <span className="text-sm text-ink-300">{Math.floor(current.ply / 2) + 1}{current.color === 'w' ? '.' : '...'} {current.san}</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-ink-100">{current.explanation}</p>
              {current.bestSan && current.bestUci !== current.uci && <p className="mt-2 text-xs text-ink-300">Engine line: <span className="font-mono text-jade-300">{current.bestLine.join(' ')}</span></p>}
            </Card>
          ) : <Notice tone="info">Select a move (or use ← →) to see the engine's verdict and the better alternative, drawn as a green arrow.</Notice>}
        </div>
      </div>

      <Card>
        <div className="mb-2 flex items-center justify-between"><div className="h-display text-white">Evaluation graph</div><span className="text-xs text-ink-400">White's advantage above the line</span></div>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} onClick={(e) => { const p = (e as { activeLabel?: number } | null)?.activeLabel; if (typeof p === 'number') setPly(p - 1); }}>
              <defs><linearGradient id="evalFill" x1="0" y1="0" x2="0" y2="1"><stop offset="50%" stopColor="#e3e8e7" stopOpacity={0.7} /><stop offset="50%" stopColor="#e3e8e7" stopOpacity={0.05} /></linearGradient></defs>
              <XAxis dataKey="ply" hide />
              <YAxis domain={[-1000, 1000]} hide />
              <ReferenceLine y={0} stroke="#3a4648" />
              {ply >= 0 && <ReferenceLine x={ply + 1} stroke="#4ade80" />}
              <Tooltip contentStyle={{ background: '#0d1112', border: '1px solid #2a3436', borderRadius: 10, fontSize: 12 }} labelFormatter={(_, p) => (p?.[0]?.payload?.label as string) ?? ''} formatter={(v: number) => [fmt(v), 'Eval']} />
              <Area type="monotone" dataKey="v" stroke="#4ade80" strokeWidth={1.5} fill="url(#evalFill)" baseValue={0} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        <Card>
          <div className="h-display mb-3 flex items-center gap-2 text-white"><Target className="h-4 w-4 text-jade-400" />Key moments</div>
          {keyMoments.length ? (
            <ul className="space-y-2">
              {keyMoments.slice(0, 8).map((m) => (
                <li key={m.ply}><button onClick={() => setPly(m.ply)} className="w-full rounded-lg bg-ink-850 p-2.5 text-right text-sm hover:bg-ink-800">
                  <span className="font-semibold" style={{ color: CLASS_STYLE[m.classification].color }}>{Math.floor(m.ply / 2) + 1}{m.color === 'w' ? '.' : '...'} {m.san} {CLASS_STYLE[m.classification].symbol}</span>
                  <span className="text-ink-300"> — better was {m.bestSan}{m.tags.includes('missedMate') ? ' (forced mate)' : ''}</span>
                </button></li>
              ))}
            </ul>
          ) : <p className="text-sm text-ink-300">No mistakes or blunders at this depth.</p>}
        </Card>
        <Card>
          <div className="h-display mb-3 text-white">How to improve</div>
          <ul className="space-y-2 text-sm text-ink-200">{review.improvements.map((t) => <li key={t} className="flex gap-2"><span className="text-jade-400">•</span>{t}</li>)}</ul>
          <div className="mt-3 space-y-1 text-xs text-ink-400">{review.summary.map((t) => <div key={t}>{t}</div>)}</div>
        </Card>
      </div>
      {current && (
        <Card>
          <div className="h-display mb-3 text-white">Ask the coach about this moment</div>
          <CoachExplain fen={current.fenBefore}
            engine={`Move played: ${current.san} (${CLASS_STYLE[current.classification].label}). Engine best: ${current.bestSan ?? 'n/a'}; line ${current.bestLine.join(' ')}. Eval before ${fmt(current.evalBefore)}, after ${fmt(current.evalAfter)} (White POV, Stockfish depth ${review.depth}).`}
            question={`Why is ${current.san} classified as ${CLASS_STYLE[current.classification].label.toLowerCase()} here, and what is the idea behind ${current.bestSan ?? 'the best move'}?`} />
        </Card>
      )}
    </div>
  );
}
