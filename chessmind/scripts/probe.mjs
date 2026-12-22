import { Uci } from './uci.mjs';
import { Chess } from 'chess.js';
const e = new Uci(); await e.init();
for (const fen of process.argv.slice(2)) {
  try { new Chess(fen); } catch (err) { console.log('ILLEGAL', fen, err.message); continue; }
  const r = await e.analyse(fen, { depth: 20, multipv: 3 });
  console.log(fen); for (const l of r) console.log('   ', l.move, l.mate !== null ? `#${l.mate}` : l.cp, l.pv.slice(0, 8).join(' '));
}
e.quit();
