// Unfinished friend games kept on this device, so leaving the full-screen game never loses one.
// Everything read back is re-validated with chess.js.
import type { Chess } from 'chess.js';
import { decodeGame, replay, resultOf, type LinkGame } from './friendgame';

export interface LocalSave { moves: string[]; names: { w: string; b: string }; me: 'w' | 'b'; tc: string; left: { w: number; b: number }; flip: boolean }
export interface LinkSave { code: string; me: 'w' | 'b'; moved: boolean }
const isColor = (c: unknown): c is 'w' | 'b' => c === 'w' || c === 'b';

export function parseLocal(raw: string | null): { save: LocalSave; chess: Chess } | null {
  try {
    const s = JSON.parse(raw ?? 'null') as LocalSave | null;
    if (!s || !Array.isArray(s.moves) || !s.moves.length || !isColor(s.me) || typeof s.names?.w !== 'string' || typeof s.names?.b !== 'string' || typeof s.left?.w !== 'number' || typeof s.left?.b !== 'number') return null;
    const chess = replay(s.moves);
    return chess && !resultOf(chess).over ? { save: s, chess } : null;
  } catch { return null; }
}
export function parseLink(raw: string | null): { game: LinkGame; chess: Chess; me: 'w' | 'b'; moved: boolean } | null {
  try {
    const s = JSON.parse(raw ?? 'null') as LinkSave | null;
    if (!s || typeof s.code !== 'string' || !isColor(s.me)) return null;
    const d = decodeGame(s.code);
    return 'error' in d ? null : { ...d, me: s.me, moved: s.moved === true };
  } catch { return null; }
}

/** The friend's reply to a code game: accepted only if it is the same game and only adds moves to ours. */
export function acceptReply(ours: string[], id: string, reply: { game: LinkGame; chess: Chess }): string | null {
  if (reply.game.id !== id) return 'זה קוד של משחק אחר.';
  const theirs = reply.chess.history({ verbose: true }).map((m) => m.from + m.to + (m.promotion ?? ''));
  return theirs.length <= ours.length || ours.some((u, i) => u !== theirs[i]) ? 'בקוד הזה אין מהלך חדש של החבר (או שהמשחק שונה ממה שאצלכם).' : null;
}
