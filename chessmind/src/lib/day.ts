// The parts of a daily session and its three lengths.
import type { SessionRecord } from '../store/progress';

export type SegKey = 'tactics' | 'concept' | 'practice' | 'think' | 'challenge' | 'endgame' | 'review';
export type DayMode = 'quick' | 'normal' | 'full';
/** `to` is the name after the prefix "ל" on the "next" button. */
export const SEG: Record<SegKey, { he: string; to: string; desc: string }> = {
  tactics: { he: 'חידות', to: 'חידות', desc: 'קודם חזרות מהמחברת, אחר כך נושאי היום' },
  concept: { he: 'נושא חדש', to: 'נושא החדש', desc: 'הדגמה על הלוח, צעד אחר צעד' },
  practice: { he: 'תרגול', to: 'תרגול', desc: 'עכשיו אתם, ואז מבחן קצר' },
  think: { he: 'חשיבה', to: 'חשיבה', desc: 'סורקים עמדה לפני שמחליטים' },
  challenge: { he: 'אתגר', to: 'אתגר', desc: 'עמדה אמיתית נגד הבוט' },
  endgame: { he: 'תרגיל סיום', to: 'תרגיל סיום', desc: 'תרגיל סיום נגד Stockfish' },
  review: { he: 'סיכום', to: 'סיכום', desc: 'מה עבד, מה לשפר ותרגיל אישי' },
};
export const MODES: Record<DayMode, { he: string; total: number; segs: [SegKey, number][]; puzzles: number; desc: string }> = {
  quick: { he: 'מהיר', total: 5, puzzles: 5, segs: [['tactics', 4], ['review', 1]], desc: 'חידות בנקודות התורפה שלכם. לא מקדם את יום התוכנית.' },
  normal: { he: 'רגיל', total: 20, puzzles: 8, segs: [['tactics', 4], ['concept', 4], ['practice', 5], ['challenge', 5], ['review', 2]], desc: 'האימון היומי של התוכנית.' },
  full: { he: 'מלא', total: 30, puzzles: 8, segs: [['tactics', 5], ['concept', 4], ['practice', 4], ['think', 5], ['challenge', 5], ['endgame', 5], ['review', 2]], desc: 'הרגיל, ובנוסף אימון חשיבה ותרגיל סיום.' },
};
export const segsOf = (s: SessionRecord): SegKey[] => (s.segs as SegKey[] | undefined) ?? MODES[s.mode ?? 'normal'].segs.map((x) => x[0]);
export const minOf = (s: SessionRecord, k: SegKey) => MODES[s.mode ?? 'normal'].segs.find((x) => x[0] === k)?.[1] ?? 4;
