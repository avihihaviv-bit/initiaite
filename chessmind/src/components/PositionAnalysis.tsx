import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { FlipVertical2, Undo2, RotateCcw } from 'lucide-react';
import { Board, EvalBar } from './Board';
import { Button, Card, Notice, Spinner, Badge } from './ui';
import { CoachExplain } from './CoachExplain';
import { getAnalysisEngine, formatScore, whiteScore, type EngineLine } from '../lib/engine';
import { pvToSan, uciToSan, validateFen } from '../lib/chess-utils';

const ARROW_COLORS = ['rgba(74,222,128,0.9)', 'rgba(56,189,248,0.75)', 'rgba(250,204,21,0.7)'];

/** Live multi-line Stockfish analysis of a position; the user can also explore moves on the board. */
export function PositionAnalysis({ fen: rootFen, onReset }: { fen: string; onReset?: () => void }) {
  const [history, setHistory] = useState<string[]>([rootFen]);
  const fen = history[history.length - 1];
  const [lines, setLines] = useState<EngineLine[]>([]);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<'white' | 'black'>(rootFen.split(' ')[1] === 'b' ? 'black' : 'white');
  const [depth, setDepth] = useState(18);

  useEffect(() => { setHistory([rootFen]); }, [rootFen]);
  const chess = useMemo(() => new Chess(fen), [fen]);
  const turn = chess.turn();
  const check = useMemo(() => validateFen(fen), [fen]);

  useEffect(() => {
    if (chess.isGameOver() || !check.ok) { setLines([]); setDone(true); return; }
    let live = true;
    const eng = getAnalysisEngine();
    eng.stop();
    setLines([]); setDone(false); setError(null);
    eng.analyse(fen, { depth, multipv: 3, onUpdate: (l) => live && setLines(l) })
      .then((l) => { if (live) { setLines(l); setDone(true); } })
      .catch((e) => live && setError((e as Error).message));
    return () => { live = false; eng.stop(); };
  }, [fen, depth, chess, check.ok]);

  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen);
    try { c.move({ from, to, promotion: promotion ?? 'q' }); } catch { return false; }
    setHistory((h) => [...h, c.fen()]);
    return true;
  };

  const top = lines[0];
  const arrows = lines.slice(0, 3).map((l, i) => [l.move.slice(0, 2), l.move.slice(2, 4), ARROW_COLORS[i]] as [string, string, string]);
  const engineSummary = lines.map((l) => `${formatScore(l, turn)} ${pvToSan(fen, l.pv, 6).join(' ')}`).join(' | ');
  const status = chess.isCheckmate() ? `Checkmate — ${turn === 'w' ? 'Black' : 'White'} wins.` : chess.isStalemate() ? 'Stalemate — draw.' : chess.isDraw() ? 'Draw.' : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div>
        <div className="flex gap-2">
          <EvalBar score={top ? whiteScore(top, turn) : null} label={top ? formatScore(top, turn) : undefined} orientation={orientation} />
          <Board fen={fen} orientation={orientation} onMove={onMove} arrows={arrows} className="min-w-0 flex-1" id="analysis-board" />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
          <Button size="sm" variant="secondary" icon={<Undo2 className="h-3.5 w-3.5" />} disabled={history.length < 2} onClick={() => setHistory((h) => h.slice(0, -1))}>Undo</Button>
          <Button size="sm" variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} disabled={history.length < 2} onClick={() => setHistory([rootFen])}>Back to position</Button>
          <Button size="sm" variant="ghost" icon={<FlipVertical2 className="h-3.5 w-3.5" />} onClick={() => setOrientation((o) => (o === 'white' ? 'black' : 'white'))}>Flip</Button>
          {onReset && <Button size="sm" variant="ghost" onClick={onReset}>New position</Button>}
        </div>
        <p className="mt-2 text-center text-xs text-ink-400">Play moves on the board to explore; the engine re-analyses each position.</p>
      </div>
      <div className="space-y-4">
        <Card>
          <div className="flex items-center justify-between">
            <div className="h-display text-white">Engine lines</div>
            <div className="flex items-center gap-2">
              {!done && !error && <Spinner />}
              <Badge tone={done ? 'green' : 'neutral'}>depth {top?.depth ?? 0}/{depth}</Badge>
            </div>
          </div>
          <div className="mt-1 text-xs text-ink-400">{turn === 'w' ? 'White' : 'Black'} to move · Stockfish 18 in your browser</div>
          {!check.ok && <Notice tone="error" className="mt-3" title="Invalid position">{check.errors.join(' ')}</Notice>}
          {status && <Notice tone="info" className="mt-3">{status}</Notice>}
          {error && <Notice tone="error" className="mt-3" title="Engine error">{error}</Notice>}
          <div className="mt-3 space-y-2">
            {lines.map((l, i) => (
              <div key={l.multipv} className="rounded-xl bg-ink-850 p-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: ARROW_COLORS[i] }} />
                  <span className="font-mono text-sm font-semibold text-white">{formatScore(l, turn)}</span>
                  <span className="text-sm font-semibold text-jade-300">{uciToSan(fen, l.move)}</span>
                </div>
                <div className="mt-1 font-mono text-xs leading-relaxed text-ink-300">{pvToSan(fen, l.pv, 10).join(' ')}</div>
              </div>
            ))}
            {!lines.length && !status && check.ok && !error && <div className="py-4"><Spinner label="Starting engine…" /></div>}
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-300">
            Depth
            {[12, 18, 22].map((d) => <button key={d} onClick={() => setDepth(d)} className={`rounded-md px-2 py-1 ${depth === d ? 'bg-ink-700 text-white' : 'hover:bg-ink-800'}`}>{d}</button>)}
          </div>
        </Card>
        {top && done && (
          <Card>
            <div className="h-display mb-2 text-white">What the engine sees</div>
            <p className="text-sm text-ink-200">Best move: <b className="text-jade-300">{uciToSan(fen, top.move)}</b>. {top.mate !== null ? (top.mate > 0 ? `${turn === 'w' ? 'White' : 'Black'} has a forced mate in ${top.mate}.` : `${turn === 'w' ? 'Black' : 'White'} has a forced mate in ${Math.abs(top.mate)}.`) : `Evaluation ${formatScore(top, turn)} (positive favours White).`}
              {lines[1] && top.cp !== null && lines[1].cp !== null && Math.abs(top.cp - lines[1].cp) >= 150 ? ' This is close to an only move — the alternatives are much worse.' : ''}</p>
            <div className="mt-3"><CoachExplain fen={fen} engine={engineSummary} question="Explain this position for me: what are the key ideas, why is the engine's top move strong, and what plan should each side follow?" /></div>
          </Card>
        )}
      </div>
    </div>
  );
}
