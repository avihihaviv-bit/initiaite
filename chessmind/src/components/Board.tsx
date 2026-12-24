import { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { Chessboard } from 'react-chessboard';
import { Chess, type Square } from 'chess.js';
import clsx from 'clsx';
import { useProgress } from '../store/progress';
import { playSound, unlockAudio } from '../lib/sound';
import { MoveAnimator, detectMove, motionAllowed, type MoveAnim } from './MoveAnimator';
import { BoardTools, startResize, useBoardFlip } from './BoardFrame';

export type BoardArrow = [string, string, string?];

export const BOARD_THEMES = {
  green: { light: '#ebecd0', dark: '#739552', lastLight: '#f5f682', lastDark: '#b9ca43' },
  jade: { light: '#e4ead8', dark: '#6b9a74', lastLight: '#f3f0a6', lastDark: '#b9c86a' },
  classic: { light: '#f0d9b5', dark: '#b58863', lastLight: '#f6eb8f', lastDark: '#d9c35a' },
  slate: { light: '#d7dde2', dark: '#6b8291', lastLight: '#dfe9a8', lastDark: '#9fb27a' },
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
  /** Fit the board to the viewport height on large screens (default true). */
  fit?: boolean;
  /** Play move sounds when the position changes (default true; respects the user's setting). */
  sounds?: boolean;
  /** A small animated badge on a square, e.g. ✓ after a correct puzzle move. */
  badge?: { square: string; kind: BadgeKind } | null;
  /** Called for every square tap/click (works even when moves are disabled), e.g. for drills. */
  onSquareTap?: (square: string) => void;
  /** Force board coordinates on/off (e.g. hidden in the coordinates trainer). */
  coords?: boolean;
  /** Show the flip/size/focus row under a standalone board (default: when `fit`). */
  tools?: boolean;
}

export type BadgeKind = 'correct' | 'wrong' | 'best' | 'blunder' | 'mistake' | 'inaccuracy' | 'good' | 'brilliant' | 'great' | 'excellent' | 'book' | 'miss';

/** Count squares that differ between two FEN placements (≤4 ⇒ a single move incl. castling / en passant). */
function placementDiff(a: string, b: string) {
  const expand = (f: string) => f.split(' ')[0].replace(/\d/g, (d) => '.'.repeat(+d)).replace(/\//g, '');
  const x = expand(a), y = expand(b);
  let n = 0;
  for (let i = 0; i < 64; i++) if (x[i] !== y[i]) n++;
  return n;
}
export const PIECE_SETS = { staunty: 'Staunty', chessnut: 'Chessnut', classic: 'Classic' } as const;
export type PieceSet = keyof typeof PIECE_SETS;
const PIECE_CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'] as const;
const pieceCache: Partial<Record<PieceSet, Record<string, (a: { squareWidth: number }) => JSX.Element>>> = {};
/** Image-based piece renderers for react-chessboard. Files live in public/pieces/<set>/ (see README for licences). */
const pieceSrc = (set: PieceSet, code: string) => new URL(`pieces/${set}/${code}.svg`, document.baseURI).href;
function piecesFor(set: PieceSet) {
  if (set === 'classic') return undefined;
  if (!pieceCache[set]) {
    const out: Record<string, (a: { squareWidth: number }) => JSX.Element> = {};
    for (const code of PIECE_CODES) {
      const src = new URL(`pieces/${set}/${code}.svg`, document.baseURI).href;
      if (typeof Image !== 'undefined') { const im = new Image(); im.src = src; } // preload
      out[code] = ({ squareWidth }) => <img src={src} alt="" draggable={false} style={{ width: squareWidth, height: squareWidth, display: 'block', filter: 'drop-shadow(0 2px 1px rgba(0,0,0,.25))' }} />;
    }
    pieceCache[set] = out;
  }
  return pieceCache[set];
}
const pieceCount = (fen: string) => fen.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;

/**
 * Interactive board: drag-and-drop or click-to-move, legal-move dots, promotion picker (drag and click),
 * check and last-move highlights, right-click square marks, red flash on rejected moves and move sounds.
 */
export function Board({ fen, orientation: baseOrientation = 'white', tools, onMove, arrows = [], highlights = {}, lastMove, id = 'board', allowMoves = true, className, fit = true, sounds = true, badge, onSquareTap, coords }: Props) {
  const flipCtx = useBoardFlip();
  const [selfFlip, setSelfFlip] = useState(false);
  const flipped = flipCtx ? flipCtx.flipped : selfFlip;
  const orientation: 'white' | 'black' = flipped ? (baseOrientation === 'white' ? 'black' : 'white') : baseOrientation;
  const showTools = (tools ?? fit) && !flipCtx;
  const theme = useProgress((s) => s.profile.boardTheme);
  const showCoords = useProgress((s) => s.profile.showCoordinates);
  const soundOn = useProgress((s) => s.profile.sound !== false);
  const pieceSet = useProgress((s) => s.profile.pieceSet ?? 'staunty');
  const [anim, setAnim] = useState<MoveAnim | null>(null);
  const animId = useRef(0);
  const droppedByHand = useRef(false);
  const imageSet = pieceSet !== 'classic';
  const hiddenKey = anim ? anim.movers.map((m) => m.to).join(',') : '';
  const customPieces = useMemo(() => {
    const base = piecesFor(pieceSet);
    if (!base || !hiddenKey) return base;
    // While a move is animating, the real piece on its destination square stays invisible.
    const hidden = new Set(hiddenKey.split(','));
    const out: Record<string, (a: { squareWidth: number; square?: string }) => JSX.Element> = {};
    for (const [code, fn] of Object.entries(base)) out[code] = (a) => (a.square && hidden.has(a.square) ? <div style={{ width: a.squareWidth, height: a.squareWidth }} /> : fn(a));
    return out;
  }, [pieceSet, hiddenKey]);
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [marks, setMarks] = useState<Set<string>>(new Set());
  const [userArrows, setUserArrows] = useState<[string, string][]>([]);
  const rightStart = useRef<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const prevFen = useRef(fen);
  const flashTimer = useRef<number>();

  const chess = useMemo(() => {
    try { return new Chess(fen); } catch { return null; }
  }, [fen]);
  const interactive = Boolean(onMove && allowMoves && chess && !chess.isGameOver());

  // Reset transient UI when the position changes, and play a sound for single moves.
  useEffect(() => {
    setSelected(null); setPromo(null); setMarks(new Set()); setUserArrows([]);
    const before = prevFen.current;
    prevFen.current = fen;
    const byHand = droppedByHand.current; droppedByHand.current = false;
    if (imageSet && before !== fen && !byHand && motionAllowed()) setAnim(detectMove(before, fen, ++animId.current));
    else setAnim(null);
    if (!sounds || !soundOn || before === fen) return;
    const diff = placementDiff(before, fen);
    if (diff === 0 || diff > 4) return;
    if (chess?.isGameOver()) playSound(chess.isCheckmate() ? 'end' : 'move');
    else if (chess?.inCheck()) playSound('check');
    else playSound(pieceCount(fen) < pieceCount(before) ? 'capture' : 'move');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, chess, sounds, soundOn]);
  useEffect(() => () => window.clearTimeout(flashTimer.current), []);

  const targets = useMemo(() => {
    if (!chess || !selected) return [] as { to: string; capture: boolean }[];
    return chess.moves({ square: selected as Square, verbose: true }).map((m) => ({ to: m.to, capture: Boolean(m.captured) }));
  }, [chess, selected]);

  const colors = BOARD_THEMES[theme] ?? BOARD_THEMES.green;
  const isDark = (sq: string) => ('abcdefgh'.indexOf(sq[0]) + Number(sq[1])) % 2 === 1;

  const squareStyles: Record<string, React.CSSProperties> = {};
  const add = (sq: string, st: React.CSSProperties) => { squareStyles[sq] = { ...squareStyles[sq], ...st }; };
  if (lastMove) for (const sq of lastMove) add(sq, { background: isDark(sq) ? colors.lastDark : colors.lastLight });
  for (const [sq, col] of Object.entries(highlights)) add(sq, { background: col });
  if (chess?.inCheck()) {
    const king = chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn());
    if (king) add(king.square, { background: 'radial-gradient(circle, rgba(239,68,68,.95) 0%, rgba(239,68,68,.45) 45%, transparent 72%)' });
  }
  if (selected) add(selected, { background: 'rgba(74, 222, 128, 0.5)' });
  for (const t of targets) {
    const hovered = hover === t.to;
    add(t.to, {
      background: hovered
        ? 'rgba(74, 222, 128, 0.35)'
        : t.capture
          ? 'radial-gradient(circle, transparent 56%, rgba(10,20,15,.42) 58%)'
          : 'radial-gradient(circle, rgba(10,20,15,.34) 21%, transparent 23%)',
      cursor: 'pointer',
    });
  }
  if (flash) add(flash, { background: 'rgba(239,68,68,.55)', transition: 'background .2s' });

  const squareAt = (x: number, y: number): string | null => {
    const r = wrapRef.current?.getBoundingClientRect();
    if (!r) return null;
    const size = r.width;
    const col = Math.floor(((x - r.left) / size) * 8);
    const row = Math.floor(((y - r.top) / size) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    return orientation === 'white' ? 'abcdefgh'[col] + (8 - row) : 'abcdefgh'[7 - col] + (row + 1);
  };

  const isPromotion = useCallback((from: string, to: string) => {
    const p = chess?.get(from as Square);
    return p?.type === 'p' && ((p.color === 'w' && to[1] === '8') || (p.color === 'b' && to[1] === '1'));
  }, [chess]);

  const reject = (sq: string) => {
    setFlash(sq);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 450);
    if (soundOn) playSound('illegal');
  };

  const tryMove = (from: string, to: string, promotion?: string) => {
    if (!interactive || !onMove) return false;
    const legal = chess?.moves({ square: from as Square, verbose: true }).some((m) => m.to === to);
    if (!legal) { reject(to); setSelected(null); return false; }
    const ok = onMove(from, to, promotion);
    setSelected(null); setPromo(null);
    if (!ok) reject(to);
    return ok;
  };

  const onSquareClick = (sq: Square) => {
    unlockAudio();
    onSquareTap?.(sq);
    if (marks.size || userArrows.length) { setMarks(new Set()); setUserArrows([]); }
    if (!interactive || !chess) return;
    if (selected && targets.some((t) => t.to === sq)) {
      if (isPromotion(selected, sq)) { setPromo({ from: selected, to: sq }); return; }
      tryMove(selected, sq);
      return;
    }
    const p = chess.get(sq);
    if (p && p.color === chess.turn()) setSelected(selected === sq ? null : sq);
    else { if (selected && sq !== selected) reject(sq); setSelected(null); }
  };

  return (
    <div className={clsx('mx-auto w-full', fit && 'board-fit', className)}>
    <div ref={wrapRef} dir="ltr" className="group/board relative w-full select-none" style={{ touchAction: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
      onMouseDownCapture={(e) => {
        if (e.button === 2) { rightStart.current = squareAt(e.clientX, e.clientY); return; }
        if (e.button === 0 && (marks.size || userArrows.length)) { setMarks(new Set()); setUserArrows([]); }
      }}
      onMouseUpCapture={(e) => {
        if (e.button !== 2 || !rightStart.current) return;
        const from = rightStart.current; const to = squareAt(e.clientX, e.clientY);
        rightStart.current = null;
        if (!to) return;
        if (from === to) setMarks((m) => { const n = new Set(m); if (n.has(to)) n.delete(to); else n.add(to); return n; });
        else setUserArrows((a) => a.some(([x, y]) => x === from && y === to) ? a.filter(([x, y]) => !(x === from && y === to)) : [...a, [from, to]]);
      }}>
      <Chessboard
        id={id}
        position={fen}
        boardOrientation={orientation}
        arePiecesDraggable={interactive}
        isDraggablePiece={({ piece }) => interactive && chess !== null && piece[0] === chess.turn()}
        onPieceDragBegin={(_p, sq) => { unlockAudio(); setSelected(sq); }}
        onPieceDragEnd={() => setHover(null)}
        onDragOverSquare={(sq) => setHover(sq)}
        onPieceDrop={(from, to) => { droppedByHand.current = true; const ok = tryMove(from, to); if (!ok) droppedByHand.current = false; return ok; }}
        onPromotionCheck={(from, to) => isPromotion(from, to) && Boolean(chess?.moves({ square: from as Square, verbose: true }).some((m) => m.to === to))}
        onPromotionPieceSelect={(piece, from, to) => {
          const f = from ?? promo?.from;
          const t = to ?? promo?.to;
          setPromo(null);
          if (!piece || !f || !t) return false;
          return tryMove(f, t, piece[1].toLowerCase());
        }}
        showPromotionDialog={Boolean(promo)}
        promotionToSquare={promo?.to as Square | undefined}
        onSquareClick={onSquareClick}
        onMouseOverSquare={(sq) => selected && setHover(sq)}
        onMouseOutSquare={() => setHover(null)}
        customSquareStyles={squareStyles}
        customPieces={customPieces as never}
        customDarkSquareStyle={{ backgroundColor: colors.dark }}
        customLightSquareStyle={{ backgroundColor: colors.light }}
        customDropSquareStyle={{ boxShadow: 'inset 0 0 0 4px rgba(255,255,255,.75)' }}
        customBoardStyle={{ borderRadius: '6px', overflow: 'hidden', boxShadow: '0 20px 50px -20px rgba(0,0,0,.85)' }}
        customNotationStyle={{ fontSize: '12px', fontWeight: 700 }}
        showBoardNotation={coords ?? showCoords}
        animationDuration={imageSet ? 0 : 260}
        areArrowsAllowed={false}
        snapToCursor
      />
      {anim && imageSet && <MoveAnimator key={anim.id} anim={anim} orientation={orientation} src={(c) => pieceSrc(pieceSet, c)} onDone={() => setAnim((a) => (a && a.id === anim.id ? null : a))} />}
      <BoardOverlay orientation={orientation}
        arrows={[...arrows.map(([a, b, c]) => [a, b, c ?? 'rgba(74,222,128,0.85)'] as [string, string, string]), ...userArrows.map(([a, b]) => [a, b, USER_ARROW] as [string, string, string])]}
        marks={[...marks]} badge={badge} />
      <div role="separator" aria-label="שינוי גודל הלוח" title="גררו כדי לשנות את גודל הלוח"
        onPointerDown={(e) => startResize(e, (wrapRef.current?.closest('.board-fit') as HTMLElement | null) ?? wrapRef.current)}
        className="absolute -bottom-2 -right-2 z-20 hidden h-5 w-5 cursor-nwse-resize place-items-center rounded-md bg-ink-800/90 text-ink-300 opacity-0 shadow transition group-hover/board:opacity-100 [@media(pointer:fine)]:grid">
        <svg viewBox="0 0 10 10" className="h-2.5 w-2.5" aria-hidden="true"><path d="M9 3 3 9M9 6 6 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg>
      </div>
    </div>
    {showTools && <BoardTools onFlip={() => setSelfFlip((f) => !f)} className="mt-1" />}
    </div>
  );
}

const USER_ARROW = 'rgba(255,170,0,0.82)';
const BADGE: Record<BadgeKind, { bg: string; icon: string }> = {
  correct: { bg: '#22c55e', icon: '✓' }, best: { bg: '#22c55e', icon: '★' }, good: { bg: '#86efac', icon: '✓' },
  wrong: { bg: '#ef4444', icon: '✗' }, blunder: { bg: '#ef4444', icon: '??' }, mistake: { bg: '#fb923c', icon: '?' }, inaccuracy: { bg: '#f7c631', icon: '?!' },
  brilliant: { bg: '#1baca6', icon: '!!' }, great: { bg: '#5c8bb0', icon: '!' }, excellent: { bg: '#96bc4b', icon: '👍' }, book: { bg: '#a88865', icon: '📖' }, miss: { bg: '#ff7769', icon: '✗' },
};

/**
 * SVG layer above the board: arrows (knight moves are drawn as an L, like a knight's jump),
 * right-click circles and an animated result badge. Coordinates are in squares (viewBox 0..8).
 */
function BoardOverlay({ orientation, arrows, marks, badge }: { orientation: 'white' | 'black'; arrows: [string, string, string][]; marks: string[]; badge?: Props['badge'] }) {
  const pos = (sq: string) => {
    const f = 'abcdefgh'.indexOf(sq[0]); const r = Number(sq[1]) - 1;
    return orientation === 'white' ? { x: f + 0.5, y: 7 - r + 0.5 } : { x: 7 - f + 0.5, y: r + 0.5 };
  };
  const W = 0.2; // shaft width
  const HEAD_L = 0.42, HEAD_W = 0.5;
  const arrowShape = (from: string, to: string, color: string, i: number) => {
    const a = pos(from), b = pos(to);
    const dx = b.x - a.x, dy = b.y - a.y;
    const knight = (Math.abs(dx) === 1 && Math.abs(dy) === 2) || (Math.abs(dx) === 2 && Math.abs(dy) === 1);
    // Knight: long leg first, then the short leg — like the jump itself.
    const pts = knight ? (Math.abs(dy) > Math.abs(dx) ? [a, { x: a.x, y: b.y }, b] : [a, { x: b.x, y: a.y }, b]) : [a, b];
    const p = pts[pts.length - 2];
    const len = Math.hypot(b.x - p.x, b.y - p.y);
    const ux = (b.x - p.x) / len, uy = (b.y - p.y) / len;
    const tip = { x: b.x + ux * 0.1, y: b.y + uy * 0.1 }; // tip slightly past centre
    const base = { x: tip.x - ux * HEAD_L, y: tip.y - uy * HEAD_L };
    const start = { x: a.x + (pts[1].x - a.x) / (Math.hypot(pts[1].x - a.x, pts[1].y - a.y) || 1) * 0.15, y: a.y + (pts[1].y - a.y) / (Math.hypot(pts[1].x - a.x, pts[1].y - a.y) || 1) * 0.15 };
    const shaft = [start, ...pts.slice(1, -1), base].map((q) => `${q.x},${q.y}`).join(' ');
    const head = `${tip.x},${tip.y} ${base.x - uy * HEAD_W / 2},${base.y + ux * HEAD_W / 2} ${base.x + uy * HEAD_W / 2},${base.y - ux * HEAD_W / 2}`;
    // Opaque colour inside a translucent group so overlapping parts do not get darker.
    const m = color.match(/rgba?\(([^)]+)\)/);
    const parts = m ? m[1].split(',').map((x) => x.trim()) : null;
    const solid = parts ? `rgb(${parts[0]},${parts[1]},${parts[2]})` : color;
    const alpha = parts && parts[3] ? Number(parts[3]) : 0.85;
    return (
      <g key={i} opacity={alpha} className="arrow-in">
        <polyline points={shaft} fill="none" stroke={solid} strokeWidth={W} strokeLinejoin="miter" strokeLinecap="butt" />
        <polygon points={head} fill={solid} />
      </g>
    );
  };
  const b = badge ? pos(badge.square) : null;
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 8 8" aria-hidden="true">
      {marks.map((sq) => { const c = pos(sq); return <circle key={sq} cx={c.x} cy={c.y} r={0.44} fill="none" stroke={USER_ARROW} strokeWidth={0.08} className="arrow-in" />; })}
      {arrows.map(([f, t, c], i) => (f !== t ? arrowShape(f, t, c, i) : null))}
      {badge && b && (
        <g key={badge.square + badge.kind} transform={`translate(${Math.min(7.72, b.x + 0.36)} ${Math.max(0.28, b.y - 0.36)})`}>
          <g className="badge-pop">
            <circle r={0.26} fill={BADGE[badge.kind].bg} stroke="rgba(0,0,0,.25)" strokeWidth={0.03} />
            <text y={0.1} textAnchor="middle" fontSize={BADGE[badge.kind].icon.length > 1 ? 0.22 : 0.3} fontWeight={800} fill="#fff" fontFamily="Inter, sans-serif">{BADGE[badge.kind].icon}</text>
          </g>
        </g>
      )}
    </svg>
  );
}

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const GLYPHS: Record<string, string> = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };
const START_COUNT: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };

