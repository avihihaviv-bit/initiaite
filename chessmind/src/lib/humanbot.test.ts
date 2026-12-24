import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { humanPick, plausibility, bookMove, temperature } from './humanbot';
import { OPENINGS } from '../data/openings';

const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };
const LINES = OPENINGS.flatMap((o) => [o.main.moves, ...o.variations.map((v) => v.moves)]);

describe('human-like bot', () => {
  it('recaptures are far more plausible than quiet moves', () => {
    // 1.e4 d5 2.exd5 — Black recaptures Qxd5 / considers Nf6
    const c = new Chess(); c.move('e4'); c.move('d5'); c.move('exd5');
    expect(plausibility(c.fen(), 'd8d5', 600, 'd5')).toBeGreaterThan(plausibility(c.fen(), 'g8f6', 600, 'd5') * 2);
  });
  it('stronger levels drift less from the best move', () => {
    const fen = new Chess().fen();
    const cands = [{ move: 'e2e4', val: 30 }, { move: 'a2a3', val: -60 }];
    let weak = 0, strong = 0;
    for (let i = 0; i < 400; i++) { const r = () => (i + 0.5) / 400; if (humanPick(fen, cands, 200, { rnd: r }) === 'a2a3') weak++; if (humanPick(fen, cands, 1200, { rnd: r }) === 'a2a3') strong++; }
    expect(weak).toBeGreaterThan(strong);
    expect(temperature(200)).toBeGreaterThan(temperature(1200));
  });
  it('a free piece hanging on its new square is rarely chosen at 1000', () => {
    // White knight could go to d5 where the e6 pawn takes it for free.
    const fen = '4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1';
    expect(plausibility(fen, 'c3d5', 1000)).toBeLessThan(plausibility(fen, 'c3e4', 1000));
  });
  it('plays legal opening theory from the app lines', () => {
    const u = bookMove(['e4', 'e5', 'Nf3'], LINES, 1000, seq([0, 0.5]))!;
    expect(u).toBeTruthy();
    const c = new Chess(); c.move('e4'); c.move('e5'); c.move('Nf3');
    expect(() => c.move({ from: u.slice(0, 2), to: u.slice(2, 4) })).not.toThrow();
    expect(bookMove(['e4', 'e5', 'Nf3'], LINES, 200, seq([0]))).toBeNull(); // a 200 player knows only ~2 plies
    expect(bookMove(['a4', 'h5', 'Ra3'], LINES, 1200, seq([0]))).toBeNull(); // off-book
  });
});
