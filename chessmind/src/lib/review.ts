// Engine-based game review. Every classification is computed from real Stockfish evaluations.
import { Chess } from 'chess.js';
import { getAnalysisEngine, whiteScore, type EngineLine } from './engine';
import { pvToSan, uciToSan } from './chess-utils';

export type Classification = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder' | 'book';

export interface ReviewedMove {
  ply: number;
  san: string;
  uci: string;
  color: 'w' | 'b';
  fenBefore: string;
  fenAfter: string;
  evalBefore: number; // white POV, centipawns (mate mapped to ±10000)
  evalAfter: number;
  bestUci: string | null;
  bestSan: string | null;
  bestLine: string[];
  loss: number; // centipawns lost by the mover (>= 0)
  classification: Classification;
  tags: string[]; // e.g. 'missedMate', 'missedTactic', 'hangsPiece', 'capture', 'check'
  explanation: string;
}

export interface GameReview {
  moves: ReviewedMove[];
  depth: number;
  accuracy: { w: number; b: number };
  counts: { w: Record<Classification, number>; b: Record<Classification, number> };
  summary: string[];
  improvements: string[];
}

const clamp = (v: number) => Math.max(-1500, Math.min(1500, v));
// Win probability (Lichess-style logistic) used for accuracy, so a blunder in a lost position counts less.
const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamp(cp))) - 1);

function classify(loss: number, isBest: boolean, ply: number, bookPlies: number): Classification {
  if (ply < bookPlies && loss < 40) return 'book';
  if (isBest) return 'best';
  if (loss < 20) return 'excellent';
  if (loss < 50) return 'good';
  if (loss < 100) return 'inaccuracy';
  if (loss < 250) return 'mistake';
  return 'blunder';
}

const fmt = (cp: number) => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'מט כפוי ללבן' : 'מט כפוי לשחור') : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);
const CLS_HE: Record<string, string> = { inaccuracy: 'אי־דיוק', mistake: 'טעות', blunder: 'טעות גסה' };

function explain(m: Omit<ReviewedMove, 'explanation' | 'tags'>, tags: string[]): string {
  const side = m.color === 'w' ? 'ללבן' : 'לשחור';
  const parts: string[] = [];
  if (m.classification === 'book') return `${m.san} הוא מהלך פתיחה תקין (מפסיד פחות מ־0.4 רגלי לפי המנוע).`;
  if (m.classification === 'best') parts.push(`${m.san} הוא הבחירה הראשונה של המנוע.`);
  else if (m.classification === 'excellent' || m.classification === 'good') parts.push(`${m.san} הוא מהלך סביר (המנוע מעדיף את ${m.bestSan}, הבדל של ${(m.loss / 100).toFixed(2)} בלבד).`);
  else parts.push(`${m.san} הוא ${CLS_HE[m.classification]}: הוא עולה ${side} בערך ${(m.loss / 100).toFixed(1)} רגלים בהערכת המנוע. עדיף היה ${m.bestSan}${m.bestLine.length > 1 ? ` (${m.bestLine.slice(0, 4).join(' ')})` : ''}.`);
  if (tags.includes('missedMate')) parts.push(`היה מט כפוי שמתחיל ב־${m.bestSan}.`);
  else if (tags.includes('missedTactic')) parts.push(`${m.bestSan} היה הזדמנות טקטית (${m.bestSan?.includes('x') ? 'הכאה שזוכה בחומר' : m.bestSan?.includes('+') ? 'שח כופה' : 'רעיון כופה חזק'}).`);
  if (tags.includes('allowsMate')) parts.push('אחרי המהלך הזה ליריב יש מט כפוי.');
  if (tags.includes('hangsMaterial')) parts.push('המהלך מאפשר ליריב לזכות בחומר.');
  parts.push(`הערכה: ${fmt(m.evalBefore)} ← ${fmt(m.evalAfter)}.`);
  return parts.join(' ');
}

