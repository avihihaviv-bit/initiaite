// Engine check for lesson exercises of kind "tactic": the engine's best move must be accepted,
// and every accepted move must be within 150cp (or the same mate distance) of the best move.
import { Chess } from 'chess.js';
import { Uci, scoreOf } from './uci.mjs';
import { build } from 'esbuild';

const res = await build({ entryPoints: [new URL('../src/data/lessons.ts', import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'node' });
const { LESSONS } = await import('data:text/javascript;base64,' + Buffer.from(res.outputFiles[0].text).toString('base64'));
const e = new Uci(); await e.init();
let fail = 0, checked = 0;
for (const l of LESSONS) for (const ex of l.exercises.filter((x) => x.kind === 'tactic')) {
  const c = new Chess(ex.fen);
  const lines = await e.analyse(ex.fen, { depth: 18, multipv: Math.min(5, c.moves().length) });
  const best = lines[0];
  const accUci = ex.accept.map((san) => { const m = c.move(san); c.undo(); return m.from + m.to + (m.promotion || ''); });
  const problems = [];
  if (!accUci.includes(best.move)) problems.push(`engine best ${best.move} not accepted`);
  for (const u of accUci) {
    const l2 = lines.find((x) => x.move === u);
    if (!l2) problems.push(`${u} not in engine top lines`);
    else if (best.mate !== null ? l2.mate === null || l2.mate > best.mate + 1 : scoreOf(best) - scoreOf(l2) > 150) problems.push(`${u} much worse than best`);
  }
  checked++;
  if (problems.length) { fail++; console.log(`✗ ${l.id}: ${ex.prompt}\n   ${problems.join('; ')}`); } else console.log(`✓ ${l.id}: ${ex.accept.join('/')}`);
}
e.quit();
console.log(`${checked - fail}/${checked} tactic exercises verified`);
process.exit(fail ? 1 : 0);
