// Verifies every puzzle with chess.js (legality) and Stockfish (solution correctness),
// then writes src/data/puzzles.json. Run: npm run verify:puzzles
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { Uci, scoreOf } from './uci.mjs';
import { sources } from './puzzle-sources.mjs';

const DEPTH = 20;
const MARGIN = 150; // centipawns between best and second-best first move for non-mate puzzles
const uciOf = (m) => m.from + m.to + (m.promotion || '');
const engine = new Uci();
await engine.init();
const out = []; const failures = [];

for (const src of sources) {
  const c = new Chess();
  try {
    if (src.fen) c.load(src.fen); else for (const m of src.moves) c.move(m);
  } catch (e) { failures.push(`${src.id}: illegal setup (${e.message})`); continue; }
  const startFen = c.fen();
  { // the side NOT to move must not be in check (chess.js accepts such FENs)
    const parts = startFen.split(' '); parts[1] = parts[1] === 'w' ? 'b' : 'w'; parts[3] = '-';
    let other; try { other = new Chess(parts.join(' ')); } catch { other = null; }
    if (other && other.inCheck()) { failures.push(`${src.id}: illegal — side not to move is in check`); continue; }
  }
  let firstMove;
  try { firstMove = c.move(src.first); c.undo(); } catch { failures.push(`${src.id}: intended move ${src.first} is illegal`); continue; }
  const lines = await engine.analyse(startFen, { depth: DEPTH, multipv: 3 });
  const best = lines[0];
  if (!best) { failures.push(`${src.id}: engine returned no lines`); continue; }
  const firstUci = uciOf(firstMove);
  const mineLine = lines.find((l) => l.move === firstUci);
  // Long forced mates in untagged puzzles (e.g. a pawn race) are taught as "win material" puzzles, not as mate in N.
  const isMate = best.mate !== null && best.mate > 0 && (best.mate <= 4 || src.themes.some((t) => /^mateIn\d$/.test(t)));
  let mateIn = null;
  if (isMate) {
    if (!mineLine || mineLine.mate !== best.mate) { failures.push(`${src.id}: engine prefers ${best.move} (#${best.mate}); ${src.first} gives ${mineLine ? (mineLine.mate ?? mineLine.cp) : 'not in top 3'}`); continue; }
    mateIn = best.mate;
    const tag = src.themes.find((t) => /^mateIn\d$/.test(t));
    if (tag && +tag.slice(6) !== mateIn) { failures.push(`${src.id}: tagged ${tag} but engine finds mate in ${mateIn}`); continue; }
  } else {
    if (best.move !== firstUci) { failures.push(`${src.id}: engine best ${best.move} (${best.cp}) ≠ ${src.first}`); continue; }
    const margin = scoreOf(lines[0]) - scoreOf(lines[1]);
    if (lines[1] && margin < MARGIN) { failures.push(`${src.id}: not unique (margin ${margin}cp vs ${lines[1].move})`); continue; }
  }
  // Build the solution line: user plays engine-best moves, opponent replies with engine-best defence.
  const solution = [firstUci];
  c.move(firstMove.san);
  const userPlies = isMate ? mateIn : (src.userMoves ?? 2);
  let userCount = 1; let ok = true;
  while (!c.isGameOver() && userCount < userPlies) {
    const reply = (await engine.analyse(c.fen(), { depth: DEPTH, multipv: 1 }))[0];
    if (!reply) break;
    c.move({ from: reply.move.slice(0, 2), to: reply.move.slice(2, 4), promotion: reply.move[4] });
    solution.push(reply.move);
    if (c.isGameOver()) break;
    const next = (await engine.analyse(c.fen(), { depth: DEPTH, multipv: 2 }));
    // For a non-mate follow-up, require it to be clearly best too, otherwise stop the line here.
    if (!isMate && next[1] && scoreOf(next[0]) - scoreOf(next[1]) < MARGIN) { solution.pop(); c.undo(); break; }
    c.move({ from: next[0].move.slice(0, 2), to: next[0].move.slice(2, 4), promotion: next[0].move[4] });
    solution.push(next[0].move); userCount++;
  }
  if (isMate && !c.isCheckmate()) { ok = false; failures.push(`${src.id}: solution line does not end in checkmate`); }
  if (!ok) continue;
  // Optional illustrative follow-up (e.g. "what if the opponent takes the bait?"): must be legal and
  // the engine must confirm the solver stays clearly better at its end.
  let followUp;
  if (src.followUp) {
    const f = new Chess(startFen);
    for (const u of solution.slice(0, src.followUp.after)) f.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    const solver = new Chess(startFen).turn();
    try { for (const m of src.followUp.moves) f.move(m); } catch (e) { failures.push(`${src.id}: illegal follow-up (${e.message})`); continue; }
    const fl = (await engine.analyse(f.fen(), { depth: 16, multipv: 1 }))[0];
    const forSolver = (f.turn() === solver ? 1 : -1) * scoreOf(fl);
    if (forSolver < MARGIN) { failures.push(`${src.id}: follow-up ends at ${forSolver}cp for the solver`); continue; }
    followUp = { ...src.followUp, engine: forSolver };
  }
  const finalEval = isMate ? null : (await engine.analyse(c.fen(), { depth: 16, multipv: 1 }))[0];
  const userMovesN = Math.ceil(solution.length / 2);
  const rating = src.rating ?? Math.round(600 + (isMate ? mateIn - 1 : userMovesN) * 280 + (src.themes.includes('opening') ? 100 : 0) + (src.themes.includes('sacrifice') ? 150 : 0) + (src.themes.includes('defensiveMove') ? 300 : 0) + (src.themes.includes('endgame') ? 150 : 0));
  out.push({ id: src.id, title: src.title, themes: src.themes, fen: startFen, solution, mateIn, rating, hint: src.hint, explanation: src.explanation, ...(followUp ? { followUp } : {}),
    engine: { depth: DEPTH, bestScore: isMate ? `#${mateIn}` : best.cp, finalScore: finalEval ? (finalEval.mate !== null ? `#${finalEval.mate}` : finalEval.cp) : null } });
  console.log(`✓ ${src.id.padEnd(26)} ${isMate ? '#' + mateIn : (best.cp + 'cp')}  ${solution.join(' ')}`);
}
engine.quit();
fs.writeFileSync(new URL('../src/data/puzzles.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n${out.length} verified, ${failures.length} failed`);
for (const f of failures) console.log('✗ ' + f);
process.exit(failures.length ? 1 : 0);
