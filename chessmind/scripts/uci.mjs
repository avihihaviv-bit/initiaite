// Minimal UCI driver for the Node build of Stockfish (used by content verification scripts).
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.join(here, '..', 'node_modules', 'stockfish', 'bin', 'stockfish-18-lite-single.js');

export class Uci {
  constructor() {
    this.proc = spawn(process.execPath, [ENGINE], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.buf = '';
    this.listeners = [];
    this.proc.stdout.on('data', (d) => {
      this.buf += d.toString();
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        for (const l of [...this.listeners]) l(line);
      }
    });
  }
  send(cmd) { this.proc.stdin.write(cmd + '\n'); }
  waitFor(pred) {
    return new Promise((res) => {
      const l = (line) => { if (pred(line)) { this.listeners = this.listeners.filter((x) => x !== l); res(line); } };
      this.listeners.push(l);
    });
  }
  async init() {
    this.send('uci'); await this.waitFor((l) => l === 'uciok');
    this.send('setoption name Hash value 64');
    this.send('isready'); await this.waitFor((l) => l === 'readyok');
  }
  /** Returns [{move, cp, mate, pv}] sorted by multipv index (from side-to-move's view). */
  async analyse(fen, { depth = 18, multipv = 3 } = {}) {
    this.send('ucinewgame');
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send('isready'); await this.waitFor((l) => l === 'readyok');
    const lines = {};
    const l = (line) => {
      if (!line.startsWith('info') || !line.includes(' pv ')) return;
      const m = line.match(/multipv (\d+)/); const idx = m ? +m[1] : 1;
      const sc = line.match(/score (cp|mate) (-?\d+)/);
      const pv = line.split(' pv ')[1].split(' ');
      lines[idx] = { move: pv[0], pv, cp: sc[1] === 'cp' ? +sc[2] : null, mate: sc[1] === 'mate' ? +sc[2] : null };
    };
    this.listeners.push(l);
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}`);
    await this.waitFor((x) => x.startsWith('bestmove'));
    this.listeners = this.listeners.filter((x) => x !== l);
    return Object.keys(lines).sort((a, b) => a - b).map((k) => lines[k]);
  }
  quit() { this.send('quit'); this.proc.kill(); }
}

/** Score in centipawns from side to move; mate mapped to large values. */
export function scoreOf(line) {
  if (!line) return -100000;
  if (line.mate !== null) return line.mate > 0 ? 100000 - line.mate * 100 : -100000 - line.mate * 100;
  return line.cp;
}
