import { ALL_PUZZLES as puzzlesData } from '../data/puzzles';
import type { PuzzleDef } from '../pages/Puzzles';
import { CONCEPTS } from '../data/concepts';
import { dayKey, themeStats, type SessionRecord, type PuzzleAttempt, type ConceptProgress } from '../store/progress';
import type { BotLevel } from './engine';
import { duePuzzles } from './srs';

const PUZZLES = puzzlesData as PuzzleDef[];

export interface Challenge {
  kind: 'convert' | 'mate' | 'play';
  title: string;
  goal: string; // Hebrew goal text
  fen: string;
  bot: BotLevel;
  maxMoves: number; // user moves
  threshold?: number; // for convert: centipawns the user must still have at the end
  tips: string[];
}

export interface ProgramDay {
  day: number;
  title: string;
  subtitle: string;
  concepts: string[]; // concept ids; the first not yet mastered is taught
  themes: string[]; // tactic themes for the 4-minute tactics block
  challenge: Challenge;
}

/** Seven-day beginner programme (spec: rules/hanging → forks → pins → mates → openings → combinations → review). */
export const PROGRAM: ProgramDay[] = [
  {
    day: 1, title: 'חוקים, שחים וכלים תלויים', subtitle: 'הבסיס: איך מגינים על הכלים ואיך לוקחים כלים בחינם',
    concepts: ['mate-basics', 'hanging'], themes: ['hangingPiece', 'mateIn1'],
    challenge: { kind: 'convert', title: 'שמרו על היתרון', goal: 'יש לכם צריח יותר. שחקו 6 מהלכים בלי לתת כלים בחינם — ושמרו על יתרון של לפחות 3 נקודות.', fen: 'r3k3/pp3ppp/2n5/8/8/2N5/PP3PPP/R3K2R w KQq - 0 1', bot: 'b400', maxMoves: 6, threshold: 300, tips: ['לפני כל מהלך: האם הכלי שאני מזיז יהיה מוגן?', 'אחרי כל מהלך של הבוט: מה הוא מאיים?'] },
  },
  {
    day: 2, title: 'מזלגות והתקפות כפולות', subtitle: 'כלי אחד — שתי מטרות',
    concepts: ['fork', 'double-attack', 'counting'], themes: ['fork', 'doubleAttack', 'hangingPiece'],
    challenge: { kind: 'convert', title: 'חפשו מזלג', goal: 'החומר שווה. מצאו מזלג של הפרש, שחקו 6 מהלכים וסיימו עם יתרון של לפחות 2 נקודות.', fen: 'r3k2r/ppp2ppp/2n5/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1', bot: 'b400', maxMoves: 6, threshold: 200, tips: ['לאן הפרש ב־d5 יכול לקפוץ עם שח?', 'שחים, הכאות, איומים — בסדר הזה.'] },
  },
  {
    day: 3, title: 'נעיצות, שיפודים והתקפות גילוי', subtitle: 'קווים ישרים ואלכסונים — הנשק של הרצים והצריחים',
    concepts: ['pin', 'skewer', 'discovered-attack'], themes: ['pin', 'skewer', 'discoveredAttack', 'discoveredCheck'],
    challenge: { kind: 'convert', title: 'נצלו את הנעיצה', goal: 'הפרש השחור ב־c6 נעוץ אל המלך. שחקו 6 מהלכים וסיימו עם יתרון של לפחות 3 נקודות.', fen: 'r2qk2r/ppp2ppp/2n2n2/1B1pp3/4P3/2NP1N2/PPP2PPP/R2QK2R w KQkq - 0 7', bot: 'b400', maxMoves: 6, threshold: 300, tips: ['כלי נעוץ לא יכול לברוח — תקפו אותו שוב, למשל עם רגלי.', 'אל תשכחו להצריח.'] },
  },
  {
    day: 4, title: 'דפוסי מט ואיומי מט', subtitle: 'איך מסיימים משחק',
    concepts: ['back-rank', 'smothered', 'basic-mates'], themes: ['mateIn1', 'backRank', 'mateIn2', 'smotheredMate'],
    challenge: { kind: 'mate', title: 'מט עם מלך ומלכה', goal: 'תנו מט למלך השחור תוך 15 מהלכים. הבוט מגן בכל הכוח.', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', bot: 'a1500', maxMoves: 15, tips: ['דחפו את המלך לקצה הלוח — המלכה "בקפיצת פרש" ממנו.', 'הביאו את המלך שלכם לעזור.', 'זהירות מפט: תמיד השאירו למלך השחור מהלך עד המט!'] },
  },
  {
    day: 5, title: 'עקרונות פתיחה ופיתוח', subtitle: 'מרכז, פיתוח, הצרחה',
    concepts: ['center', 'development', 'castling'], themes: ['opening', 'hangingPiece', 'fork'],
    challenge: { kind: 'play', title: 'פתיחה נכונה', goal: 'שחקו 10 מהלכים מתחילת המשחק נגד הבוט. המטרה: לשלוט במרכז, לפתח לפחות 3 כלים ולהצריח.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', bot: 'b400', maxMoves: 10, tips: ['e4 או d4 בהתחלה.', 'פרשים לפני רצים, ולא להזיז את המלכה מוקדם.', 'הצריחו עד המהלך העשירי.'] },
  },
  {
    day: 6, title: 'קומבינציות וחישוב', subtitle: 'מה היריב יענה? חשבו צעד אחד קדימה',
    concepts: ['removing-defender', 'deflection', 'decoy', 'zwischenzug', 'overloading', 'xray', 'clearance'], themes: ['removingTheDefender', 'deflection', 'decoy', 'overloading', 'mateIn2'],
    challenge: { kind: 'convert', title: 'הפכו יתרון לניצחון', goal: 'יש לכם איכות (צריח מול פרש). שחקו 8 מהלכים וסיימו עם יתרון של לפחות 2 נקודות.', fen: '2r3k1/pp3ppp/2n5/8/8/8/PP3PPP/2R1R1K1 w - - 0 1', bot: 'b600', maxMoves: 8, threshold: 200, tips: ['הכניסו צריח לשורה השביעית.', 'החליפו כלים כשאתם ביתרון.'] },
  },
  {
    day: 7, title: 'סיכום, משחק והערכה אישית', subtitle: 'מבחן — וכל מה שלמדנו בשבוע',
    concepts: ['opposition', 'promotion', 'square-rule', 'trapped'], themes: ['hangingPiece', 'fork', 'pin', 'skewer', 'mateIn1', 'backRank', 'discoveredAttack'],
    challenge: { kind: 'play', title: 'משחק אימון', goal: 'משחק מלא נגד בוט 400 (עד 30 מהלכים). אחרי המשחק — ניתוח עם Stockfish.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', bot: 'b400', maxMoves: 30, tips: ['לפני כל מהלך: שחים, הכאות, איומים.', 'אחרי כל מהלך של הבוט: מה הוא מאיים?'] },
  },
];

/** Concepts by theme for the adaptive days after the programme. */
const CONCEPT_FOR_THEME: Record<string, string> = Object.fromEntries(CONCEPTS.filter((c) => c.theme).map((c) => [c.theme!, c.id]));

export const conceptMastered = (p?: ConceptProgress) => Boolean(p && p.seenDemo && p.practiceSolved && p.quizTotal > 0 && p.quizCorrect / p.quizTotal >= 0.67);

/** Which programme day the user is on: number of completed sessions on distinct days + 1. */
export function currentDay(sessions: SessionRecord[]): number {
  const today = sessions.find((s) => s.date === dayKey() && s.mode !== 'quick');
  if (today) return today.day;
  // Quick 5-minute sessions are extra practice: they never advance the programme day.
  return sessions.filter((s) => s.completedAt && s.passed !== false && s.mode !== 'quick').length + 1;
}

/** Days 8+: build an adaptive day from the weakest themes. */
export function planFor(day: number, attempts: PuzzleAttempt[], concepts: Record<string, ConceptProgress>): ProgramDay {
  if (day <= PROGRAM.length) return PROGRAM[day - 1];
  const weak = themeStats(attempts).filter((t) => t.attempts >= 2).sort((a, b) => a.accuracy - b.accuracy).map((t) => t.theme);
  const themes = (weak.length ? weak : ['fork', 'pin', 'mateIn2']).slice(0, 4);
  const conceptIds = themes.map((t) => CONCEPT_FOR_THEME[t]).filter(Boolean);
  const notMastered = CONCEPTS.filter((c) => !conceptMastered(concepts[c.id])).map((c) => c.id);
  const base = PROGRAM[(day - 1) % PROGRAM.length];
  return {
    day, title: 'אימון מותאם אישית', subtitle: 'נבנה מהנושאים שבהם אתם טועים הכי הרבה',
    concepts: conceptIds.length ? conceptIds : notMastered.length ? notMastered : ['fork'],
    themes, challenge: { ...base.challenge, bot: day > 10 ? 'b600' : base.challenge.bot },
  };
}

/** Pick the concept to teach today: the first of the day's list that is not mastered yet. */
export function conceptFor(plan: ProgramDay, concepts: Record<string, ConceptProgress>) {
  return plan.concepts.find((id) => !conceptMastered(concepts[id])) ?? plan.concepts[0];
}

/**
 * Adaptive puzzle queue: prefers the day's themes and the user's weak themes, stays near the user's
 * puzzle rating (slightly below while accuracy is low), and avoids puzzles seen in the last 3 days
 * unless they were missed (those come back as spaced repetition).
 */
export function pickPuzzles(opts: { themes: string[]; attempts: PuzzleAttempt[]; rating: number; n: number; exclude?: string[] }): PuzzleDef[] {
  const { themes, attempts, rating, n } = opts;
  const now = Date.now();
  const last = new Map<string, PuzzleAttempt>();
  for (const a of attempts) last.set(a.id, a);
  const stats = themeStats(attempts);
  const weak = new Set(stats.filter((t) => t.attempts >= 2 && t.accuracy < 60).map((t) => t.theme));
  const strong = new Set(stats.filter((t) => t.attempts >= 4 && t.accuracy >= 85).map((t) => t.theme));
  const recentAcc = (() => { const r = attempts.slice(-15); return r.length ? r.filter((a) => a.solved).length / r.length : 0.6; })();
  const targetRating = rating + (recentAcc < 0.5 ? -150 : recentAcc > 0.8 ? 120 : 0);
  const exclude = new Set(opts.exclude ?? []);

  // Spaced repetition first: up to a third of the block are missed puzzles that are due again today.
  const due = duePuzzles(attempts, now).map((d) => PUZZLES.find((p) => p.id === d.id)).filter((p): p is PuzzleDef => Boolean(p) && !exclude.has(p!.id)).slice(0, Math.max(1, Math.floor(n / 3)));
  for (const d of due) exclude.add(d.id);
  const scored = PUZZLES.filter((p) => !exclude.has(p.id)).map((p) => {
    const l = last.get(p.id);
    let score = 0;
    if (p.themes.some((t) => themes.includes(t))) score += 3;
    if (p.themes.some((t) => weak.has(t))) score += 2.5;
    if (p.themes.every((t) => strong.has(t))) score -= 1; // already mastered — show harder ones instead
    score -= Math.abs(p.rating - targetRating) / 250;
    if (l) {
      const ageH = (now - l.ts) / 3.6e6;
      if (!l.solved) score -= 4; // misses come back through the review schedule, not at random
      else if (l.solved && ageH < 72) score -= 6; // seen recently and solved — skip for now
      else if (l.solved) score -= 1.5;
    }
    return { p, score: score + Math.random() * 0.6 };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = scored.slice(0, n - due.length).map((x) => x.p);
  return [...due, ...picked.sort((a, b) => a.rating - b.rating)]; // reviews first, then easiest first
}

/** Practice puzzle for a concept: by id, or the easiest of its theme that is not the demo position itself. */
export function practicePuzzle(tryIt: { puzzleId?: string; theme?: string }, demoFen: string): PuzzleDef | undefined {
  if (tryIt.puzzleId) return PUZZLES.find((p) => p.id === tryIt.puzzleId);
  const list = PUZZLES.filter((p) => p.themes.includes(tryIt.theme!)).sort((a, b) => a.rating - b.rating);
  return list.find((p) => p.fen.split(' ')[0] !== demoFen.split(' ')[0]) ?? list[0];
}

export const allPuzzles = PUZZLES;

/** Pick a verified puzzle near the user's level that this drill has not used yet. */
export function pickDrillPuzzle(mode: 'think' | 'calc', rating: number, used: Set<string>, skip?: string): PuzzleDef | null {
  const pool = allPuzzles.filter((p) => p.id !== skip && (mode === 'calc' ? p.solution.length >= 3 : true));
  const fresh = pool.filter((p) => !used.has(p.id));
  const list = (fresh.length ? fresh : pool).map((p) => ({ p, d: Math.abs(p.rating - (rating + (mode === 'calc' ? 0 : -100))) + Math.random() * 120 }));
  list.sort((a, b) => a.d - b.d);
  return list[0]?.p ?? null;
}

