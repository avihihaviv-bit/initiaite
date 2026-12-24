import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { knightDistance, knightMoves, knightTask, knightFen, hangingQuiz, dailyIndex, achievements } from './trainers';

describe('trainers', () => {
  it('knight distances are correct', () => {
    expect(knightDistance('a1', 'b3')).toBe(1);
    expect(knightDistance('a1', 'h8')).toBe(6);
    expect(knightDistance('a1', 'b2')).toBe(4); // the famous corner case
    expect(knightMoves('a1').sort()).toEqual(['b3', 'c2']);
  });
  it('knight tasks are reachable and their FENs legal', () => {
    for (let i = 0; i < 50; i++) {
      const t = knightTask();
      expect(t.min).toBeGreaterThanOrEqual(2);
      const c = new Chess(knightFen(t.from, t.to));
      expect(c.get(t.from as never)).toEqual({ type: 'n', color: 'w' });
      expect(c.isCheck()).toBe(false);
    }
  });
  it('hanging quiz finds a free piece', () => {
    // White to move; the black knight on e5 is attacked by the d4 pawn and undefended.
    const q = hangingQuiz('4k3/8/8/4n3/3P4/8/8/4K3 w - - 0 1')!;
    expect(q.answer).toEqual(['e5']);
  });
  it('daily index is stable and in range', () => {
    expect(dailyIndex('2026-12-24', 100)).toBe(dailyIndex('2026-12-24', 100));
    expect(dailyIndex('2026-12-25', 100)).toBeLessThan(100);
  });
  it('achievements come from real data', () => {
    const a = achievements({ attempts: [], games: [{ outcome: 'win', botElo: 400 }], streak: 0, sessions: 0, thinkCount: 0, endgamesDone: 0, openingsDone: 0 });
    expect(a.find((x) => x.id === 'b400')!.done).toBe(true);
    expect(a.find((x) => x.id === 'p10')!.done).toBe(false);
  });
});

import { validateBackup } from './backup';
describe('backup', () => {
  it('accepts a real backup and rejects junk', () => {
    const progress = JSON.stringify({ state: { attempts: [], profile: { name: 'x' } }, version: 4 });
    expect(validateBackup(JSON.stringify({ app: 'chessmind', v: 1, progress })).ok).toBe(true);
    expect(validateBackup('nope').ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'other', progress })).ok).toBe(false);
    expect(validateBackup(JSON.stringify({ app: 'chessmind', progress: '{"state":{}}' })).ok).toBe(false);
  });
});
