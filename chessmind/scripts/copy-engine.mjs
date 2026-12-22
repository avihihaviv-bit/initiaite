// Copies the single-threaded lite Stockfish build into public/ so the browser can load it as a Web Worker.
import fs from 'node:fs';
const src = new URL('../node_modules/stockfish/bin/', import.meta.url);
const dst = new URL('../public/stockfish/', import.meta.url);
fs.mkdirSync(dst, { recursive: true });
for (const f of ['stockfish-18-lite-single.js', 'stockfish-18-lite-single.wasm']) {
  const to = new URL(f, dst);
  if (!fs.existsSync(to) || fs.statSync(to).size !== fs.statSync(new URL(f, src)).size) fs.copyFileSync(new URL(f, src), to);
}
console.log('Stockfish copied to public/stockfish/');
