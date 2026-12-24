// Names the opening of a game by matching its first moves against the app's verified opening lines.
import { OPENINGS } from '../data/openings';
import { OPENINGS_HE } from '../data/openings-he';

const clean = (s: string) => s.replace(/[+#!?]/g, '');

export interface DetectedOpening { id: string; name: string; variation?: string; plies: number }

/** Longest prefix match (at least 3 plies) over each opening's main line, variations and traps. */
export function detectOpening(sanMoves: string[]): DetectedOpening | null {
  const game = sanMoves.map(clean);
  let best: DetectedOpening | null = null;
  for (const o of OPENINGS) {
    const he = OPENINGS_HE[o.id];
    const lines = [{ moves: o.main.moves, name: undefined as string | undefined }, ...o.variations.map((v, i) => ({ moves: v.moves, name: he?.variations[i]?.name ?? v.name })), ...o.traps.map((t, i) => ({ moves: t.moves, name: he?.traps[i]?.name ?? t.name }))];
    for (const l of lines) {
      let n = 0;
      while (n < l.moves.length && n < game.length && clean(l.moves[n]) === game[n]) n++;
      if (n >= 3 && (!best || n > best.plies)) best = { id: o.id, name: he?.name ?? o.name, variation: n > o.main.moves.length / 2 || l.name ? l.name : undefined, plies: n };
    }
  }
  return best;
}

/** How many plies of the game follow a main line or variation (traps excluded): the "book" moves of the review. */
export function bookDepth(sanMoves: string[]): number {
  const game = sanMoves.map(clean);
  let best = 0;
  for (const o of OPENINGS) for (const l of [o.main.moves, ...o.variations.map((v) => v.moves)]) {
    let n = 0;
    while (n < l.length && n < game.length && clean(l[n]) === game[n]) n++;
    best = Math.max(best, n);
  }
  return best;
}
