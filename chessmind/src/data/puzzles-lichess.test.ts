import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { LICHESS_PUZZLES, ALL_PUZZLES } from './puzzles';

describe('lichess puzzles', () => {
  it('every position and solution move is legal, mates end in mate, ids are unique', () => {
    expect(new Set(ALL_PUZZLES.map((p) => p.id)).size).toBe(ALL_PUZZLES.length);
    for (const p of LICHESS_PUZZLES) {
      const c = new Chess(p.fen);
      expect(p.solution.length % 2, p.id).toBe(1); // ends with the solver's move
      for (const u of p.solution) expect(() => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }), p.id).not.toThrow();
      if (p.mateIn) expect(c.isCheckmate(), p.id).toBe(true);
      expect(p.title.length, p.id).toBeGreaterThan(1);
      expect(p.explanation, p.id).toContain('הפתרון:');
    }
  });
});
