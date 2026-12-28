// The app's verdict on a gambit comes only from gambit-evals.json, measured by scripts/eval-gambits.ts
// with Stockfish. Thresholds are in centipawns from the gambiteer's point of view.
import evals from './gambit-evals.json';
import { GAMBIT_INFO } from './gambits';

export interface GambitEval { offered: number; accepted: number | null; end: number; depth: number }
export type Verdict = 'sound' | 'playable' | 'dubious' | 'unsound';
export const VERDICT_HE: Record<Verdict, { label: string; tone: 'green' | 'blue' | 'yellow' | 'red'; text: string }> = {
  sound: { label: 'תקין לפי Stockfish', tone: 'green', text: 'אחרי הקרבת החומר המנוע עדיין רואה עמדה מאוזנת: הפיצוי מספיק.' },
  playable: { label: 'שחיק', tone: 'blue', text: 'המנוע מעדיף מעט את הצד השני, אבל ברמת מועדונים זה בהחלט משחק.' },
  dubious: { label: 'מפוקפק', tone: 'yellow', text: 'עם הגנה מדויקת הצד השני עדיף בבירור. טוב כהפתעה, פחות כרפרטואר קבוע.' },
  unsound: { label: 'לא תקין', tone: 'red', text: 'לפי המנוע, עם הגנה נכונה הגמביט פשוט מפסיד חומר. כדאי להכיר אותו כדי להעניש אותו.' },
};

export function gambitEval(id: string): GambitEval | undefined {
  return (evals as Record<string, GambitEval>)[id];
}
/** The key number: the evaluation once the material was taken (or just offered, if it is not a capture). */
export function gambitScore(id: string): number | undefined {
  const e = gambitEval(id);
  return e ? (e.accepted ?? e.offered) : undefined;
}
export function gambitVerdict(id: string): Verdict | undefined {
  const s = gambitScore(id);
  if (s === undefined) return undefined;
  return s >= -50 ? 'sound' : s >= -120 ? 'playable' : s >= -250 ? 'dubious' : 'unsound';
}
export const isGambit = (id: string) => id in GAMBIT_INFO;
export const fmtPawns = (cp: number) => (Math.abs(cp) >= 9000 ? (cp > 0 ? 'מט' : 'מט נגד') : `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`);
