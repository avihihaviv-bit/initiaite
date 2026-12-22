import { useMemo, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import clsx from 'clsx';
import { FlipVertical2, Eraser, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from './ui';
import { BOARD_THEMES } from './Board';
import { useProgress } from '../store/progress';
import { buildFen, validateFen } from '../lib/chess-utils';

type PieceCode = 'wK' | 'wQ' | 'wR' | 'wB' | 'wN' | 'wP' | 'bK' | 'bQ' | 'bR' | 'bB' | 'bN' | 'bP';
const PIECES: PieceCode[] = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
const GLYPH: Record<PieceCode, string> = { wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙', bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟' };
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

function placementToObj(placement: string): Record<string, PieceCode> {
  const obj: Record<string, PieceCode> = {};
  placement.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { f += +ch; continue; }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      obj['abcdefgh'[f] + (8 - r)] = (color + ch.toUpperCase()) as PieceCode;
      f++;
    }
  });
  return obj;
}
function objToPlacement(obj: Record<string, PieceCode>): string {
  const rows: string[] = [];
  for (let r = 8; r >= 1; r--) {
    let row = ''; let empty = 0;
    for (const f of 'abcdefgh') {
      const p = obj[f + r];
      if (!p) { empty++; continue; }
      if (empty) { row += empty; empty = 0; }
      row += p[0] === 'w' ? p[1] : p[1].toLowerCase();
    }
    rows.push(row + (empty ? empty : ''));
  }
  return rows.join('/');
}

/** Board editor used to set up or correct a position (e.g. after image recognition). */
export function BoardEditor({ initialPlacement = START, initialTurn = 'w', uncertain = [], onConfirm, confirmLabel = 'Analyse position' }: {
  initialPlacement?: string; initialTurn?: 'w' | 'b' | 'unknown'; uncertain?: string[]; onConfirm: (fen: string) => void; confirmLabel?: string;
}) {
  const theme = useProgress((s) => s.profile.boardTheme);
  const [pos, setPos] = useState(() => placementToObj(initialPlacement));
  const [turn, setTurn] = useState<'w' | 'b' | 'unknown'>(initialTurn);
  const [tool, setTool] = useState<PieceCode | 'erase'>('wP');
  const [flipped, setFlipped] = useState(false);
  const [unsure, setUnsure] = useState(new Set(uncertain));
  const placement = objToPlacement(pos);
  const fen = buildFen(placement, turn === 'unknown' ? 'w' : turn);
  const check = useMemo(() => validateFen(fen), [fen]);
  const colors = BOARD_THEMES[theme] ?? BOARD_THEMES.green;

  const styles: Record<string, React.CSSProperties> = {};
  for (const sq of unsure) styles[sq] = { boxShadow: 'inset 0 0 0 3px rgba(250,204,21,.95)', background: 'rgba(250,204,21,.18)' };

  const place = (sq: string) => {
    setPos((p) => {
      const n = { ...p };
      if (tool === 'erase' || n[sq] === tool) delete n[sq]; else n[sq] = tool;
      return n;
    });
    setUnsure((u) => { const n = new Set(u); n.delete(sq); return n; });
  };

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
      <div className="mx-auto w-full max-w-[560px]">
        <Chessboard id="editor" position={pos} boardOrientation={flipped ? 'black' : 'white'} arePiecesDraggable
          onPieceDrop={(from, to) => { setPos((p) => { const n = { ...p }; const pc = n[from]; delete n[from]; if (pc) n[to] = pc; return n; }); setUnsure((u) => { const n = new Set(u); n.delete(to); n.delete(from); return n; }); return true; }}
          onPieceDropOffBoard={(sq) => setPos((p) => { const n = { ...p }; delete n[sq]; return n; })} dropOffBoardAction="trash"
          onSquareClick={(sq) => place(sq)}
          customSquareStyles={styles} customDarkSquareStyle={{ backgroundColor: colors.dark }} customLightSquareStyle={{ backgroundColor: colors.light }}
          customBoardStyle={{ borderRadius: '12px' }} animationDuration={120} />
        <p className="mt-2 text-xs text-ink-400">Click a square to place the selected piece (click again to remove). Drag pieces to move them, or drag off the board to delete.</p>
      </div>
      <div className="space-y-4">
        <div>
          <div className="label mb-2">Pieces</div>
          <div className="grid grid-cols-6 gap-1.5">
            {PIECES.map((p) => (
              <button key={p} onClick={() => setTool(p)} aria-label={p} className={clsx('grid aspect-square place-items-center rounded-lg border text-2xl transition', tool === p ? 'border-jade-500 bg-jade-500/15' : 'border-ink-600 bg-ink-850 hover:border-ink-500', p[0] === 'w' ? 'text-white' : 'text-ink-950 [text-shadow:0_0_1px_#fff,0_0_1px_#fff]')}>{GLYPH[p]}</button>
            ))}
          </div>
          <button onClick={() => setTool('erase')} className={clsx('mt-1.5 flex w-full items-center justify-center gap-2 rounded-lg border py-2 text-sm', tool === 'erase' ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300 hover:border-ink-500')}><Eraser className="h-4 w-4" />Eraser</button>
        </div>
        <div>
          <div className="label mb-2">Side to move</div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['w', 'b'] as const).map((t) => <button key={t} onClick={() => setTurn(t)} className={clsx('rounded-lg border py-2 text-sm', turn === t ? 'border-jade-500 bg-jade-500/15 text-white' : 'border-ink-600 text-ink-300')}>{t === 'w' ? 'White' : 'Black'}</button>)}
          </div>
          {turn === 'unknown' && <p className="mt-1.5 text-xs text-yellow-300">The image did not show whose turn it is — please choose.</p>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" icon={<FlipVertical2 className="h-3.5 w-3.5" />} onClick={() => setFlipped((f) => !f)}>Flip</Button>
          <Button size="sm" variant="secondary" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setPos(placementToObj(START))}>Start</Button>
          <Button size="sm" variant="secondary" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setPos({})}>Clear</Button>
        </div>
        {unsure.size > 0 && <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-3 text-xs text-yellow-100">Recognition was unsure about {unsure.size} square{unsure.size > 1 ? 's' : ''} (outlined in yellow): {[...unsure].join(', ')}. Check them against your photo; fixing a square clears its outline.</div>}
        {check.errors.length > 0 && <ul className="space-y-1 rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-xs text-red-200">{check.errors.map((e) => <li key={e}>• {e}</li>)}</ul>}
        {check.warnings.map((w) => <div key={w} className="text-xs text-yellow-300">{w}</div>)}
        <div className="break-all rounded-lg bg-ink-850 p-2 font-mono text-[10px] text-ink-300">{fen}</div>
        <Button className="w-full" disabled={!check.ok || turn === 'unknown'} onClick={() => onConfirm(fen)}>{confirmLabel}</Button>
      </div>
    </div>
  );
}
