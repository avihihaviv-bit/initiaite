// Human-like move choice for the training bots. Pure logic (no engine): it takes the moves Stockfish
// already evaluated and picks one the way a player of that level tends to:
//  - plays real opening theory (from the app's verified opening lines) for the first moves;
//  - prefers what humans notice first: recaptures, captures, checks, replies to threats;
//  - errs on moves whose problem is hidden (a quiet reply, a backward move), and rarely leaves the
//    moved piece itself hanging — unless the level is very low;
//  - strength is a "temperature": stronger levels stay closer to the engine's best move.
import { Chess } from 'chess.js';
import { hangingSquares, VALUE } from './scan';

export interface Candidate { move: string; val: number } // val: centipawns for the side to move

/** Temperature (cp) by approximate Elo: how far from best a level's typical choice drifts. */
export function temperature(elo: number): number {
  if (elo <= 250) return 210;
  if (elo <= 450) return 140;
  if (elo <= 650) return 95;
  if (elo <= 850) return 65;
  if (elo <= 1050) return 45;
  return 28;
}

/** Plausibility multiplier: how likely a human of this level is to consider the move at all. */
export function plausibility(fen: string, uci: string, elo: number, lastTo?: string): number {
  const c = new Chess(fen);
  const me = c.turn();
  const before = new Set(hangingSquares(fen, me));
  let m;
  try { m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return 0; }
  let w = 1;
  if (m.san.includes('#')) w *= elo < 500 ? 2 : 6;
  else if (m.san.includes('+')) w *= 1.35;
  if (m.captured) {
    w *= 1.5;
    if (lastTo && m.to === lastTo) w *= 3; // recaptures are almost automatic
  }
  if (before.has(m.from)) w *= 1.8; // moving a piece that was under attack
  // The moved piece now hangs on its new square: a visible blunder, which stronger players rarely make.
  const now = hangingSquares(c.fen(), me);
  const piece = m.promotion ?? m.piece;
  if (now.includes(m.to) && VALUE[piece] >= 3 && !(m.captured && VALUE[m.captured] >= VALUE[piece])) {
    w *= elo < 350 ? 0.8 : elo < 650 ? 0.45 : elo < 1000 ? 0.2 : 0.08;
  }
  // Beginners overlook backward moves and long quiet moves.
  const forward = me === 'w' ? Number(m.to[1]) - Number(m.from[1]) : Number(m.from[1]) - Number(m.to[1]);
  if (elo < 1000 && forward < 0 && !m.captured) w *= 0.7;
  // Early-game habits: develop knights and bishops, castle; avoid early queen and king walks.
  const ply = (Number(fen.split(' ')[5]) - 1) * 2 + (me === 'b' ? 1 : 0);
  if (ply < 16) {
    if ((m.piece === 'n' || m.piece === 'b') && (m.from[1] === '1' || m.from[1] === '8')) w *= 1.4;
    if (m.san.startsWith('O-O')) w *= 1.6;
    if (m.piece === 'q' && !m.captured && ply < 8) w *= 0.6;
    if (m.piece === 'k' && !m.san.startsWith('O-O')) w *= 0.5;
  }
  return w;
}

/** Weighted random choice: engine value (softmax by temperature) × human plausibility. */
export function humanPick(fen: string, cands: Candidate[], elo: number, opts: { lastTo?: string; rnd?: () => number; bias?: (uci: string) => number } = {}): string | null {
  if (!cands.length) return null;
  const rnd = opts.rnd ?? Math.random;
  const best = Math.max(...cands.map((c) => c.val));
  const T = temperature(elo);
  const ws = cands.map((c) => {
    const d = Math.min(1500, best - c.val);
    return Math.exp(-d / T) * plausibility(fen, c.move, elo, opts.lastTo) * (opts.bias ? opts.bias(c.move) : 1);
  });
  const total = ws.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return cands[0].move;
  let r = rnd() * total;
  for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r <= 0) return cands[i].move; }
  return cands[cands.length - 1].move;
}

/** How many plies of theory a level knows, and how often it follows it. */
export function bookKnowledge(elo: number): { plies: number; p: number } {
  if (elo <= 250) return { plies: 2, p: 0.35 };
  if (elo <= 450) return { plies: 4, p: 0.5 };
  if (elo <= 650) return { plies: 6, p: 0.65 };
  if (elo <= 850) return { plies: 8, p: 0.75 };
  if (elo <= 1050) return { plies: 10, p: 0.85 };
  return { plies: 14, p: 0.9 };
}

/**
 * Next theory move for a game (SAN history) from opening lines, or null. Lines that share the game's
 * moves so far vote for their next move; choice is weighted by how many lines continue that way.
 */
export function bookMove(history: string[], lines: string[][], elo: number, rnd: () => number = Math.random, startFen?: string): string | null {
  if (startFen) return null;
  const k = bookKnowledge(elo);
  if (history.length >= k.plies || rnd() > k.p) return null;
  const clean = (s: string) => s.replace(/[+#!?]/g, '');
  const h = history.map(clean);
  const votes = new Map<string, number>();
  for (const l of lines) {
    if (l.length <= h.length) continue;
    let ok = true;
    for (let i = 0; i < h.length; i++) if (clean(l[i]) !== h[i]) { ok = false; break; }
    if (ok) { const n = clean(l[h.length]); votes.set(n, (votes.get(n) ?? 0) + 1); }
  }
  if (!votes.size) return null;
  const c = new Chess();
  for (const m of history) c.move(m);
  const legal = [...votes].filter(([san]) => { try { c.move(san); c.undo(); return true; } catch { return false; } });
  if (!legal.length) return null;
  const total = legal.reduce((a, [, v]) => a + v, 0);
  let r = rnd() * total;
  for (const [san, v] of legal) { r -= v; if (r <= 0) { const m = c.move(san); return m.from + m.to + (m.promotion ?? ''); } }
  return null;
}
