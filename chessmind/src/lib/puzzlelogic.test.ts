import { describe, it, expect } from 'vitest';
import { judge, pickPuzzle, inDifficulty } from './puzzlelogic';
import { ALL_PUZZLES } from '../data/puzzles';
import type { EngineLine } from './engine';
const line = (cp: number | null, mate: number | null = null): EngineLine => ({ multipv: 1, depth: 14, move: 'e2e4', pv: [], cp, mate });

describe('judging a different move', () => {
  it('accepts equal moves, lets good ones retry, rejects bad ones', () => {
    expect(judge(line(-500), 520, null)).toBe('accept');
    expect(judge(line(-300), 520, null)).toBe('soft');
    expect(judge(line(-100), 520, null)).toBe('wrong');
    expect(judge(line(300), 520, null)).toBe('wrong');
    expect(judge(undefined, 520, null)).toBe('wrong');
  });
  it('in mate puzzles accepts only a mate that is as fast', () => {
    expect(judge(line(null, -1), null, 1)).toBe('accept');
    expect(judge(line(null, -3), null, 1)).toBe('soft');
    expect(judge(line(-900), null, 1)).toBe('soft');
    expect(judge(line(-900), null, 0)).toBe('soft');
    expect(judge(line(null, 2), null, 1)).toBe('wrong');
  });
});
describe('choosing a puzzle', () => {
  const pool = [1, 2, 3].map((n) => ({ id: 'p' + n, rating: 500 }));
  it('does not repeat until the pool is used up', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) { const p = pickPuzzle(pool, { target: 500, seen, attempts: [] })!; expect(seen.has(p.id)).toBe(false); seen.add(p.id); }
    expect(pickPuzzle(pool, { target: 500, seen, attempts: [] })).not.toBeNull();
  });
  it('does not bring back a puzzle that was just missed', () => {
    for (let i = 0; i < 20; i++) expect(pickPuzzle(pool, { target: 500, seen: new Set(), attempts: [{ id: 'p1', solved: false }, { id: 'p2', solved: true }] })!.id).toBe('p3');
  });
  it('every difficulty has plenty of puzzles', () => {
    for (const d of ['easy', 'medium', 'hard'] as const) expect(ALL_PUZZLES.filter((p) => inDifficulty(p, d)).length).toBeGreaterThan(100);
  });
});
describe('puzzle data', () => {
  it('every puzzle ends on the player\'s move and has text', () => {
    for (const p of ALL_PUZZLES) { expect(p.solution.length % 2, p.id).toBe(1); expect(p.hint && p.explanation && p.title, p.id).toBeTruthy(); }
  });
});
