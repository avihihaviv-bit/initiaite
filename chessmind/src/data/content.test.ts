import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { OPENINGS } from './openings';
import { OPENINGS_HE, COURSE_ALL as COURSE_HE } from './openings-he';
import puzzles from './puzzles.json';
import { LESSONS } from './lessons';
import { PROGRAM, planFor, pickPuzzles } from '../lib/training';
import { PUZZLES_HE } from './puzzles-he';
import { conceptById } from './concepts';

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

describe('hebrew opening courses', () => {
  it('every opening has a Hebrew course and is in the course order', () => {
    for (const o of OPENINGS) {
      expect(OPENINGS_HE[o.id], o.id).toBeTruthy();
      expect(COURSE_HE as readonly string[]).toContain(o.id);
    }
    expect(new Set(COURSE_HE).size).toBe(COURSE_HE.length);
  });
  for (const o of OPENINGS) {
    it(`${o.id}: Hebrew notes and lists line up with the verified moves`, () => {
      const he = OPENINGS_HE[o.id];
      expect(Object.keys(he.notes).map(Number).sort((a, b) => a - b)).toEqual(Object.keys(o.main.notes).map(Number).sort((a, b) => a - b));
      for (const k of Object.keys(he.notes)) expect(Number(k)).toBeLessThan(o.main.moves.length);
      expect(he.variations.length).toBe(o.variations.length);
      expect(he.traps.length).toBe(o.traps.length);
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

import { CONCEPTS } from './concepts';
import { TACTICS } from './tactics';

/** A FEN is only really legal if the side that is NOT to move is not in check. */
const sideNotToMoveSafe = (fen: string) => {
  const parts = fen.split(' '); parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
  return !new Chess(parts.join(' ')).inCheck();
};

describe('concept lessons', () => {
  const themes = new Set((puzzles as { themes: string[] }[]).flatMap((p) => p.themes));
  const ids = new Set((puzzles as { id: string }[]).map((p) => p.id));
  for (const c of CONCEPTS) {
    it(`${c.id}: demo positions and moves are legal; practice exists`, () => {
      let board = new Chess(c.demo.fen);
      expect(sideNotToMoveSafe(c.demo.fen)).toBe(true);
      for (const st of c.demo.steps) {
        if (st.fen) { board = new Chess(st.fen); expect(sideNotToMoveSafe(st.fen)).toBe(true); }
        if (st.move) {
          const m = board.move(st.move); // throws if illegal
          if (st.move.endsWith('#')) expect(board.isCheckmate()).toBe(true);
          else if (st.move.endsWith('+')) expect(board.inCheck()).toBe(true);
          expect(m).toBeTruthy();
        }
        for (const [a, b] of st.arrows ?? []) { expect(a).toMatch(/^[a-h][1-8]$/); expect(b).toMatch(/^[a-h][1-8]$/); }
        for (const sq of Object.keys(st.marks ?? {})) expect(sq).toMatch(/^[a-h][1-8]$/);
      }
      if ('fen' in c.tryIt) {
        expect(sideNotToMoveSafe(c.tryIt.fen)).toBe(true);
        for (const a of c.tryIt.accept) play([a], c.tryIt.fen);
      } else if (c.tryIt.puzzleId) expect(ids.has(c.tryIt.puzzleId)).toBe(true);
      else expect(themes.has(c.tryIt.theme!)).toBe(true);
      if (c.theme) expect(themes.has(c.theme)).toBe(true);
      for (const q of c.quiz) expect(q.correct).toBeLessThan(q.options.length);
    });
  }
  it('every tactic in the guide has at least one verified puzzle', () => {
    for (const t of TACTICS) expect(themes.has(t.id), t.id).toBe(true);
  });
  it('all puzzle start positions are legal (side not to move is not in check)', () => {
    for (const p of puzzles as { id: string; fen: string }[]) expect(sideNotToMoveSafe(p.fen), p.id).toBe(true);
  });
});

describe('7-day programme', () => {
  it('has 7 days with legal challenge positions, existing concepts and bots', () => {
    expect(PROGRAM).toHaveLength(7);
    for (const d of PROGRAM) {
      const c = new Chess(d.challenge.fen);
      expect(c.isGameOver(), `day ${d.day}`).toBe(false);
      for (const id of d.concepts) expect(conceptById(id), id).toBeTruthy();
      expect(['b200', 'b400', 'b600', 'i800', 'i1000', 'a1200', 'a1500']).toContain(d.challenge.bot);
    }
  });
  it('every puzzle has a Hebrew title, hint and explanation', () => {
    for (const p of puzzles) expect(PUZZLES_HE[p.id], p.id).toBeTruthy();
    const ids = puzzles.map((p) => p.id);
    // The explanation (English and Hebrew) must name the move the board actually needs — no text/board mismatch.
    for (const p of puzzles as { id: string; fen: string; solution: string[]; explanation: string }[]) {
      const c = new Chess(p.fen); const u = p.solution[0];
      const san = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san.replace(/[+#]/g, '');
      expect(p.explanation.replace(/[+#!?]/g, ''), p.id).toContain(san);
      expect(PUZZLES_HE[p.id].explanation.replace(/[+#!?]/g, ''), p.id).toContain(san);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('adaptive plan and puzzle picker return content', () => {
    expect(planFor(9, [], {}).themes.length).toBeGreaterThan(0);
    const q = pickPuzzles({ themes: ['fork'], attempts: [], rating: 450, n: 6 });
    expect(q).toHaveLength(6);
    expect(new Set(q.map((p) => p.id)).size).toBe(6);
  });
});
