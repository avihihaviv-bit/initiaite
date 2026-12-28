import { describe, it, expect } from 'vitest';
import { botDelay, restore, type ActiveGame } from './activegame';

const base: ActiveGame = { v: 1, moves: ['e4', 'e5', 'Nf3'], level: 'b400', style: 'balanced', userColor: 'w', tc: 'none', hints: 0, guardStops: 0 };
describe('bot pace', () => {
  it('waits the chosen time, and less only when its clock is short', () => {
    expect(botDelay(10)).toBe(10000);
    expect(botDelay(10, 600_000)).toBe(10000);
    expect(botDelay(10, 50_000)).toBe(2000);
    expect(botDelay(10, 100)).toBe(150);
  });
});
describe('saved game', () => {
  it('restores the exact position', () => {
    expect(restore(JSON.stringify(base))!.game.history()).toEqual(base.moves);
  });
  it('rejects damaged, illegal, empty and finished games', () => {
    expect(restore(null)).toBeNull();
    expect(restore('{oops')).toBeNull();
    expect(restore(JSON.stringify({ ...base, moves: [] }))).toBeNull();
    expect(restore(JSON.stringify({ ...base, moves: ['e4', 'Ke4'] }))).toBeNull();
    expect(restore(JSON.stringify({ ...base, moves: ['f3', 'e5', 'g4', 'Qh4#'] }))).toBeNull();
  });
});
