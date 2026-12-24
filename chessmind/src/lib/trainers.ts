// Pure logic for the quick trainers (coordinates, knight routes, "what's hanging?", achievements, puzzle of the day).
import { Chess } from 'chess.js';
import { hangingSquares } from './scan';

export const FILES = 'abcdefgh';
export const ALL_SQUARES = Array.from({ length: 64 }, (_, i) => FILES[i % 8] + (Math.floor(i / 8) + 1));
export const randomSquare = (not?: string) => { let s; do s = ALL_SQUARES[Math.floor(Math.random() * 64)]; while (s === not); return s; };

const sq = (s: string) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const;
const name = (f: number, r: number) => FILES[f] + (r + 1);
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

export function knightMoves(s: string): string[] {
  const [f, r] = sq(s);
  return KN.map(([a, b]) => [f + a, r + b]).filter(([x, y]) => x >= 0 && x < 8 && y >= 0 && y < 8).map(([x, y]) => name(x, y));
}

/** Fewest knight moves from a to b, avoiding `blocked` squares (BFS; -1 if unreachable). */
export function knightDistance(a: string, b: string, blocked: Set<string> = new Set()): number {
  if (a === b) return 0;
  const seen = new Set([a]); let frontier = [a];
  for (let d = 1; frontier.length && d < 64; d++) {
    const next: string[] = [];
    for (const s of frontier) for (const t of knightMoves(s)) {
      if (seen.has(t) || blocked.has(t)) continue;
      if (t === b) return d;
      seen.add(t); next.push(t);
    }
    frontier = next;
  }
  return -1;
}

/** A knight-route task with a guaranteed reachable target 2–5 moves away. */
export function knightTask(): { from: string; to: string; min: number } {
  for (;;) {
    const from = randomSquare(); const to = randomSquare(from);
    const min = knightDistance(from, to);
    if (min >= 2 && min <= 5) return { from, to, min };
  }
}

/** FEN with only a white knight on `s` (kings far away so the position is legal for the board). */
export function knightFen(s: string, target: string): string {
  const c = new Chess(); c.clear();
  const kings = ALL_SQUARES.filter((x) => x !== s && x !== target && !knightMoves(s).includes(x));
  // Two kings not adjacent to each other.
  const wk = kings[0]; const bk = kings.find((x) => Math.max(Math.abs(sq(x)[0] - sq(wk)[0]), Math.abs(sq(x)[1] - sq(wk)[1])) > 1 && x !== wk)!;
  c.put({ type: 'k', color: 'w' }, wk as never); c.put({ type: 'k', color: 'b' }, bk as never); c.put({ type: 'n', color: 'w' }, s as never);
  return c.fen();
}

/**
 * "What's hanging?" quiz from a real position: the side to move's opponent pieces that can be won
 * (per scan.hangingSquares, which counts attackers vs defenders by value). Returns null if nothing hangs.
 */
export function hangingQuiz(fen: string): { fen: string; side: 'w' | 'b'; answer: string[] } | null {
  const c = new Chess(fen);
  const victim = c.turn() === 'w' ? 'b' : 'w';
  const answer = hangingSquares(fen, victim).filter((s) => (c.get(s as never) as { type: string } | undefined)?.type !== 'k');
  return { fen, side: c.turn(), answer };
}

/** Deterministic pick for a date (same puzzle for everybody on that day). */
export function dailyIndex(day: string, n: number): number {
  let h = 2166136261;
  for (const ch of day) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % n;
}

// ---------------------------------------------------------------- achievements

export interface AchievementInput {
  attempts: { solved: boolean; ts: number; ms?: number }[];
  games: { outcome: string; botElo: number; friend?: string; accuracy?: number; blunders?: number; assists?: unknown }[];
  streak: number; sessions: number; thinkCount: number; endgamesDone: number; openingsDone: number;
}
export interface Achievement { id: string; icon: string; title: string; how: string; done: boolean; progress?: [number, number] }

export function achievements(s: AchievementInput): Achievement[] {
  const solved = s.attempts.filter((a) => a.solved).length;
  const wins = s.games.filter((g) => g.outcome === 'win');
  const botWin = (elo: number) => wins.some((g) => !g.friend && g.botElo >= elo && !g.assists);
  const bestRun = (() => { let best = 0, cur = 0; for (const a of [...s.attempts].sort((x, y) => x.ts - y.ts)) { cur = a.solved ? cur + 1 : 0; best = Math.max(best, cur); } return best; })();
  const fast = s.attempts.filter((a) => a.solved && a.ms !== undefined && a.ms < 10_000).length;
  const clean = s.games.some((g) => g.blunders === 0 && g.outcome !== 'abandoned');
  const acc80 = s.games.some((g) => (g.accuracy ?? 0) >= 80);
  const L = (id: string, icon: string, title: string, how: string, have: number, need: number): Achievement => ({ id, icon, title, how, done: have >= need, progress: [Math.min(have, need), need] });
  return [
    L('p10', '🧩', 'פותר מתחיל', 'פתרו 10 חידות', solved, 10),
    L('p100', '🧠', 'מאה חידות', 'פתרו 100 חידות', solved, 100),
    L('p500', '🏛️', 'מכונת חידות', 'פתרו 500 חידות', solved, 500),
    L('run10', '🔥', 'רצף של 10', '10 חידות נכונות ברצף', bestRun, 10),
    L('fast20', '⚡', 'עין חדה', '20 חידות שנפתרו בפחות מ־10 שניות', fast, 20),
    L('streak3', '📅', '3 ימים ברצף', 'התאמנו 3 ימים ברצף', s.streak, 3),
    L('streak7', '🗓️', 'שבוע מלא', 'התאמנו 7 ימים ברצף', s.streak, 7),
    L('sess10', '⏱️', 'מתמיד', 'סיימו 10 אימונים יומיים', s.sessions, 10),
    L('think10', '🔍', 'חושב כמו מאסטר', 'סיימו 10 תרגילי חשיבה', s.thinkCount, 10),
    L('eg', '👑', 'מלך הסיומים', 'נצחו 4 תרגילי סיום', s.endgamesDone, 4),
    L('op3', '📖', 'רפרטואר ראשון', 'למדו 3 פתיחות', s.openingsDone, 3),
    { id: 'b400', icon: '🤖', title: 'ניצחון על בוט 400', how: 'נצחו את בוט 400 בלי עזרים', done: botWin(400) },
    { id: 'b800', icon: '🦾', title: 'ניצחון על בוט 800', how: 'נצחו את בוט 800 בלי עזרים', done: botWin(800) },
    { id: 'b1200', icon: '🏆', title: 'ניצחון על בוט 1200', how: 'נצחו את בוט 1200 בלי עזרים', done: botWin(1200) },
    { id: 'clean', icon: '🛡️', title: 'משחק נקי', how: 'משחק מנותח בלי אף טעות גסה', done: clean },
    { id: 'acc80', icon: '🎯', title: 'דיוק 80%', how: 'משחק מנותח עם דיוק 80% ומעלה', done: acc80 },
    { id: 'friend', icon: '🤝', title: 'משחק עם חבר', how: 'סיימו משחק נגד חבר', done: s.games.some((g) => g.friend && g.outcome !== 'abandoned') },
  ];
}
