// Board-scan facts used by the "think like a master" drill. Pure chess.js, so every answer the
// drill checks against is computed from the position itself (unit-tested in scan.test.ts).
import { Chess, type Square, type Color } from 'chess.js';

export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_HE: Record<string, string> = { p: 'רגלי', n: 'פרש', b: 'רץ', r: 'צריח', q: 'מלכה', k: 'מלך' };

/**
 * Pieces of `color` (king excluded) that the opponent can win right now:
 * attacked and not defended, or attacked by a cheaper piece.
 */
export function hangingSquares(fen: string, color: Color): string[] {
  const c = new Chess(fen);
  const opp: Color = color === 'w' ? 'b' : 'w';
  const out: string[] = [];
  for (const row of c.board()) for (const p of row) {
    if (!p || p.color !== color || p.type === 'k') continue;
    const attackers = c.attackers(p.square as Square, opp);
    if (!attackers.length) continue;
    const defenders = c.attackers(p.square as Square, color);
    const cheapest = Math.min(...attackers.map((sq) => VALUE[c.get(sq as Square)!.type]));
    if (!defenders.length || cheapest < VALUE[p.type]) out.push(p.square);
  }
  return out.sort();
}

/** The same position with the other side to move ("what would they do if it were their turn?"). Null if illegal. */
export function nullMoveFen(fen: string): string | null {
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const f = parts.join(' ');
  try {
    const c = new Chess(f);
    // The side that just "passed" must not be giving check (otherwise the position is impossible).
    const passer: Color = c.turn() === 'w' ? 'b' : 'w';
    const king = c.board().flat().find((p) => p && p.type === 'k' && p.color === passer);
    if (king && c.isAttacked(king.square as Square, c.turn())) return null;
    return f;
  } catch { return null; }
}

export function forcingCounts(fen: string) {
  const moves = new Chess(fen).moves({ verbose: true });
  return {
    checks: moves.filter((m) => /[+#]/.test(m.san)).map((m) => m.san),
    captures: moves.filter((m) => m.captured).map((m) => m.san),
  };
}
