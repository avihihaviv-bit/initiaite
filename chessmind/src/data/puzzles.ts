// All puzzles: the hand-made, engine-verified set (puzzles.json) plus puzzles from real games in the
// Lichess puzzle database (CC0), each re-verified locally with Stockfish by scripts/import-lichess.mjs.
// Lichess puzzles carry no hand-written text, so their Hebrew title/hint/explanation are composed
// from the verified solution line and the app's own explanation of the theme — nothing invented.
import { Chess } from 'chess.js';
import core from './puzzles.json';
import lichess from './puzzles-lichess.json';
import { tacticById } from './tactics';

export interface PuzzleDef { id: string; title: string; themes: string[]; fen: string; solution: string[]; mateIn: number | null; rating: number; hint: string; explanation: string; followUp?: { after: number; moves: string[]; label: string } }
export interface PuzzleMeta { source?: 'lichess'; url?: string; lichessRating?: number; lastMove?: string }
export type Puzzle = PuzzleDef & PuzzleMeta;

const MATE_FIRST = ['mateIn1', 'mateIn2', 'mateIn3'];
const ORDER = ['smotheredMate', 'arabianMate', 'anastasiaMate', 'bodenMate', 'epauletteMate', 'backRank', 'doubleCheck', 'discoveredCheck', 'xRayAttack', 'interference', 'clearance', 'zwischenzug', 'decoy', 'removingTheDefender', 'deflection', 'underPromotion', 'trappedPiece', 'skewer', 'pin', 'discoveredAttack', 'fork', 'promotion', 'hangingPiece', ...MATE_FIRST, 'defensiveMove', 'sacrifice', 'kingsideAttack', 'opening', 'endgame'];

function sanOf(fen: string, ucis: string[]): string {
  const c = new Chess(fen);
  const out: string[] = [];
  const startNo = Number(fen.split(' ')[5]);
  ucis.forEach((u, i) => {
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    const white = m.color === 'w';
    const no = startNo + Math.floor((i + (fen.split(' ')[1] === 'b' ? 1 : 0)) / 2);
    out.push(white ? `${no}.${m.san}` : i === 0 ? `${no}...${m.san}` : m.san);
  });
  return out.join(' ');
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const material = (fen: string, side: string) => [...fen.split(' ')[0]].reduce((n, ch) => n + (VALUE[ch.toLowerCase()] ?? 0) * ((ch === ch.toUpperCase()) === (side === 'w') ? 1 : -1), 0);
/** What the line achieves, read off the final position. */
function gain(p: Puzzle): string {
  const c = new Chess(p.fen); const side = c.turn(); const before = material(p.fen, side);
  for (const u of p.solution) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  if (c.isCheckmate()) return 'כאן הקו נגמר במט.';
  const d = material(c.fen(), side) - before;
  return d === 1 ? 'כאן מרוויחים רגלי.' : d > 1 ? `כאן מרוויחים חומר בשווי ${d} נקודות (רגלי = 1).` : '';
}

function compose(p: Puzzle): Puzzle {
  const main = ORDER.map((t) => (p.themes.includes(t) ? tacticById(t) : undefined)).find(Boolean);
  const mate = p.mateIn ? `מט ב־${p.mateIn}` : null;
  const title = main ? (mate && !MATE_FIRST.includes(main.id) ? `${main.he} — ${mate}` : main.he) : mate ?? 'חידה ממשחק אמיתי';
  const explanation = `הפתרון: ${sanOf(p.fen, p.solution)}. ${main ? `${main.he}: ${main.what} ` : ''}${gain(p)}`.trim();
  // The main theme first: the solver shows the first theme as the puzzle's topic.
  const themes = main ? [main.id, ...p.themes.filter((t) => t !== main.id)] : p.themes;
  return { ...p, themes, title, hint: main?.spot ?? 'חפשו קודם שחים, הכאות ואיומים.', explanation };
}

export const CORE_PUZZLES = core as Puzzle[];
export const LICHESS_PUZZLES = (lichess as Puzzle[]).map(compose);
export const ALL_PUZZLES: Puzzle[] = [...CORE_PUZZLES, ...LICHESS_PUZZLES];
