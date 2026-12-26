import type { Rng } from './math';
import { shuffle } from './memory';
import type { Difficulty } from './types';

const int = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const pick = <T>(r: Rng, xs: readonly T[]) => xs[Math.floor(r() * xs.length)] as T;

/** a ? b = c. Only questions with a single right sign are asked. */
export interface OperatorQuestion { a: number; b: number; result: number; answer: Op }
export const OPS = ['+', '−', '×', '÷'] as const;
export type Op = (typeof OPS)[number];
export const operate = (a: number, op: Op, b: number) => (op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b);
export function operatorQuestion(d: Difficulty, r: Rng = Math.random): OperatorQuestion {
  for (;;) {
    const top = { easy: 9, medium: 15, hard: 25 }[d], answer = pick(r, OPS), b = int(r, 2, top), a = answer === '÷' ? b * int(r, 2, 12) : answer === '−' ? b + int(r, 1, top) : int(r, 2, top);
    const result = operate(a, answer, b);
    if (OPS.filter(o => operate(a, o, b) === result).length === 1) return { a, b, result, answer };
  }
}

export interface SeriesQuestion { shown: number[]; answer: number; options: number[] }
export function seriesQuestion(d: Difficulty, r: Rng = Math.random): SeriesQuestion {
  const a = int(r, 1, 12), k = int(r, 2, d === 'easy' ? 6 : 9), kind = d === 'easy' ? 0 : d === 'medium' ? int(r, 0, 2) : int(r, 1, 4);
  const make = [
    (i: number) => a + i * k, (i: number) => a + 60 - i * k, (i: number) => a * 2 ** i,
    (i: number) => a + (i * (i + 1)) / 2 * Math.min(k, 4), (i: number) => (i % 2 ? a + ((i - 1) / 2) * k + k * 2 : a + (i / 2) * k),
  ][kind] as (i: number) => number;
  const n = kind === 4 ? 6 : 4, shown = Array.from({ length: n }, (_, i) => make(i)), answer = make(n);
  const options = new Set([answer]);
  for (const x of shuffle([1, -1, 2, -2, k, -k, 10], r)) if (options.size < 4) options.add(answer + x);
  return { shown, answer, options: shuffle([...options], r) };
}

/** Name the ink, not the word. */
export interface StroopQuestion { word: string; ink: string }
export function stroopQuestion(colors: readonly string[], r: Rng = Math.random): StroopQuestion {
  const ink = pick(r, colors);
  return { ink, word: r() < 0.8 ? pick(r, colors.filter(c => c !== ink)) : ink };
}

/** Reaction: three correct answers in the time limit; the wait cannot be guessed. */
export const reactionWait = (r: Rng = Math.random) => 1200 + Math.floor(r() * 2600);
export const REACTION_LIMIT: Record<Difficulty, number> = { easy: 900, medium: 650, hard: 480 };

/** Sliding puzzle; 0 is the gap. Built by legal moves from the solved board, so it can always be solved. */
export const slideSize = (d: Difficulty) => (d === 'hard' ? 4 : 3);
export const slideSolved = (b: number[]) => b.every((v, i) => v === (i + 1) % b.length);
export function slideMoves(b: number[]): number[] {
  const n = Math.sqrt(b.length), g = b.indexOf(0), x = g % n, y = Math.floor(g / n), out: number[] = [];
  if (x > 0) out.push(g - 1);
  if (x < n - 1) out.push(g + 1);
  if (y > 0) out.push(g - n);
  if (y < n - 1) out.push(g + n);
  return out;
}
export function slide(b: number[], at: number): number[] {
  if (!slideMoves(b).includes(at)) return b;
  const next = [...b], g = b.indexOf(0);
  [next[g], next[at]] = [next[at] as number, 0];
  return next;
}
export function slideBoard(d: Difficulty, r: Rng = Math.random): number[] {
  const n = slideSize(d) ** 2, steps = { easy: 14, medium: 40, hard: 60 }[d];
  let b = Array.from({ length: n }, (_, i) => (i + 1) % n), last = -1;
  for (let i = 0; i < steps || slideSolved(b); i++) { const g = b.indexOf(0), at = pick(r, slideMoves(b).filter(m => m !== last)); b = slide(b, at); last = g; }
  return b;
}

/** Counts steps from accelerometer magnitude (in g): a peak, a dip, and a human rhythm. */
export class StepCounter {
  count = 0;
  private slow = 1;
  private high = false;
  private last = -Infinity;
  private run: number[] = [];
  push(x: number, y: number, z: number, t: number): number {
    const g = Math.hypot(x, y, z);
    this.slow += 0.05 * (g - this.slow);
    const v = g - this.slow;
    if (!this.high && v > 0.12) {
      this.high = true;
      const gap = t - this.last;
      this.last = t;
      if (gap < 250) return this.count;
      if (gap > 1500) this.run = [];
      this.run.push(t);
      // The first steps are held back until there is a rhythm, so picking up the phone is not a walk.
      if (this.run.length === 4) this.count += 4;
      else if (this.run.length > 4) this.count++;
    } else if (this.high && v < 0.02) this.high = false;
    return this.count;
  }
}
/** Typing must be exact apart from case, double spaces and typographic quotes. */
const plain = (s: string) => s.normalize('NFKC').replace(/[“”״]/g, '"').replace(/[‘’׳]/g, "'").replace(/[־–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();
export const typedRight = (want: string, got: string) => plain(want) === plain(got);
/** How much of the sentence is right so far, for the progress bar. */
export function typedUpTo(want: string, got: string): number { const a = plain(want), b = plain(got); let i = 0; while (i < b.length && a[i] === b[i]) i++; return a.length ? i / a.length : 0; }
