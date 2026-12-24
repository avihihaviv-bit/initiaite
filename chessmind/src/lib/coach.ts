// Personal coach: turns the real training record into concrete feedback.
// Every statement is backed by counted evidence from the user's own attempts, games and drills;
// when there is not enough data for a claim, the claim is not made.
import { ALL_PUZZLES as puzzlesData } from '../data/puzzles';
import type { PuzzleDef } from '../pages/Puzzles';
import type { PuzzleAttempt, GameRecord, ThinkResult, SessionRecord } from '../store/progress';
import type { GameReview } from './review';
import { Chess } from 'chess.js';
import { themeLabel } from './insights';
import { duePuzzles } from './srs';

const PUZZLES = puzzlesData as PuzzleDef[];
export const FAST_MS = 12_000; // a miss faster than this usually means "moved before checking"

export interface Finding {
  id: 'speed' | 'hanging' | 'calc' | 'threat' | 'theme' | 'mates' | 'opening' | 'endgame' | 'review';
  title: string; // what is wrong
  evidence: string; // the numbers behind it
  tip: string; // what to do differently at the board
  action: { label: string; to: string };
  weight: number; // for ranking
}
export interface Strength { title: string; evidence: string }

/** Counts of the user's own errors in a reviewed game (stored on the game record). */
export function errorTagsOf(r: GameReview, color: 'w' | 'b') {
  const mine = r.moves.filter((m) => m.color === color && (m.classification === 'mistake' || m.classification === 'miss' || m.classification === 'blunder'));
  const pieces = (fen: string) => new Chess(fen).board().flat().filter(Boolean).length;
  return {
    hangs: mine.filter((m) => m.tags.includes('hangsMaterial')).length,
    missedMate: r.moves.filter((m) => m.color === color && m.tags.includes('missedMate')).length,
    missedTactic: mine.filter((m) => m.tags.includes('missedTactic')).length,
    allowsMate: mine.filter((m) => m.tags.includes('allowsMate')).length,
    opening: mine.filter((m) => m.ply < 20).length,
    endgame: mine.filter((m) => pieces(m.fenBefore) <= 12).length,
  };
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const sec = (ms: number) => Math.round(ms / 1000);

export function analyseProfile(s: { attempts: PuzzleAttempt[]; games: GameRecord[]; thinkResults: ThinkResult[] }): { findings: Finding[]; strengths: Strength[]; dataPoints: number } {
  const findings: Finding[] = [];
  const strengths: Strength[] = [];
  const recent = s.attempts.slice(-60);
  const misses = recent.filter((a) => !a.solved);
  const solved = recent.filter((a) => a.solved && !a.usedHint);

  // 1. Speed: misses made in a few seconds.
  const fastMisses = misses.filter((a) => a.ms > 0 && a.ms < FAST_MS);
  if (misses.length >= 3 && fastMisses.length / misses.length >= 0.5) {
    const avgMiss = misses.reduce((x, a) => x + a.ms, 0) / misses.length;
    findings.push({ id: 'speed', weight: 3 + fastMisses.length / 2, title: 'אתם משחקים מהר מדי',
      evidence: `${fastMisses.length} מתוך ${misses.length} הפספוסים האחרונים קרו תוך פחות מ־${sec(FAST_MS)} שניות (ממוצע בפספוס: ${sec(avgMiss)} שנ׳).`,
      tip: 'לפני שאתם נוגעים בכלי: ספרו בראש שחים, הכאות ואיומים — לשני הצדדים. רק אז זזים.', action: { label: 'אימון "חשוב כמו מאסטר"', to: '/think' } });
  }
  // 2. Hanging pieces — puzzles and games.
  const hp = recent.filter((a) => a.themes.includes('hangingPiece'));
  const hpAcc = pct(hp.filter((a) => a.solved && !a.usedHint).length, hp.length);
  const gameHangs = s.games.slice(0, 10).reduce((x, g) => x + (g.errorTags?.hangs ?? 0), 0);
  if ((hp.length >= 3 && hpAcc < 70) || gameHangs >= 2) {
    findings.push({ id: 'hanging', weight: 4 + gameHangs, title: 'כלים לא מוגנים מתפספסים',
      evidence: [hp.length >= 3 ? `דיוק בחידות "כלי תלוי": ${hpAcc}% (${hp.length} ניסיונות)` : '', gameHangs ? `במשחקים שנותחו נשאר חומר לא מוגן ${gameHangs} פעמים` : ''].filter(Boolean).join(' · '),
      tip: 'אחרי כל מהלך של היריב: "מה הוא תוקף עכשיו?" ולפני כל מהלך שלכם: "מה נשאר לא מוגן?"', action: { label: 'חידות כלי תלוי', to: '/puzzles?theme=hangingPiece' } });
  }
  // 3. Calculation: first move right, later move wrong.
  const calcFails = misses.filter((a) => (a.failMove ?? 1) >= 2);
  if (calcFails.length >= 2) {
    findings.push({ id: 'calc', weight: 2.5 + calcFails.length / 2, title: 'החישוב נשבר באמצע הווריאציה',
      evidence: `ב־${calcFails.length} חידות מצאתם את המהלך הראשון, אבל טעיתם במהלך השני או השלישי.`,
      tip: 'לפני המהלך הראשון — חשבו גם את תשובת היריב ואת המהלך הבא שלכם. אל תשחקו את הראשון "ונראה".', action: { label: 'אימון חישוב וריאציות', to: '/think?mode=calc' } });
  }
  // 4. Threat detection from the thinking drills.
  const think = s.thinkResults.filter((t) => t.kind === 'think').slice(-15);
  if (think.length >= 3) {
    const threatOk = think.filter((t) => t.threat).length;
    const hangOk = think.filter((t) => t.hanging).length;
    if (pct(threatOk, think.length) < 60 || pct(hangOk, think.length) < 60) {
      findings.push({ id: 'threat', weight: 3, title: 'זיהוי איומים עדיין לא אוטומטי',
        evidence: `באימוני החשיבה: זיהיתם את איום היריב ב־${threatOk}/${think.length} ואת הכלים הלא מוגנים ב־${hangOk}/${think.length}.`,
        tip: 'הדמיינו שתור היריב: מה המהלך הכי חזק שלו? זה האיום שצריך לטפל בו.', action: { label: 'עוד אימון חשיבה', to: '/think' } });
    } else strengths.push({ title: 'זיהוי איומים', evidence: `זיהיתם נכון את איום היריב ב־${threatOk}/${think.length} מהתרגילים האחרונים.` });
  }
  // 5. Weakest tactic theme.
  const byTheme = new Map<string, { a: number; s: number }>();
  for (const a of recent) for (const t of a.themes) { const e = byTheme.get(t) ?? { a: 0, s: 0 }; e.a++; if (a.solved && !a.usedHint) e.s++; byTheme.set(t, e); }
  const themes = [...byTheme.entries()].filter(([t, e]) => e.a >= 3 && !['endgame', 'opening', 'sacrifice'].includes(t)).map(([t, e]) => ({ t, acc: pct(e.s, e.a), n: e.a }));
  const weakest = themes.filter((x) => x.acc < 60 && x.t !== 'hangingPiece').sort((a, b) => a.acc - b.acc)[0];
  if (weakest) findings.push({ id: 'theme', weight: 2 + (60 - weakest.acc) / 20, title: `נקודת תורפה: ${themeLabel(weakest.t)}`,
    evidence: `דיוק של ${weakest.acc}% ב־${weakest.n} חידות ${themeLabel(weakest.t)} אחרונות.`,
    tip: 'צפו שוב בשיעור המונפש על הנושא, ואז פתרו 5 חידות ממנו ברצף.', action: { label: `שיעור + חידות ${themeLabel(weakest.t)}`, to: `/concepts?theme=${weakest.t}` } });
  for (const x of themes.filter((x) => x.acc >= 80 && x.n >= 4).sort((a, b) => b.acc - a.acc).slice(0, 2)) strengths.push({ title: themeLabel(x.t), evidence: `${x.acc}% דיוק ב־${x.n} חידות.` });
  // 6. Games: missed mates, opening and endgame errors.
  const g = s.games.slice(0, 10).filter((x) => x.errorTags);
  const sum = (k: keyof NonNullable<GameRecord['errorTags']>) => g.reduce((x, y) => x + (y.errorTags?.[k] ?? 0), 0);
  if (sum('missedMate') + sum('allowsMate') >= 2) findings.push({ id: 'mates', weight: 3, title: 'מטים במשחקים', evidence: `ב־${g.length} משחקים שנותחו: פספסתם מט ${sum('missedMate')} פעמים ואפשרתם מט ${sum('allowsMate')} פעמים.`, tip: 'בכל עמדה עם מלך חשוף — בדקו קודם כל שחים.', action: { label: 'חידות מט', to: '/puzzles?theme=mateIn2' } });
  if (sum('opening') >= 3) findings.push({ id: 'opening', weight: 1.5, title: 'טעויות בפתיחה', evidence: `${sum('opening')} טעויות ב־20 המהלכים הראשונים של המשחקים שנותחו.`, tip: 'פתחו כלים, הצריחו, ואל תזיזו כלי פעמיים בפתיחה בלי סיבה.', action: { label: 'קורס הפתיחות', to: '/openings' } });
  if (sum('endgame') >= 2) findings.push({ id: 'endgame', weight: 1.5, title: 'טעויות בסיום', evidence: `${sum('endgame')} טעויות בעמדות עם 12 כלים או פחות.`, tip: 'בסיום המלך הוא כלי תוקף — הביאו אותו למרכז.', action: { label: 'קורס הסיומים', to: '/endgames' } });
  // 7. Review deck waiting.
  const due = duePuzzles(s.attempts);
  if (due.length >= 3) findings.push({ id: 'review', weight: 1 + due.length / 5, title: `${due.length} חידות מחכות לחזרה`, evidence: 'אלה חידות שטעיתם בהן — חזרה עכשיו, כשהן מתחילות להישכח, היא הדרך הכי יעילה ללמוד מהן.', tip: 'פתרו אותן בלי רמזים.', action: { label: 'מחברת הטעויות', to: '/puzzles?mode=review' } });
  // Strength: fast and accurate.
  if (solved.length >= 8) {
    const fastGood = solved.filter((a) => a.ms < 20_000).length;
    if (pct(fastGood, solved.length) >= 60 && pct(solved.length, recent.length) >= 70) strengths.push({ title: 'מהירות ודיוק', evidence: `${fastGood} מתוך ${solved.length} פתרונות נקיים לקחו פחות מ־20 שניות.` });
  }
  findings.sort((a, b) => b.weight - a.weight);
  return { findings, strengths, dataPoints: recent.length + s.games.length + s.thinkResults.length };
}

export interface SessionCoachReport { good: string[]; main: string | null; improve: string; exercise: PuzzleDef | null; exerciseWhy: string }

/** Feedback for one training session, built from what happened in it. */
export function sessionReport(session: SessionRecord, attempts: PuzzleAttempt[], rating: number): SessionCoachReport {
  const good: string[] = [];
  const sp = session.puzzles;
  const ids = new Set(sp.map((p) => p.id));
  const mine = attempts.filter((a) => ids.has(a.id) && a.ts >= session.startedAt);
  const solved = sp.filter((p) => p.solved);
  if (solved.length) {
    const fastest = [...solved].sort((a, b) => a.ms - b.ms)[0];
    good.push(`פתרתם ${solved.length} מתוך ${sp.length} חידות${fastest ? ` — המהירה ביותר תוך ${sec(fastest.ms)} שניות` : ''}.`);
  }
  if (session.quiz && session.quiz.correct === session.quiz.total && session.quiz.total > 0) good.push('ענית נכון על כל שאלות המבחן — הרעיון של השיעור ברור לכם.');
  if (session.practiceSolved) good.push('פתרתם את תרגיל השיעור בעצמכם.');
  if (session.challenge?.success) good.push('עמדתם באתגר נגד הבוט.');

  const misses = sp.filter((p) => !p.solved);
  const fast = misses.filter((p) => p.ms < FAST_MS);
  const calc = mine.filter((a) => !a.solved && (a.failMove ?? 1) >= 2);
  const themeMiss = new Map<string, number>();
  for (const p of misses) for (const t of p.themes) if (!['endgame', 'opening', 'sacrifice'].includes(t)) themeMiss.set(t, (themeMiss.get(t) ?? 0) + 1);
  const worst = [...themeMiss.entries()].sort((a, b) => b[1] - a[1])[0];

  let main: string | null = null; let improve = 'המשיכו כך — מחר נעלה מעט את הקושי.'; let focusTheme: string | undefined = worst?.[0];
  if (fast.length >= 2 || (fast.length === 1 && misses.length === 1)) {
    main = `${fast.length === 1 ? 'פספוס אחד' : `${fast.length} פספוסים`} קרו תוך פחות מ־${sec(FAST_MS)} שניות — שיחקתם לפני שבדקתם.`;
    improve = 'בחידה הבאה: לפני שזזים, אמרו בקול שלושה דברים — אילו שחים יש, אילו הכאות, ומה היריב מאיים.';
  } else if (calc.length) {
    main = `ב־${calc.length === 1 ? 'חידה אחת' : `${calc.length} חידות`} המהלך הראשון היה נכון, אבל המשך הווריאציה נשבר.`;
    improve = 'לפני המהלך הראשון — חשבו גם את תשובת היריב הסבירה ואת המהלך הבא שלכם.';
  } else if (worst) {
    main = `הכי קשה היה: ${themeLabel(worst[0])} (${worst[1]} ${worst[1] === 1 ? 'פספוס' : 'פספוסים'}).`;
    improve = `צפו שוב בשיעור "${themeLabel(worst[0])}" ושימו לב איך מזהים את הדפוס.`;
  } else if (session.quiz && session.quiz.correct < session.quiz.total) {
    main = `במבחן היו ${session.quiz.total - session.quiz.correct} תשובות שגויות — הרעיון עוד לא יושב.`;
    improve = 'קראו שוב את ההסבר הפשוט בשיעור והפעילו שוב את ההדגמה.';
  } else if (session.challenge?.done && !session.challenge.success) {
    main = 'האתגר נגד הבוט לא הושלם.'; improve = 'נסו את האתגר שוב, והקפידו לבדוק את איומי הבוט אחרי כל מהלך שלו.';
  }
  // Personal exercise: an unseen puzzle of the weakest theme near the user's level, or the missed puzzle itself.
  const seen = new Set(attempts.map((a) => a.id));
  let exercise: PuzzleDef | null = null; let exerciseWhy = '';
  if (focusTheme) {
    exercise = PUZZLES.filter((p) => p.themes.includes(focusTheme!) && !ids.has(p.id)).sort((a, b) => (seen.has(a.id) ? 1 : 0) - (seen.has(b.id) ? 1 : 0) || Math.abs(a.rating - rating) - Math.abs(b.rating - rating))[0] ?? null;
    exerciseWhy = `חידת ${themeLabel(focusTheme)} חדשה — בדיוק הנושא שבו טעיתם היום.`;
  }
  if (!exercise && misses[0]) { exercise = PUZZLES.find((p) => p.id === misses[0].id) ?? null; exerciseWhy = 'החידה שפספסתם — נסו שוב, הפעם בלי למהר.'; }
  if (!exercise) {
    exercise = PUZZLES.filter((p) => !seen.has(p.id)).sort((a, b) => Math.abs(a.rating - (rating + 100)) - Math.abs(b.rating - (rating + 100)))[0] ?? null;
    exerciseWhy = 'לא היו טעויות היום — הנה חידה קצת יותר קשה מהרמה שלכם.';
  }
  return { good, main, improve, exercise, exerciseWhy };
}
