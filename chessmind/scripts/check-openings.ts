// Soundness check for opening lines: for every move of every main line and variation, compare the
// engine evaluation before and after the move (from the mover's point of view). A drop of more than
// LIMIT centipawns is reported, unless the opening is a known gambit (the sacrifice is the point).
// Usage: npx tsx scripts/check-openings.ts [openingId ...]
import { Chess } from 'chess.js';
// @ts-expect-error plain JS helper
import { Uci, scoreOf } from './uci.mjs';
import { OPENINGS } from '../src/data/openings';

const LIMIT = 150;
const DEPTH = 13;
import { GAMBIT_IDS } from '../src/data/gambits';
const GAMBIT_OK = new Set(['kings-gambit', 'vienna', ...GAMBIT_IDS]);
const only = process.argv.slice(2);

const e = new Uci(); await e.init();
const cache = new Map<string, number>();
async function evalFen(fen: string): Promise<number> {
  if (cache.has(fen)) return cache.get(fen)!;
  const c = new Chess(fen);
  let v: number;
  if (c.isCheckmate()) v = -100000; else if (c.isDraw()) v = 0;
  else v = scoreOf((await e.analyse(fen, { depth: DEPTH, multipv: 1 }))[0]);
  cache.set(fen, v); return v;
}
let flagged = 0; let checked = 0;
for (const o of OPENINGS) {
  if (only.length && !only.includes(o.id)) continue;
  const lines = [{ name: 'main', moves: o.main.moves }, ...o.variations.map((v) => ({ name: v.name, moves: v.moves }))];
  for (const l of lines) {
    const c = new Chess();
    for (let i = 0; i < l.moves.length; i++) {
      const before = await evalFen(c.fen()); // side to move's view
      c.move(l.moves[i]);
      const after = -(await evalFen(c.fen())); // back to the mover's view
      checked++;
      const loss = Math.min(before, 3000) - Math.min(after, 3000);
      if (loss > LIMIT && !GAMBIT_OK.has(o.id)) { flagged++; console.log(`✗ ${o.id} [${l.name}] ply ${i} ${l.moves[i]}: ${before} → ${after}`); }
    }
    const final = await evalFen(c.fen());
    console.log(`  ${o.id.padEnd(16)} ${l.name.slice(0, 28).padEnd(28)} end eval (side to move) ${final}`);
  }
}
console.log(`${checked} moves checked, ${flagged} flagged`);
e.quit();
