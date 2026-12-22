// Engine-based game review. Every classification is computed from real Stockfish evaluations.
import { Chess } from 'chess.js';
import { getAnalysisEngine, whiteScore, type EngineLine } from './engine';
import { pvToSan, uciToSan } from './chess-utils';

export type Classification = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'book';

export interface ReviewedMove {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
  evalBefore: number; // white POV, centipawns (mate mapped to ±10000)
  evalAfter: number;
  bestUci: string | null;
  bestSan: string | null;
  bestLine: string[];
  loss: number; // centipawns lost by the mover (>= 0)
  classification: Classification;
  tags: string[]; // e.g. 'missedMate', 'missedTactic', 'hangsPiece', 'capture', 'check'
  explanation: string;
}

export interface GameReview {
  moves: ReviewedMove[];
  depth: number;
  accuracy: { w: number; b: number };
  counts: { w: Record<Classification, number>; b: Record<Classification, number> };
  summary: string[];
  improvements: string[];
}

const clamp = (v: number) => Math.max(-1500, Math.min(1500, v));
// Win probability (Lichess-style logistic) used for accuracy, so a blunder in a lost position counts less.
const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp))) - 1);

function classify(loss: number, isBest: boolean, ply: number, bookPlies: number): Classification {
  if (ply < bookPlies && loss < 40) return 'book';
  if (isBest) return 'best';
  if (loss < 20) return 'excellent';
  if (loss < 50) return 'good';
  if (loss < 100) return 'inaccuracy';
  if (loss < 250) return 'mistake';
  return 'blunder';
}

const fmt = (cp: number) => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'a forced mate for White' : 'a forced mate for Black') : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);

function explain(m: Omit<ReviewedMove, 'explanation' | 'tags'>, tags: string[]): string {
  const side = m.color === 'w' ? 'White' : 'Black';
  const parts: string[] = [];
  if (m.classification === 'book') return `${m.san} is a sound opening move (it loses less than 0.4 pawns by engine evaluation).`;
  if (m.classification === 'best') parts.push(`${m.san} is the engine's top choice.`);
  else if (m.classification === 'excellent' || m.classification === 'good') parts.push(`${m.san} is a reasonable move (engine prefers ${m.bestSan}, a difference of only ${(m.loss / 100).toFixed(2)}).`);
  else parts.push(`${m.san} is ${m.classification === 'inaccuracy' ? 'an inaccuracy' : 'a ' + m.classification}: it costs ${side} about ${(m.loss / 100).toFixed(1)} pawns of evaluation. Better was ${m.bestSan}${m.bestLine.length > 1 ? ` (${m.bestLine.slice(0, 4).join(' ')})` : ''}.`);
  if (tags.includes('missedMate')) parts.push(`There was a forced checkmate available starting with ${m.bestSan}.`);
  else if (tags.includes('missedTactic')) parts.push(`${m.bestSan} was a tactical opportunity (${m.bestSan?.includes('x') ? 'a winning capture' : m.bestSan?.includes('+') ? 'a forcing check' : 'a strong forcing idea'}).`);
  if (tags.includes('allowsMate')) parts.push('After this move the opponent has a forced mate.');
  if (tags.includes('hangsMaterial')) parts.push('It allows the opponent to win material.');
  parts.push(`Evaluation: ${fmt(m.evalBefore)} → ${fmt(m.evalAfter)}.`);
  return parts.join(' ');
}

