import { Chess } from 'chess.js';
// Browser wrapper around Stockfish 18 (lite, single-threaded WASM) running in a Web Worker.
// All analysis shown in the app comes from this engine — nothing is simulated.

export interface EngineLine {
  multipv: number;
  depth: number;
  move: string; // UCI
  pv: string[];
  cp: number | null; // from side-to-move's perspective
  mate: number | null;
}

export interface AnalyseOptions {
  depth?: number;
  movetime?: number;
  multipv?: number;
  onUpdate?: (lines: EngineLine[]) => void;
}

type Job = { run: () => void };

// Resolved against the page so it works under any base path (local server or static hosting).
const ENGINE_URL = new URL('stockfish/stockfish-18-lite-single.js', document.baseURI).href;

export class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private listeners = new Set<(line: string) => void>();
  private queue: Job[] = [];
  private busy = false;
  public failed: string | null = null;

  /** Start the worker early (e.g. when a game screen opens). */
  init(): Promise<void> { return this.start(); }

  private start(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      try {
        if (typeof WebAssembly !== 'object') throw new Error('WebAssembly is not supported in this browser.');
        this.worker = new Worker(ENGINE_URL);
      } catch (e) {
        this.failed = (e as Error).message;
        reject(e);
        return;
      }
      const timeout = setTimeout(() => {
        this.failed = 'The chess engine did not start in time.';
        reject(new Error(this.failed));
      }, 20000);
      this.worker.onmessage = (ev: MessageEvent) => {
        const text = typeof ev.data === 'string' ? ev.data : String(ev.data);
        for (const line of text.split('\n')) for (const l of [...this.listeners]) l(line.trim());
      };
      this.worker.onerror = (ev) => {
        this.failed = 'Engine failed to load: ' + (ev.message || 'unknown error');
        clearTimeout(timeout);
        reject(new Error(this.failed));
      };
      const onLine = (line: string) => {
        if (line === 'uciok') {
          this.post('setoption name Hash value 32');
          this.post('isready');
        } else if (line === 'readyok') {
          this.listeners.delete(onLine);
          clearTimeout(timeout);
          resolve();
        }
      };
      this.listeners.add(onLine);
      this.post('uci');
    });
    return this.ready;
  }

  private post(cmd: string) {
    this.worker?.postMessage(cmd);
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        run: () => {
          fn().then(resolve, reject).finally(() => {
            this.busy = false;
            this.next();
          });
        },
      });
      this.next();
    });
  }

  private next() {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;
    job.run();
  }

  /** Cancel queued jobs and stop the current search (its promise resolves with what was found). */
  stop() {
    this.queue = [];
    this.post('stop');
  }

  private search(fen: string, go: string, multipv: number, setup: string[], onUpdate?: (l: EngineLine[]) => void) {
    return this.enqueue(async () => {
      await this.start();
      const lines = new Map<number, EngineLine>();
      return new Promise<{ lines: EngineLine[]; bestmove: string | null }>((resolve) => {
        const onLine = (line: string) => {
          if (line.startsWith('info') && line.includes(' pv ')) {
            const get = (k: string) => {
              const m = line.match(new RegExp(`\\b${k} (-?\\d+)`));
              return m ? Number(m[1]) : null;
            };
            const score = line.match(/score (cp|mate) (-?\d+)/);
            const pv = line.split(' pv ')[1].trim().split(/\s+/);
            const idx = get('multipv') ?? 1;
            lines.set(idx, {
              multipv: idx,
              depth: get('depth') ?? 0,
              move: pv[0],
              pv,
              cp: score && score[1] === 'cp' ? Number(score[2]) : null,
              mate: score && score[1] === 'mate' ? Number(score[2]) : null,
            });
            onUpdate?.([...lines.values()].sort((a, b) => a.multipv - b.multipv));
          } else if (line.startsWith('bestmove')) {
            this.listeners.delete(onLine);
            const bm = line.split(/\s+/)[1];
            resolve({ lines: [...lines.values()].sort((a, b) => a.multipv - b.multipv), bestmove: bm && bm !== '(none)' ? bm : null });
          }
        };
        this.listeners.add(onLine);
        for (const s of setup) this.post(s);
        this.post(`setoption name MultiPV value ${multipv}`);
        this.post(`position fen ${fen}`);
        this.post(go);
      });
    });
  }

  async analyse(fen: string, opts: AnalyseOptions = {}): Promise<EngineLine[]> {
    const go = opts.movetime ? `go movetime ${opts.movetime}` : `go depth ${opts.depth ?? 14}`;
    const res = await this.search(fen, go, opts.multipv ?? 1, ['setoption name UCI_LimitStrength value false', 'setoption name Skill Level value 20'], opts.onUpdate);
    return res.lines;
  }

  /**
   * Pick a move for a bot. Strength comes from real engine settings:
   * - 1500: Stockfish's own UCI_Elo limiter (its supported range starts around 1320).
   * - 200–1200: a shallow multi-line search, then a "human error" model — the bot usually plays a move within
   *   its tolerance of the best line, and with a level-dependent probability makes a mistake or blunder
   *   (a move that loses material by the engine's own evaluation). Not random moves.
   */
  /**
   * A human-like move for a training bot. Stockfish evaluates the candidates (MultiPV); humanbot.ts
   * chooses among them like a player of that level would (theory, recaptures, plausible mistakes).
   * `ctx.history` (SAN from the start position) enables opening theory and recapture awareness.
   */
  async botMove(fen: string, level: BotLevel, style: BotStyle = 'balanced', ctx: { history?: string[]; startFen?: string } = {}): Promise<string | null> {
    const cfg = BOT_LEVELS[level];
    const elo = cfg.approxElo + (style === 'defensive' ? 120 : 0);
    if (ctx.history && !ctx.startFen) {
      const { OPENINGS } = await import('../data/openings');
      const { gambitVerdict } = await import('../data/gambit-verdict');
      // Gambits that Stockfish measured as dubious/unsound are not used as "theory" by the bot.
      const lines = OPENINGS.filter((o) => { const v = gambitVerdict(o.id); return !v || v === 'sound' || v === 'playable'; }).flatMap((o) => [o.main.moves, ...o.variations.map((v) => v.moves), ...(elo <= 600 ? o.traps.map((t) => t.moves) : [])]);
      const book = bookMove(ctx.history, lines, elo);
      if (book) return book;
    }
    if (cfg.elo) {
      const setup = ['setoption name Skill Level value 20', 'setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${cfg.elo}`];
      const res = await this.search(fen, `go movetime ${cfg.movetime ?? 500}`, 1, setup);
      return res.bestmove;
    }
    const setup = ['setoption name UCI_LimitStrength value false', `setoption name Skill Level value ${cfg.skill}`];
    const res = await this.search(fen, `go depth ${cfg.depth}`, cfg.multipv, setup);
    const lines = res.lines.filter((l) => l.move);
    if (lines.length < 2) return res.bestmove;
    const val = (l: EngineLine) => (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate * 50 : -10000 - l.mate * 50) : l.cp ?? 0);
    // Never miss a mate in 1 at 800+ (humans at that level rarely do).
    if (lines[0].mate === 1 && cfg.approxElo >= 800) return lines[0].move;
    // Punisher: whenever the engine sees a clearly winning line (your mistake), it plays it.
    if (style === 'punisher' && val(lines[0]) >= 200 && val(lines[0]) - val(lines[1]) >= 120) return lines[0].move;
    let lastTo: string | undefined;
    if (ctx.history?.length) {
      try { const c = new Chess(ctx.startFen); for (const m of ctx.history) c.move(m); lastTo = c.history({ verbose: true }).pop()?.to; } catch { /* ignore */ }
    }
    const bias = style === 'aggressive' ? (u: string) => 1 + 0.35 * styleScore(fen, u, style) : style === 'defensive' ? (u: string) => Math.exp(0.3 * styleScore(fen, u, style)) : undefined;
    return humanPick(fen, lines.map((l) => ({ move: l.move, val: val(l) })), elo, { lastTo, bias }) ?? res.bestmove;
  }
}

