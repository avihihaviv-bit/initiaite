import { describe, it, expect } from 'vitest';
import { hangingSquares, nullMoveFen, forcingCounts } from './scan';
import { duePuzzles, reviewDeck } from './srs';

describe('board scan', () => {
  it('finds undefended and under-defended pieces', () => {
    // White knight e5 attacked by a pawn (cheaper) even though defended; bishop b5 attacked by the queen and undefended.
    const fen = 'rnb1kbnr/ppp2ppp/3p4/qB2N3/8/8/PPPP1PPP/RNBQK2R w KQkq - 0 5';
    expect(hangingSquares(fen, 'w')).toEqual(['b5', 'e5']);
    expect(hangingSquares('4k3/8/8/8/8/8/3PP3/4K3 w - - 0 1', 'w')).toEqual([]);
  });
  it('builds the null-move position and refuses it when the passer gives check', () => {
    expect(nullMoveFen('4k3/8/8/8/8/8/8/4K2R w - - 0 1')).toBe('4k3/8/8/8/8/8/8/4K2R b - - 0 1');
    expect(nullMoveFen('4k3/8/8/8/8/8/8/4r1K1 w - - 0 1')).toBeNull(); // White is in check: passing is impossible
  });
  it('counts checks and captures', () => {
    const c = forcingCounts('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    expect(c.checks).toEqual(['Rd8#']);
    expect(c.captures).toEqual([]);
  });
});

describe('spaced repetition', () => {
  const day = 86_400_000;
  const base = { themes: ['fork'], rating: 600, ratingAfter: 600, ms: 5000, usedHint: false };
  it('a miss is due after one day and graduates after four clean solves on different days', () => {
    const t0 = Date.UTC(2026, 0, 1, 12);
    const miss = [{ ...base, id: 'p', ts: t0, solved: false }];
    expect(duePuzzles(miss, t0 + day / 2)).toHaveLength(0);
    expect(duePuzzles(miss, t0 + day + 1)).toHaveLength(1);
    const solves = [1, 4, 11, 27].map((d) => ({ ...base, id: 'p', ts: t0 + d * day, solved: true }));
    expect(reviewDeck([...miss, ...solves.slice(0, 2)])[0].box).toBe(2);
    expect(reviewDeck([...miss, ...solves])[0].graduated).toBe(true);
    // Solving twice on the same day counts once.
    expect(reviewDeck([...miss, solves[0], { ...solves[0], ts: solves[0].ts + 1000 }])[0].box).toBe(1);
  });
  it('puzzles never missed are not in the deck', () => {
    expect(reviewDeck([{ ...base, id: 'q', ts: 1, solved: true }])).toHaveLength(0);
  });
});

import { detectOpening } from './opening-detect';
describe('opening detection', () => {
  it('names an Italian game and ignores unknown starts', () => {
    expect(detectOpening(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'])?.id).toBe('italian');
    expect(detectOpening(['a3', 'h6', 'b3'])).toBeNull();
  });
});

import { bookDepth } from './opening-detect';
describe('book depth', () => {
  it('counts only moves on a real line', () => {
    expect(bookDepth(['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'])).toBeLessThan(3);
    expect(bookDepth(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'])).toBe(6);
  });
});
