import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { analyseProfile, sessionReport } from './coach';
import { ENDGAME_UNITS } from '../data/endgames';
import { styleScore } from './botstyle';
import type { PuzzleAttempt } from '../store/progress';

const att = (o: Partial<PuzzleAttempt>): PuzzleAttempt => ({ id: 'x', ts: 1, solved: true, usedHint: false, themes: ['fork'], rating: 600, ratingAfter: 600, ms: 20000, ...o });

describe('coach', () => {
  it('says nothing without data', () => {
    expect(analyseProfile({ attempts: [], games: [], thinkResults: [] }).findings).toHaveLength(0);
  });
  it('detects playing too fast only from measured times', () => {
    const fast = Array.from({ length: 4 }, (_, i) => att({ id: 'f' + i, solved: false, ms: 4000 }));
    const f = analyseProfile({ attempts: fast, games: [], thinkResults: [] }).findings;
    expect(f.some((x) => x.id === 'speed')).toBe(true);
    const slow = Array.from({ length: 4 }, (_, i) => att({ id: 's' + i, solved: false, ms: 60000 }));
    expect(analyseProfile({ attempts: slow, games: [], thinkResults: [] }).findings.some((x) => x.id === 'speed')).toBe(false);
  });
  it('detects calculation breaks (first move right, later wrong)', () => {
    const a = [att({ id: 'a', solved: false, failMove: 2, ms: 30000 }), att({ id: 'b', solved: false, failMove: 3, ms: 30000 })];
    expect(analyseProfile({ attempts: a, games: [], thinkResults: [] }).findings.some((x) => x.id === 'calc')).toBe(true);
  });
  it('session report names the real main mistake', () => {
    const session = { id: 'd', date: 'd', day: 1, startedAt: 0, seconds: 0, segment: 4, conceptId: 'fork', puzzles: [{ id: 'p1', solved: false, themes: ['fork'], ms: 3000 }, { id: 'p2', solved: false, themes: ['pin'], ms: 2000 }] };
    const r = sessionReport(session, [], 400);
    expect(r.main).toMatch(/פחות מ־12 שניות/);
    expect(r.exercise).not.toBeNull();
  });
});

describe('endgame course positions', () => {
  it('every drill starts from a legal position with the drill side to move', () => {
    for (const u of ENDGAME_UNITS) {
      const c = new Chess(u.drill.fen);
      expect(c.isGameOver(), u.id).toBe(false);
      expect(c.inCheck(), u.id).toBe(false);
    }
  });
});

describe('bot styles', () => {
  it('aggressive prefers checks and captures; defensive avoids leaving pieces hanging', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3';
    expect(styleScore(fen, 'c4f7', 'aggressive')).toBeGreaterThan(styleScore(fen, 'b1c3', 'aggressive'));
    // Ba6 puts the bishop where b7xa6 wins it for free.
    expect(styleScore(fen, 'b1c3', 'defensive')).toBeGreaterThan(styleScore(fen, 'c4a6', 'defensive'));
  });
});