/** Pieces captured by `side` and the material lead, derived from the position. */
export function MaterialStrip({ fen, side, className }: { fen: string; side: 'w' | 'b'; className?: string }) {
  const { captured, lead } = useMemo(() => {
    const placement = fen.split(' ')[0];
    const count = (ch: string) => [...placement].filter((x) => x === ch).length;
    const opp = side === 'w' ? 'b' : 'w';
    const caps: string[] = [];
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const have = count(opp === 'w' ? t.toUpperCase() : t);
      for (let i = 0; i < Math.max(0, START_COUNT[t] - have); i++) caps.push(t);
    }
    let w = 0, b = 0;
    for (const ch of placement) { const l = ch.toLowerCase(); if (VALUES[l] !== undefined) { if (ch === l) b += VALUES[l]; else w += VALUES[l]; } }
    return { captured: caps, lead: side === 'w' ? w - b : b - w };
  }, [fen, side]);
  return (
    <div className={clsx('flex h-5 items-center gap-1 text-[15px] leading-none', className)} aria-label="Captured pieces">
      <span className={clsx('tracking-[-0.2em]', side === 'w' ? 'text-ink-900 [text-shadow:0_0_1px_#e3e8e7,0_0_1px_#e3e8e7]' : 'text-ink-100')}>{captured.map((t, i) => <span key={i}>{GLYPHS[t]}</span>)}</span>
      {lead > 0 && <span className="ms-1.5 text-xs font-semibold text-ink-300">+{lead}</span>}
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
    <div className={`relative w-5 shrink-0 overflow-hidden rounded-md bg-ink-700 ring-1 ring-ink-600 ${className ?? ''}`} title={label ? `Evaluation ${label}` : 'Evaluation'}>
      <div className={`absolute inset-x-0 ${whiteAtBottom ? 'bottom-0' : 'top-0'} bg-ink-100 transition-[height] duration-500 ease-out`} style={{ height: `${pct}%` }} />
      <div className="absolute inset-x-0 top-1/2 h-px bg-jade-500/50" />
      {label && <div className={`absolute inset-x-0 ${labelBottom ? 'bottom-1' : 'top-1'} ${labelAtWhiteEnd ? 'text-ink-900' : 'text-ink-100'} text-center text-[9px] font-bold leading-none`}>{label.replace('+', '')}</div>}
    </div>
  );
}
