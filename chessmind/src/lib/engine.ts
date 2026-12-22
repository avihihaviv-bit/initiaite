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

  /** Pick a move for a bot. Strength is controlled with real engine options, not random fakery. */
  async botMove(fen: string, level: BotLevel): Promise<string | null> {
    const cfg = BOT_LEVELS[level];
    const setup = cfg.elo
      ? ['setoption name Skill Level value 20', 'setoption name UCI_LimitStrength value true', `setoption name UCI_Elo value ${cfg.elo}`]
      : ['setoption name UCI_LimitStrength value false', `setoption name Skill Level value ${cfg.skill}`];
    const go = cfg.movetime ? `go movetime ${cfg.movetime}` : `go depth ${cfg.depth}`;
    const res = await this.search(fen, go, cfg.multipv, setup);
    // Weaker bots sometimes choose among their top candidate lines (weighted toward the best).
    if (cfg.multipv > 1 && res.lines.length > 1 && Math.random() < cfg.variety) {
      const pick = res.lines[Math.floor(Math.random() * res.lines.length)];
      return pick.move;
    }
    return res.bestmove;
  }
}

export type BotLevel = 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert';

export const BOT_LEVELS: Record<BotLevel, { label: string; approxElo: number; skill: number; depth: number; movetime?: number; elo?: number; multipv: number; variety: number; blurb: string }> = {
  beginner: { label: 'Beginner', approxElo: 500, skill: 0, depth: 1, multipv: 5, variety: 0.55, blurb: 'Makes frequent mistakes. Great for practising checkmates and basic tactics.' },
  easy: { label: 'Easy', approxElo: 900, skill: 3, depth: 3, multipv: 3, variety: 0.3, blurb: 'Knows the basics but leaves pieces hanging now and then.' },
  intermediate: { label: 'Intermediate', approxElo: 1400, skill: 20, depth: 0, movetime: 400, elo: 1400, multipv: 1, variety: 0, blurb: 'Stockfish limited to ~1400 Elo. Solid club-player level.' },
  advanced: { label: 'Advanced', approxElo: 1900, skill: 20, depth: 0, movetime: 700, elo: 1900, multipv: 1, variety: 0, blurb: 'Stockfish limited to ~1900 Elo. Punishes tactical errors.' },
  expert: { label: 'Expert', approxElo: 2600, skill: 20, depth: 0, movetime: 1200, elo: 2600, multipv: 1, variety: 0, blurb: 'Stockfish at ~2600 Elo. Expect to be outplayed — learn from the review.' },
};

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
