// Measures every gambit with Stockfish and writes src/data/gambit-evals.json. Nothing in the app
// claims a gambit is sound or unsound except through these measured numbers.
// For each gambit: the evaluation right after the material is offered, right after it is accepted
// (when the next main-line move is a capture), and at the end of the main line — all in centipawns
// from the gambiteer's point of view. Usage: npx tsx scripts/eval-gambits.ts
import { Chess } from 'chess.js';
import fs from 'node:fs';
// @ts-expect-error plain JS helper
import { Uci, scoreOf } from './uci.mjs';
import { GAMBITS_FULL } from '../src/data/gambits';

const DEPTH = 20;
const e = new Uci(); await e.init();
async function evalFor(moves: string[], who: 'w' | 'b') {
  const c = new Chess(); for (const m of moves) c.move(m);
  if (c.isCheckmate()) return c.turn() === who ? -10000 : 10000;
  const s = Math.max(-10000, Math.min(10000, scoreOf((await e.analyse(c.fen(), { depth: DEPTH, multipv: 1 }))[0])));
  return c.turn() === who ? s : -s;
}
const out: Record<string, { offered: number; accepted: number | null; end: number; depth: number }> = {};
for (const g of GAMBITS_FULL) {
  const mv = g.main.moves; const who = g.gambit.by; const p = g.gambit.ply;
  const c = new Chess(); for (const m of mv.slice(0, p + 2)) c.move(m);
  const acceptIsCapture = c.history({ verbose: true })[p + 1]?.captured !== undefined;
  const offered = await evalFor(mv.slice(0, p + 1), who);
  const accepted = acceptIsCapture ? await evalFor(mv.slice(0, p + 2), who) : null;
  const end = await evalFor(mv, who);
  out[g.id] = { offered, accepted, end, depth: DEPTH };
  console.log(`${g.id.padEnd(18)} by ${who} offered ${offered}  accepted ${accepted}  end ${end}`);
}
e.quit();
fs.writeFileSync(new URL('../src/data/gambit-evals.json', import.meta.url), JSON.stringify(out, null, 1));
