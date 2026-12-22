import { Chess, type Move, type Square } from 'chess.js';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export function uciToMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] as 'q' | undefined });
  } catch {
    return null;
  }
}

export function uciToSan(fen: string, uci: string): string {
  const c = new Chess(fen);
  const m = uciToMove(c, uci);
  return m ? m.san : uci;
}

/** Convert a UCI principal variation to SAN, stopping at the first illegal move. */
export function pvToSan(fen: string, pv: string[], max = 8): string[] {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of pv.slice(0, max)) {
    const m = uciToMove(c, u);
    if (!m) break;
    out.push(m.san);
  }
  return out;
}

export const moveToUci = (m: Pick<Move, 'from' | 'to' | 'promotion'>) => m.from + m.to + (m.promotion ?? '');

export interface FenCheck { ok: boolean; errors: string[]; warnings: string[] }

/** Validate a position beyond chess.js's syntax checks (used for image recognition and the board editor). */
export function validateFen(fen: string): FenCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const board = fen.split(' ')[0] ?? '';
  const rows = board.split('/');
  if (rows.length !== 8) errors.push('The board must have 8 ranks.');
  const count = (ch: string) => board.split('').filter((c) => c === ch).length;
  if (count('K') !== 1) errors.push(`White must have exactly one king (found ${count('K')}).`);
  if (count('k') !== 1) errors.push(`Black must have exactly one king (found ${count('k')}).`);
  if (count('P') > 8) errors.push('White has more than 8 pawns.');
  if (count('p') > 8) errors.push('Black has more than 8 pawns.');
  if (rows[0] && /[pP]/.test(rows[0])) errors.push('Pawns cannot stand on the 8th rank.');
  if (rows[7] && /[pP]/.test(rows[7])) errors.push('Pawns cannot stand on the 1st rank.');
  const white = board.replace(/[^PNBRQK]/g, '').length;
  const black = board.replace(/[^pnbrqk]/g, '').length;
  if (white > 16 || black > 16) errors.push('A side cannot have more than 16 pieces.');
  if (errors.length === 0) {
    try {
      const c = new Chess(fen);
      // The side NOT to move must not be in check.
      const parts = fen.split(' ');
      const flipped = [parts[0], parts[1] === 'w' ? 'b' : 'w', '-', '-', '0', '1'].join(' ');
      try {
        const other = new Chess(flipped, { skipValidation: true });
        if (other.inCheck()) errors.push(`The side not to move (${parts[1] === 'w' ? 'Black' : 'White'}) is in check — that is impossible. Check the side to move.`);
      } catch { /* ignore */ }
      if (c.isCheckmate()) warnings.push('This position is already checkmate.');
      else if (c.isStalemate()) warnings.push('This position is stalemate.');
    } catch (e) {
      errors.push((e as Error).message.replace(/^Invalid FEN: /, ''));
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Build a FEN from a placement + side to move, inferring castling rights from piece placement. */
export function buildFen(placement: string, turn: 'w' | 'b', castling = 'auto'): string {
  let c = castling;
  if (castling === 'auto') {
    const rows = placement.split('/');
    const expand = (r: string) => r.replace(/\d/g, (d) => '.'.repeat(+d));
    const r1 = expand(rows[7] ?? '');
    const r8 = expand(rows[0] ?? '');
    c = '';
    if (r1[4] === 'K' && r1[7] === 'R') c += 'K';
    if (r1[4] === 'K' && r1[0] === 'R') c += 'Q';
    if (r8[4] === 'k' && r8[7] === 'r') c += 'k';
    if (r8[4] === 'k' && r8[0] === 'r') c += 'q';
    if (!c) c = '-';
  }
  return `${placement} ${turn} ${c} - 0 1`;
}

export function materialCount(fen: string) {
  const v: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let w = 0, b = 0;
  for (const ch of fen.split(' ')[0]) {
    const lower = ch.toLowerCase();
    if (!(lower in v)) continue;
    if (ch === lower) b += v[lower]; else w += v[lower];
  }
  return { w, b };
}

export function parseMovesInput(text: string): { moves: string[]; error?: string } {
  // Accepts "1. e4 e5 2. Nf3", "e4 e5 Nf3" or UCI "e2e4 e7e5".
  const cleaned = text.replace(/\{[^}]*\}/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/(1-0|0-1|1\/2-1\/2|\*)\s*$/, ' ');
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const c = new Chess();
  const moves: string[] = [];
  for (const t of tokens) {
    let m: Move | null = null;
    try { m = c.move(t); } catch { m = /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(t) ? uciToMove(c, t) : null; }
    if (!m) return { moves, error: `Illegal or unrecognised move "${t}" after ${moves.length} moves.` };
    moves.push(m.san);
  }
  return { moves };
}