export async function reviewGame(sanMoves: string[], opts: { depth?: number; startFen?: string; onProgress?: (done: number, total: number) => void; signal?: { cancelled: boolean } } = {}): Promise<GameReview> {
  const depth = opts.depth ?? 12;
  const engine = getAnalysisEngine();
  const chess = new Chess(opts.startFen);
  const fens: string[] = [chess.fen()];
  const ucis: string[] = [];
  const colors: ('w' | 'b')[] = [];
  for (const san of sanMoves) {
    colors.push(chess.turn());
    const m = chess.move(san);
    ucis.push(m.from + m.to + (m.promotion ?? ''));
    fens.push(chess.fen());
  }
  // Evaluate every position once (multipv 2 so we can detect tactics/only-moves).
  const evals: { lines: EngineLine[]; white: number }[] = [];
  for (let i = 0; i < fens.length; i++) {
    if (opts.signal?.cancelled) throw new Error('cancelled');
    const c = new Chess(fens[i]);
    if (c.isGameOver()) {
      const white = c.isCheckmate() ? (c.turn() === 'w' ? -10000 : 10000) : 0;
      evals.push({ lines: [], white });
    } else {
      const lines = await engine.analyse(fens[i], { depth, multipv: 2 });
      evals.push({ lines, white: whiteScore(lines[0], c.turn()) });
    }
    opts.onProgress?.(i + 1, fens.length);
  }
  const moves: ReviewedMove[] = [];
  const bookPlies = opts.startFen ? 0 : 8;
  for (let i = 0; i < ucis.length; i++) {
    const color = colors[i];
    const before = evals[i];
    const after = evals[i + 1];
    const sign = color === 'w' ? 1 : -1;
    const bestUci = before.lines[0]?.move ?? null;
    const loss = Math.max(0, sign * (clamp(before.white) - clamp(after.white)));
    const isBest = bestUci === ucis[i];
    const classification = classify(isBest ? 0 : loss, isBest, i, bookPlies);
    const tags: string[] = [];
    const bestSan = bestUci ? uciToSan(fens[i], bestUci) : null;
    if (!isBest && before.lines[0]?.mate != null && before.lines[0].mate > 0 && !(after.lines[0]?.mate != null && after.lines[0].mate < 0)) tags.push('missedMate');
    else if (!isBest && loss >= 150 && bestSan && /[x+]/.test(bestSan)) tags.push('missedTactic');
    if (after.lines[0]?.mate != null && after.lines[0].mate > 0 && !(before.lines[0]?.mate != null && before.lines[0].mate < 0) ) tags.push('allowsMate');
    if (loss >= 250 && !tags.includes('allowsMate')) tags.push('hangsMaterial');
    const san = sanMoves[i];
    if (san.includes('x')) tags.push('capture');
    if (san.includes('+')) tags.push('check');
    const base = { ply: i, san, uci: ucis[i], color, fenBefore: fens[i], fenAfter: fens[i + 1], evalBefore: before.white, evalAfter: after.white, bestUci, bestSan, bestLine: bestUci ? pvToSan(fens[i], before.lines[0].pv, 6) : [], loss, classification };
    moves.push({ ...base, tags, explanation: explain(base, tags) });
  }
  const empty = (): Record<Classification, number> => ({ best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0, book: 0 });
  const counts = { w: empty(), b: empty() };
  const acc = { w: [] as number[], b: [] as number[] };
  for (const m of moves) {
    counts[m.color][m.classification]++;
    const sign = m.color === 'w' ? 1 : -1;
    const drop = Math.max(0, winPct(sign * m.evalBefore) - winPct(sign * m.evalAfter));
    acc[m.color].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669)));
  }
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0);
  const accuracy = { w: avg(acc.w), b: avg(acc.b) };
  const summary: string[] = [];
  const improvements: string[] = [];
  for (const side of ['w', 'b'] as const) {
    const name = side === 'w' ? 'לבן' : 'שחור';
    const c = counts[side];
    summary.push(`${name}: דיוק ${accuracy[side]}% — ${c.blunder} טעויות גסות, ${c.mistake} טעויות, ${c.inaccuracy} אי־דיוקים.`);
  }
  const all = moves.filter((m) => ['mistake', 'blunder'].includes(m.classification));
  if (moves.some((m) => m.tags.includes('missedMate'))) improvements.push('פוספס מט כפוי. לפני כל מהלך בדקו שחים, הכאות ואיומים — לשני הצדדים.');
  if (moves.some((m) => m.tags.includes('missedTactic'))) improvements.push('פוספסו מכות טקטיות — תרגלו חידות מזלג, נעיצה והתקפת גילוי כדי לזהות אותן מהר יותר.');
  if (moves.some((m) => m.tags.includes('hangsMaterial'))) improvements.push('נשאר חומר לא מוגן. לפני כל מהלך שאלו: "מה היריב יוכל להכות אחרי המהלך הזה?"');
  if (moves.some((m) => m.tags.includes('allowsMate'))) improvements.push('בטיחות המלך: מהלך אחד אפשר מט כפוי. שימו לב לשורה אחרונה חלשה ולקווים פתוחים אל המלך.');
  const early = all.filter((m) => m.ply < 20);
  if (early.length) improvements.push('טעויות בשלב הפתיחה — חזרו על השיעורים על פיתוח ושליטה במרכז.');
  const late = all.filter((m) => new Chess(m.fenBefore).board().flat().filter(Boolean).length <= 12);
  if (late.length) improvements.push('טעויות בסיום — מלך פעיל וטכניקת רגלים מכריעים עמדות כאלה. נסו את קורס הסיומים.');
  if (!improvements.length) improvements.push('לא נמצאו טעויות משמעותיות בעומק הזה. נסו יריב חזק יותר.');
  return { moves, depth, accuracy, counts, summary, improvements };
}

export const CLASS_STYLE: Record<Classification, { label: string; color: string; symbol: string }> = {
  best: { label: 'הטוב ביותר', color: '#22c55e', symbol: '★' },
  excellent: { label: 'מצוין', color: '#4ade80', symbol: '!' },
  good: { label: 'טוב', color: '#86efac', symbol: '✓' },
  book: { label: 'פתיחה', color: '#a8a29e', symbol: '○' },
  inaccuracy: { label: 'אי־דיוק', color: '#facc15', symbol: '?!' },
  mistake: { label: 'טעות', color: '#fb923c', symbol: '?' },
  blunder: { label: 'טעות גסה', color: '#ef4444', symbol: '??' },
};
