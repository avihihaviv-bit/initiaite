import { useMemo, useState, useEffect } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import { useProgress } from '../store/progress';

export type BoardArrow = [string, string, string?];

export const BOARD_THEMES = {
  jade: { light: '#dfe7d3', dark: '#5b8a66' },
  classic: { light: '#f0d9b5', dark: '#b58863' },
  slate: { light: '#cfd6db', dark: '#5f7584' },
};

interface Props {
  fen: string;
  orientation?: 'white' | 'black';
  /** Return true if the move was accepted. Omit to make the board read-only. */
  onMove?: (from: string, to: string, promotion?: string) => boolean;
  arrows?: BoardArrow[];
  highlights?: Record<string, string>; // square → css colour
  lastMove?: [string, string] | null;
  id?: string;
  allowMoves?: boolean;
  className?: string;
}

/** Interactive board: drag-and-drop or click-to-move, legal-move hints, promotion dialog, arrows. */
export function Board({ fen, orientation = 'white', onMove, arrows = [], highlights = {}, lastMove, id = 'board', allowMoves = true, className }: Props) {
  const theme = useProgress((s) => s.profile.boardTheme);
  const showCoords = useProgress((s) => s.profile.showCoordinates);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [fen]);

  const chess = useMemo(() => {
    try { return new Chess(fen); } catch { return null; }
  }, [fen]);
  const interactive = Boolean(onMove && allowMoves && chess && !chess.isGameOver());

  const targets = useMemo(() => {
    if (!chess || !selected) return [] as { to: string; capture: boolean }[];
    return chess.moves({ square: selected as Square, verbose: true }).map((m) => ({ to: m.to, capture: Boolean(m.captured) }));
  }, [chess, selected]);

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) for (const sq of lastMove) squareStyles[sq] = { background: 'rgba(250, 204, 21, 0.32)' };
  for (const [sq, col] of Object.entries(highlights)) squareStyles[sq] = { ...squareStyles[sq], background: col };
  if (chess?.inCheck()) {
    const king = chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn());
    if (king) squareStyles[king.square] = { ...squareStyles[king.square], background: 'radial-gradient(circle, rgba(239,68,68,.85) 0%, rgba(239,68,68,.35) 45%, transparent 70%)' };
  }
  if (selected) squareStyles[selected] = { ...squareStyles[selected], background: 'rgba(74, 222, 128, 0.45)' };
  for (const t of targets) {
    squareStyles[t.to] = {
      ...squareStyles[t.to],
      background: t.capture
        ? 'radial-gradient(circle, transparent 58%, rgba(15,23,20,.45) 60%)'
        : 'radial-gradient(circle, rgba(15,23,20,.38) 22%, transparent 24%)',
      cursor: 'pointer',
    };
  }

  const isPromotion = (from: string, to: string) => {
    const p = chess?.get(from as Square);
    return p?.type === 'p' && ((p.color === 'w' && to[1] === '8') || (p.color === 'b' && to[1] === '1'));
  };

  const tryMove = (from: string, to: string, promo?: string) => {
    if (!interactive || !onMove) return false;
    const ok = onMove(from, to, promo);
    setSelected(null);
    return ok;
  };

  const onSquareClick = (sq: Square) => {
    if (!interactive || !chess) return;
    if (selected && targets.some((t) => t.to === sq)) {
      tryMove(selected, sq, isPromotion(selected, sq) ? 'q' : undefined);
      return;
    }
    const p = chess.get(sq);
    setSelected(p && p.color === chess.turn() ? (selected === sq ? null : sq) : null);
  };

  const colors = BOARD_THEMES[theme] ?? BOARD_THEMES.jade;
  return (
    <div className={className} style={{ touchAction: 'none' }}>
      <Chessboard
        id={id}
        position={fen}
        boardOrientation={orientation}
        arePiecesDraggable={interactive}
        isDraggablePiece={({ piece }) => interactive && chess !== null && piece[0] === chess.turn()}
        onPieceDragBegin={(_p, sq) => setSelected(sq)}
        onPieceDrop={(from, to, piece) => {
          if (isPromotion(from, to)) return tryMove(from, to, piece[1]?.toLowerCase() === 'p' ? 'q' : piece[1].toLowerCase());
          return tryMove(from, to);
        }}
        onPromotionPieceSelect={(piece, from, to) => {
          if (!piece || !from || !to) return false;
          return tryMove(from, to, piece[1].toLowerCase());
        }}
        onSquareClick={onSquareClick}
        customArrows={arrows.map(([a, b, c]) => [a as Square, b as Square, c ?? 'rgba(74,222,128,0.85)'])}
        customSquareStyles={squareStyles}
        customDarkSquareStyle={{ backgroundColor: colors.dark }}
        customLightSquareStyle={{ backgroundColor: colors.light }}
        customBoardStyle={{ borderRadius: '12px', boxShadow: '0 20px 60px -20px rgba(0,0,0,.7), 0 0 0 1px rgba(255,255,255,.04)' }}
        showBoardNotation={showCoords}
        animationDuration={180}
        areArrowsAllowed
      />
    </div>
  );
}

/** Vertical evaluation bar; score is White POV in centipawns (mate ≈ ±10000). */
export function EvalBar({ score, label, orientation = 'white', className }: { score: number | null; label?: string; orientation?: 'white' | 'black'; className?: string }) {
  const s = score ?? 0;
  const pct = Math.abs(s) >= 9000 ? (s > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * s)) - 1);
  const whiteAtBottom = orientation === 'white';
  const labelAtWhiteEnd = s >= 0;
  const labelBottom = labelAtWhiteEnd === whiteAtBottom;
  return (
    <div className={`relative w-4 overflow-hidden rounded-full bg-ink-700 ring-1 ring-ink-600 ${className ?? ''}`} title={label ? `Evaluation ${label}` : 'Evaluation'}>
      <div className={`absolute inset-x-0 ${whiteAtBottom ? 'bottom-0' : 'top-0'} bg-ink-100 transition-[height] duration-500 ease-out`} style={{ height: `${pct}%` }} />
      {label && <div className={`absolute inset-x-0 ${labelBottom ? 'bottom-1' : 'top-1'} ${labelAtWhiteEnd ? 'text-ink-900' : 'text-ink-100'} text-center text-[8px] font-bold leading-none`}>{label.replace('+', '')}</div>}
    </div>
  );
}