export async function reviewGame(sanMoves: string[], opts: { depth?: number; startFen?: string; onProgress?: (done: number, total: number) => void; signal?: { cancelled: boolean } } = {}): Promise<GameReview> {
  const depth = opts.depth ?? 12;
  const engine = getAnalysisEngine();
  const chess = new Chess(opts.startFen);
  const fens: string[] = [chess.fen()];
  const ucis: string[] = [];
  const colors: ('w' | 'b')[] = [];
  for (const san of sanMoves) {
    colors.push(chess.turn());
    const m = chess.move(san);
    ucis.push(m.from + m.to + (m.promotion ?? ''));
    fens.push(chess.fen());
  }
  // Evaluate every position once (multipv 2 so we can detect tactics/only-moves).
  const evals: { lines: EngineLine[]; white: number }[] = [];
  for (let i = 0; i < fens.length; i++) {
    if (opts.signal?.cancelled) throw new Error('cancelled');
    const c = new Chess(fens[i]);
    if (c.isGameOver()) {
      const white = c.isCheckmate() ? (c.turn() === 'w' ? -10000 : 10000) : 0;
      evals.push({ lines: [], white });
    } else {
      const lines = await engine.analyse(fens[i], { depth, multipv: 2 });
      evals.push({ lines, white: whiteScore(lines[0], c.turn()) });
    }
    opts.onProgress?.(i + 1, fens.length);
  }
  const moves: ReviewedMove[] = [];
  const bookPlies = opts.startFen ? 0 : 8;
  for (let i = 0; i < ucis.length; i++) {
    const color = colors[i];
    const before = evals[i];
    const after = evals[i + 1];
    const sign = color === 'w' ? 1 : -1;
    const bestUci = before.lines[0]?.move ?? null;
    const loss = Math.max(0, sign * (clamp(before.white) - clamp(after.white)));
    const isBest = bestUci === ucis[i];
    const classification = classify(isBest ? 0 : loss, isBest, i, bookPlies);
    const tags: string[] = [];
    const bestSan = bestUci ? uciToSan(fens[i], bestUci) : null;
    if (!isBest && before.lines[0]?.mate != null && before.lines[0].mate > 0 && !(after.lines[0]?.mate != null && after.lines[0].mate < 0)) tags.push('missedMate');
    else if (!isBest && loss >= 150 && bestSan && /[x+]/.test(bestSan)) tags.push('missedTactic');
    if (after.lines[0]?.mate != null && after.lines[0].mate > 0 && !(before.lines[0]?.mate != null && before.lines[0].mate < 0) ) tags.push('allowsMate');
    if (loss >= 250 && !tags.includes('allowsMate')) tags.push('hangsMaterial');
    const san = sanMoves[i];
    if (san.includes('x')) tags.push('capture');
    if (san.includes('+')) tags.push('check');
    const base = { ply: i, san, uci: ucis[i], color, fenBefore: fens[i], fenAfter: fens[i + 1], evalBefore: before.white, evalAfter: after.white, bestUci, bestSan, bestLine: bestUci ? pvToSan(fens[i], before.lines[0].pv, 6) : [], loss, classification };
    moves.push({ ...base, tags, explanation: explain(base, tags) });
  }
  const empty = (): Record<Classification, number> => ({ best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, book: 0 });
  const counts = { w: empty(), b: empty() };
  const acc = { w: [] as number[], b: [] as number[] };
  for (const m of moves) {
    counts[m.color][m.classification]++;
    const sign = m.color === 'w' ? 1 : -1;
    const drop = Math.max(0, winPct(sign * m.evalBefore) - winPct(sign * m.evalAfter));
    acc[m.color].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669)));
  }
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
  const accuracy = { w: avg(acc.w), b: avg(acc.b) };
  const summary: string[] = [];
  const improvements: string[] = [];
  for (const side of ['w', 'b'] as const) {
    const name = side === 'w' ? 'White' : 'Black';
    const c = counts[side];
    summary.push(`${name}: accuracy ${accuracy[side]}% — ${c.blunder} blunder${c.blunder === 1 ? '' : 's'}, ${c.mistake} mistake${c.mistake === 1 ? '' : 's'}, ${c.inaccuracy} inaccurac${c.inaccuracy === 1 ? 'y' : 'ies'}.`);
  }
  const all = moves.filter((m) => ['mistake', 'blunder'].includes(m.classification));
  if (moves.some((m) => m.tags.includes('missedMate'))) improvements.push('A forced mate was missed. Before every move, check all checks, captures and threats (CCT) for both sides.');
  if (moves.some((m) => m.tags.includes('missedTactic'))) improvements.push('Tactical shots were missed — practise fork, pin and discovered-attack puzzles to spot them faster.');
  if (moves.some((m) => m.tags.includes('hangsMaterial'))) improvements.push('Material was left en prise. Before moving, ask "what does my opponent attack after this move?" (blunder check).');
  if (moves.some((m) => m.tags.includes('allowsMate'))) improvements.push('King safety: a move allowed a forced mate. Watch weak back ranks and open lines toward your king.');
  const early = all.filter((m) => m.ply < 20);
  if (early.length) improvements.push('Mistakes in the opening phase — review the opening lessons on development and centre control.');
  const late = all.filter((m) => new Chess(m.fenBefore).board().flat().filter(Boolean).length <= 12);
  if (late.length) improvements.push('Errors in the endgame — king activity and pawn technique decide these positions.');
  if (!improvements.length) improvements.push('No major errors detected at this depth. Try a stronger opponent or a deeper analysis.');
  return { moves, depth, accuracy, counts, summary, improvements };
}

export const CLASS_STYLE: Record<Classification, { label: string; color: string; symbol: string }> = {
  best: { label: 'Best', color: '#22c55e', symbol: '★' },
  excellent: { label: 'Excellent', color: '#4ade80', symbol: '!' },
  good: { label: 'Good', color: '#86efac', symbol: '✓' },
  book: { label: 'Opening', color: '#a8a29e', symbol: '○' },
  inaccuracy: { label: 'Inaccuracy', color: '#facc15', symbol: '?!' },
  mistake: { label: 'Mistake', color: '#fb923c', symbol: '?' },
  blunder: { label: 'Blunder', color: '#ef4444', symbol: '??' },
};
