import { describe, it, expect } from 'vitest';
import { mergeMoves, encodeGame, decodeGame, replay } from './friendgame';

describe('friend game sync', () => {
  it('accepts exactly the opponent appending their own legal move', () => {
    expect(mergeMoves(['e2e4'], ['e2e4', 'e7e5'], 'b')).toEqual(['e2e4', 'e7e5']);
  });
  it('rejects illegal moves, moves of the wrong colour and rewritten history', () => {
    expect(mergeMoves(['e2e4'], ['e2e4', 'e7e4'], 'b')).toBeNull(); // illegal
    expect(mergeMoves([], ['e2e4'], 'b')).toBeNull(); // black may not play white's move
    expect(mergeMoves(['e2e4', 'e7e5'], ['d2d4', 'e7e5', 'g1f3'], 'w')).toBeNull(); // history changed
    expect(mergeMoves(['e2e4'], ['e2e4'], 'b')).toBeNull(); // nothing new
    expect(mergeMoves(['e2e4'], 'junk', 'b')).toBeNull();
  });
  it('round-trips a game code, including Hebrew names, and validates moves', () => {
    const code = encodeGame({ v: 1, id: 'abc', w: 'אבי', b: 'דני', m: 'e2e4 e7e5 g1f3' });
    const d = decodeGame('בוא נשחק! הקוד: ' + code);
    expect('game' in d && d.game.b).toBe('דני');
    expect('chess' in d && d.chess.history()).toEqual(['e4', 'e5', 'Nf3']);
    const bad = encodeGame({ v: 1, id: 'x', w: 'a', b: 'b', m: 'e2e5' });
    expect('error' in decodeGame(bad)).toBe(true);
    expect('error' in decodeGame('hello')).toBe(true);
  });
  it('replay refuses malformed UCI', () => {
    expect(replay(['e2e4', 'zz'])).toBeNull();
  });
});
