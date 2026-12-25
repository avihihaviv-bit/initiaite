import type { Difficulty } from './types';
import type { Rng } from './math';

export type MemoryMode = 'numbers' | 'colors' | 'symbols' | 'cards';
export interface MemoryRound { mode: MemoryMode; items: string[]; choices: string[]; showMs: number }

export const COLORS = ['violet', 'blue', 'cyan', 'amber', 'rose', 'green'];
export const SYMBOLS = ['▲', '●', '■', '◆', '★', '✚', '☾', '♥'];
const MODES: MemoryMode[] = ['numbers', 'colors', 'symbols', 'cards'];

export function shuffle<T>(xs: readonly T[], r: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Gets longer each round, and rotates the kind of thing to remember. */
export function memoryRound(difficulty: Difficulty, index: number, r: Rng = Math.random): MemoryRound {
  const mode = MODES[index % MODES.length] as MemoryMode;
  const base = { easy: 3, medium: 4, hard: 5 }[difficulty];
  if (mode === 'cards') {
    const pairs = Math.min(SYMBOLS.length, base + Math.floor(index / 4));
    const faces = shuffle(SYMBOLS, r).slice(0, pairs);
    return { mode, items: shuffle([...faces, ...faces], r), choices: [], showMs: 0 };
  }
  const length = base + Math.floor(index / 2);
  const pool = mode === 'numbers' ? ['1', '2', '3', '4', '5', '6', '7', '8', '9'] : mode === 'colors' ? COLORS : shuffle(SYMBOLS, r).slice(0, 6);
  const items: string[] = [];
  while (items.length < length) {
    const next = pool[Math.floor(r() * pool.length)] as string;
    if (next !== items[items.length - 1]) items.push(next);
  }
  return { mode, items, choices: pool, showMs: { easy: 900, medium: 750, hard: 600 }[difficulty] };
}
