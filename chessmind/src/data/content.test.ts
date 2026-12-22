import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { OPENINGS } from './openings';
import puzzles from './puzzles.json';
import { LESSONS } from './lessons';

const play = (moves: string[], fen?: string) => {
  const c = new Chess(fen);
  for (const m of moves) c.move(m); // throws on an illegal move
  return c;
};

describe('openings', () => {
  for (const o of OPENINGS) {
    it(`${o.name}: main line and variations are legal`, () => {
      play(o.main.moves);
      for (const v of o.variations) play(v.moves);
      for (const t of o.traps) {
        const c = play(t.moves);
        if (t.moves[t.moves.length - 1].endsWith('#')) expect(c.isCheckmate()).toBe(true);
      }
      // The practised side must actually have moves in the main line.
      expect(o.main.moves.length).toBeGreaterThan(6);
    });
  }
});

describe('puzzles', () => {
  for (const p of puzzles) {
    it(`${p.id}: solution is legal${p.mateIn ? ' and ends in mate' : ''}`, () => {
      const c = new Chess(p.fen);
      for (const u of p.solution) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (p.mateIn) expect(c.isCheckmate()).toBe(true);
    });
  }
});

describe('lessons', () => {
  for (const l of LESSONS) {
    it(`${l.title}: demos and exercises are legal`, () => {
      for (const s of l.sections) if (s.fen) new Chess(s.fen);
      for (const ex of l.examples) play(ex.moves, ex.fen);
      for (const ex of l.exercises) {
        const c = new Chess(ex.fen);
        for (const a of ex.accept) { c.move(a); c.undo(); }
      }
      for (const q of l.quiz) expect(q.answer).toBeLessThan(q.options.length);
    });
  }
});
