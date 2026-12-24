// Friend games: pure, testable rules shared by the same-device, live and link modes.
// Every move that arrives from another device is replayed with chess.js before it is accepted.
import { Chess } from 'chess.js';

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Replay UCI moves; null if any move is illegal. */
export function replay(moves: string[], startFen = START): Chess | null {
  const c = new Chess(startFen);
  for (const u of moves) {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u)) return null;
    try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
  }
  return c;
}

/**
 * Merge the opponent's reported move list into mine. Accepted only if theirs is my list plus moves
 * that are all played by the opponent's colour on their turn (normally exactly one), and all are legal.
 * Returns the new list, or null when nothing should change (stale, equal, or invalid/cheating data).
 */
export function mergeMoves(mine: string[], theirs: unknown, theirColor: 'w' | 'b', startFen = START): string[] | null {
  if (!Array.isArray(theirs) || theirs.length > 600 || !theirs.every((x) => typeof x === 'string')) return null;
  const t = theirs as string[];
  if (t.length <= mine.length) return null;
  for (let i = 0; i < mine.length; i++) if (t[i] !== mine[i]) return null;
  const c = replay(mine, startFen);
  if (!c) return null;
  for (const u of t.slice(mine.length)) {
    if (c.turn() !== theirColor) return null; // they may only add their own moves
    try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
  }
  return t;
}

/** Link/code mode: the whole game in a short text code (base64url JSON). */
export interface LinkGame { v: 1; id: string; w: string; b: string; m: string; fen?: string }
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))));

export function encodeGame(g: LinkGame): string { return 'CM1.' + b64(JSON.stringify(g)); }

/** Decode a code (or a whole pasted message containing one); validates names and every move. */
export function decodeGame(text: string): { game: LinkGame; chess: Chess } | { error: string } {
  const m = text.match(/CM1\.([A-Za-z0-9_-]+)/);
  if (!m) return { error: 'לא נמצא קוד משחק בטקסט. הקוד מתחיל ב־CM1.' };
  let g: LinkGame;
  try { g = JSON.parse(unb64(m[1])); } catch { return { error: 'הקוד פגום — ודאו שהעתקתם אותו במלואו.' }; }
  if (!g || g.v !== 1 || typeof g.m !== 'string' || typeof g.w !== 'string' || typeof g.b !== 'string' || typeof g.id !== 'string') return { error: 'הקוד לא במבנה הנכון.' };
  g.w = g.w.slice(0, 24); g.b = g.b.slice(0, 24); g.id = g.id.slice(0, 24);
  const moves = g.m ? g.m.split(' ') : [];
  let start = START;
  if (g.fen) { try { new Chess(g.fen); start = g.fen; } catch { return { error: 'עמדת ההתחלה בקוד לא חוקית.' }; } }
  const chess = replay(moves, start);
  if (!chess) return { error: 'יש בקוד מהלך לא חוקי — הקוד נדחה.' };
  return { game: g, chess };
}

export function resultOf(c: Chess): { over: boolean; winner: 'w' | 'b' | null; text: string } {
  if (c.isCheckmate()) { const w = c.turn() === 'w' ? 'b' : 'w'; return { over: true, winner: w, text: `מט! ${w === 'w' ? 'לבן' : 'שחור'} ניצח.` }; }
  if (c.isStalemate()) return { over: true, winner: null, text: 'פט — תיקו.' };
  if (c.isThreefoldRepetition()) return { over: true, winner: null, text: 'תיקו בחזרה משולשת.' };
  if (c.isInsufficientMaterial()) return { over: true, winner: null, text: 'תיקו — אין מספיק חומר למט.' };
  if (c.isDraw()) return { over: true, winner: null, text: 'תיקו לפי חוק 50 המהלכים.' };
  return { over: false, winner: null, text: '' };
}

export const newGameId = () => Math.random().toString(36).slice(2, 8);
