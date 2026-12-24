// Imports puzzles from the Lichess puzzle database (CC0, https://database.lichess.org/#puzzles) and
// re-verifies every one locally with chess.js + Stockfish before it is written to src/data/puzzles-lichess.json:
//  - the position is legal (and the side not to move is not in check);
//  - every solver move is the engine's best move at depth 16 (or a mate as fast as the best);
//  - a mate puzzle ends in checkmate; any other ends at least +2.0 for the solver.
// Input: scripts/lichess-candidates.json ([{id, fen, moves, rating, themes, url}]), Lichess format:
// `fen` is before the opponent's move, moves[0] is that move, the rest is the solution.
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { Uci, scoreOf } from './uci.mjs';

const DEPTH = 16;
const cands = JSON.parse(fs.readFileSync(new URL('./lichess-candidates.json', import.meta.url)));
const outFile = new URL('../src/data/puzzles-lichess.json', import.meta.url);
const engine = new Uci(); await engine.init();
const mv = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const out = []; const fails = [];

for (const [n, p] of cands.entries()) {
  const why = await (async () => {
    const c = new Chess();
    try { c.load(p.fen); mv(c, p.moves[0]); } catch (e) { return 'illegal setup'; }
    const parts = c.fen().split(' '); parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
    try { if (new Chess(parts.join(' ')).inCheck()) return 'side not to move in check'; } catch { /* fine */ }
    const fen = c.fen(); const solution = p.moves.slice(1);
    const solver = c.turn();
    let mateIn = null;
    for (let i = 0; i < solution.length; i++) {
      const u = solution[i];
      if (i % 2 === 0) {
        const lines = await engine.analyse(c.fen(), { depth: DEPTH, multipv: 2 });
        const best = lines[0];
        if (!best) return 'no engine line';
        if (i === 0 && best.mate !== null && best.mate > 0) mateIn = best.mate;
        if (best.move !== u) {
          // Accept an equally fast mate (the last move of a mate puzzle often has alternatives).
          const t = new Chess(c.fen()); mv(t, u);
          if (!(t.isCheckmate() || (best.mate !== null && best.mate > 0 && (await engine.analyse(t.fen(), { depth: DEPTH, multipv: 1 }))[0]?.mate === -(best.mate - 1)))) return `move ${i / 2 + 1} ${u} is not best (${best.move})`;
        }
      }
      try { mv(c, u); } catch { return `illegal solution move ${u}`; }
    }
    if (mateIn !== null) { if (!c.isCheckmate()) return 'mate line does not end in mate'; if (mateIn !== Math.ceil(solution.length / 2)) mateIn = Math.ceil(solution.length / 2); }
    else if (!c.isGameOver()) {
      const f = (await engine.analyse(c.fen(), { depth: 14, multipv: 1 }))[0];
      const forSolver = (c.turn() === solver ? 1 : -1) * scoreOf(f);
      if (forSolver < 200) return `ends at ${forSolver}cp`;
    }
    // The app's ratings are on its own scale (the hand-made puzzles start at ~600): Lichess ratings
    // run higher for the same difficulty, so they are shifted down by 250 and the original is kept.
    out.push({ id: p.id, title: '', themes: p.themes, fen, solution, mateIn, rating: Math.max(300, p.rating - 250), hint: '', explanation: '',
      source: 'lichess', lichessRating: p.rating, url: p.url, lastMove: p.moves[0], engine: { depth: DEPTH } });
    return null;
  })();
  if (why) fails.push(`${p.id}: ${why}`);
  if (n % 25 === 0) { console.log(`${n}/${cands.length} ok=${out.length} fail=${fails.length}`); fs.writeFileSync(outFile, JSON.stringify(out)); }
}
engine.quit();
fs.writeFileSync(outFile, JSON.stringify(out));
console.log(`\n${out.length} verified, ${fails.length} rejected`);
for (const f of fails) console.log('✗ ' + f);