export { BOT_STYLES, styleScore, type BotStyle } from './botstyle';
import { styleScore, type BotStyle } from './botstyle';
import { bookMove, humanPick } from './humanbot';

export type BotLevel = 'b200' | 'b400' | 'b600' | 'i800' | 'i1000' | 'a1200' | 'a1500';

interface BotCfg { label: string; group: string; approxElo: number; skill: number; depth: number; multipv: number; tolerance: number; mistake: number; blunder: number; elo?: number; movetime?: number; blurb: string }
export const BOT_LEVELS: Record<BotLevel, BotCfg> = {
  b200: { label: 'מתחיל 200', group: 'מתחילים', approxElo: 200, skill: 0, depth: 2, multipv: 10, tolerance: 220, mistake: 0.25, blunder: 0.3, blurb: 'טועה הרבה ומשאיר כלים תלויים. מצוין לתרגל לקיחת כלים חינם ומט.' },
  b400: { label: 'מתחיל 400', group: 'מתחילים', approxElo: 400, skill: 0, depth: 3, multipv: 8, tolerance: 160, mistake: 0.22, blunder: 0.2, blurb: 'מכיר את החוקים, אבל לא תמיד רואה איומים.' },
  b600: { label: 'מתחיל 600', group: 'מתחילים', approxElo: 600, skill: 2, depth: 4, multipv: 6, tolerance: 110, mistake: 0.18, blunder: 0.12, blurb: 'שומר על הכלים יותר טוב, אבל נופל למזלגות ונעיצות.' },
  i800: { label: 'בינוני 800', group: 'בינוני', approxElo: 800, skill: 4, depth: 5, multipv: 5, tolerance: 80, mistake: 0.14, blunder: 0.07, blurb: 'רואה טקטיקות פשוטות ומעניש טעויות גסות.' },
  i1000: { label: 'בינוני 1000', group: 'בינוני', approxElo: 1000, skill: 6, depth: 6, multipv: 4, tolerance: 55, mistake: 0.1, blunder: 0.04, blurb: 'משחק יציב. צריך תוכנית כדי לנצח אותו.' },
  a1200: { label: 'מתקדם 1200', group: 'מתקדם', approxElo: 1200, skill: 9, depth: 8, multipv: 3, tolerance: 35, mistake: 0.06, blunder: 0.02, blurb: 'טועה לעיתים רחוקות. טקטיקות של 2–3 מהלכים.' },
  a1500: { label: 'מתקדם 1500', group: 'מתקדם', approxElo: 1500, skill: 20, depth: 0, multipv: 1, tolerance: 0, mistake: 0, blunder: 0, elo: 1500, movetime: 500, blurb: 'Stockfish עם מגביל ה־Elo הרשמי שלו (1500). היעד שלכם!' },
};
/** Old saved level names → new ones. */
export const LEGACY_BOT: Record<string, BotLevel> = { beginner: 'b400', easy: 'i800', intermediate: 'a1500', advanced: 'a1500', expert: 'a1500' };

let analysisEngine: Engine | null = null;
let playEngine: Engine | null = null;
export const getAnalysisEngine = () => (analysisEngine ??= new Engine());
export const getPlayEngine = () => (playEngine ??= new Engine());

/** Convert an engine score to White's perspective in centipawns (mate → ±10000-ish). */
export function whiteScore(line: Pick<EngineLine, 'cp' | 'mate'> | undefined, sideToMove: 'w' | 'b'): number {
  if (!line) return 0;
  const s = line.mate !== null ? (line.mate > 0 ? 10000 - line.mate * 10 : line.mate === 0 ? -10000 : -10000 - line.mate * 10) : line.cp ?? 0;
  return sideToMove === 'w' ? s : -s;
}

export function formatScore(line: Pick<EngineLine, 'cp' | 'mate'> | undefined, sideToMove: 'w' | 'b'): string {
  if (!line) return '–';
  if (line.mate !== null) {
    const m = sideToMove === 'w' ? line.mate : -line.mate;
    return m === 0 ? '#' : m > 0 ? `#${m}` : `#-${Math.abs(m)}`;
  }
  const v = (sideToMove === 'w' ? line.cp! : -line.cp!) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(2);
}
