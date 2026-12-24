// All puzzles: the hand-made, engine-verified set (puzzles.json) plus puzzles from real games in the
// Lichess puzzle database (CC0), each re-verified locally with Stockfish by scripts/import-lichess.mjs.
// Lichess puzzles carry no hand-written text, so their Hebrew title/hint/explanation are composed
// from the verified solution line and the app's own explanation of the theme — nothing invented.
import { Chess } from 'chess.js';
import core from './puzzles.json';
import lichess from './puzzles-lichess.json';
import { tacticById } from './tactics';
import type { PuzzleDef } from '../pages/Puzzles';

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

function compose(p: Puzzle): Puzzle {
  const main = ORDER.map((t) => (p.themes.includes(t) ? tacticById(t) : undefined)).find(Boolean);
  const mate = p.mateIn ? `מט ב־${p.mateIn}` : null;
  const title = main ? (mate && !MATE_FIRST.includes(main.id) ? `${main.he} — ${mate}` : main.he) : mate ?? 'חידה ממשחק אמיתי';
  const line = sanOf(p.fen, p.solution);
  const explanation = `הפתרון: ${line}. ${main ? `${main.he}: ${main.what}` : ''} (חידה ממשחק אמיתי מתוך מאגר Lichess, נבדקה מחדש עם Stockfish.)`;
  // The main theme first: the solver shows the first theme as the puzzle's topic.
  const themes = main ? [main.id, ...p.themes.filter((t) => t !== main.id)] : p.themes;
  return { ...p, themes, title, hint: main?.spot ?? 'חפשו קודם שחים, הכאות ואיומים.', explanation };
}

export const CORE_PUZZLES = core as Puzzle[];
export const LICHESS_PUZZLES = (lichess as Puzzle[]).map(compose);
export const ALL_PUZZLES: Puzzle[] = [...CORE_PUZZLES, ...LICHESS_PUZZLES];
