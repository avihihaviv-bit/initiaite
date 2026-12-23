// Spaced repetition for puzzles, derived from the attempt history (no extra state to get out of sync).
// A puzzle enters the review deck when it is missed or solved only with a hint. Each clean solve of a
// review moves it up one box; a new miss sends it back to box 0. Box intervals: 1, 3, 7, 16 days.
// After four clean reviews in a row the puzzle "graduates" and leaves the deck.
import type { PuzzleAttempt } from '../store/progress';

export const INTERVAL_DAYS = [1, 3, 7, 16];
const DAY = 86_400_000;

export interface ReviewItem {
  id: string;
  box: number; // 0..3; 4 = graduated
  lastTs: number;
  dueTs: number;
  misses: number;
  themes: string[];
  graduated: boolean;
}

export function reviewDeck(attempts: PuzzleAttempt[]): ReviewItem[] {
  const byId = new Map<string, PuzzleAttempt[]>();
  for (const a of attempts) { const l = byId.get(a.id) ?? []; l.push(a); byId.set(a.id, l); }
  const out: ReviewItem[] = [];
  for (const [id, list] of byId) {
    list.sort((a, b) => a.ts - b.ts);
    const clean = (a: PuzzleAttempt) => a.solved && !a.usedHint;
    const misses = list.filter((a) => !clean(a)).length;
    if (!misses) continue; // never missed: not part of the review deck
    let lastMiss = -1;
    list.forEach((a, i) => { if (!clean(a)) lastMiss = i; });
    // Clean solves after the last miss, counting at most one per day (re-solving five times in a row is not spacing).
    let box = 0; let lastCountedDay = -1;
    for (const a of list.slice(lastMiss + 1)) {
      const d = Math.floor(a.ts / DAY);
      if (d !== lastCountedDay) { box++; lastCountedDay = d; }
    }
    const last = list[list.length - 1];
    const graduated = box >= INTERVAL_DAYS.length;
    out.push({ id, box: Math.min(box, INTERVAL_DAYS.length), lastTs: last.ts, dueTs: graduated ? Infinity : last.ts + INTERVAL_DAYS[box] * DAY, misses, themes: last.themes, graduated });
  }
  return out.sort((a, b) => a.dueTs - b.dueTs);
}

export const duePuzzles = (attempts: PuzzleAttempt[], now = Date.now()) => reviewDeck(attempts).filter((r) => !r.graduated && r.dueTs <= now);

export function dueLabel(item: ReviewItem, now = Date.now()): string {
  if (item.graduated) return 'נלמד ✓';
  const d = Math.ceil((item.dueTs - now) / DAY);
  if (d <= 0) return 'לחזרה היום';
  if (d === 1) return 'מחר';
  return `בעוד ${d} ימים`;
}
