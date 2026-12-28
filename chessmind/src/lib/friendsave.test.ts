import { describe, it, expect } from 'vitest';
import { acceptReply, parseLink, parseLocal } from './friendsave';
import { decodeGame, encodeGame } from './friendgame';

const local = { moves: ['e2e4', 'e7e5'], names: { w: 'A', b: 'B' }, me: 'w', tc: 'none', left: { w: 0, b: 0 }, flip: true };
const code = (m: string, id = 'abc') => encodeGame({ v: 1, id, w: 'A', b: 'B', m });
const dec = (c: string) => { const d = decodeGame(c); if ('error' in d) throw new Error(d.error); return d; };
describe('saved friend games', () => {
  it('restores a same-device game and rejects damaged, illegal, empty or finished ones', () => {
    expect(parseLocal(JSON.stringify(local))!.chess.history()).toEqual(['e4', 'e5']);
    for (const bad of [null, '{', JSON.stringify({ ...local, moves: [] }), JSON.stringify({ ...local, moves: ['e2e5'] }), JSON.stringify({ ...local, names: null }), JSON.stringify({ ...local, moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'] })]) expect(parseLocal(bad)).toBeNull();
  });
  it('restores a code game and rejects a broken code', () => {
    expect(parseLink(JSON.stringify({ code: code('e2e4'), me: 'w', moved: true }))).toMatchObject({ me: 'w', moved: true });
    expect(parseLink(JSON.stringify({ code: code('e2e5'), me: 'w' }))).toBeNull();
  });
  it('accepts only a reply that continues the same game', () => {
    expect(acceptReply(['e2e4'], 'abc', dec(code('e2e4 e7e5')))).toBeNull();
    expect(acceptReply(['e2e4'], 'abc', dec(code('e2e4')))).toBeTruthy();
    expect(acceptReply(['e2e4'], 'abc', dec(code('d2d4 e7e5')))).toBeTruthy();
    expect(acceptReply(['e2e4'], 'abc', dec(code('e2e4 e7e5', 'zzz')))).toBeTruthy();
  });
});
