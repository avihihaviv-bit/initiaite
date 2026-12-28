// Bot pace and the saved unfinished game. Pure logic (no DOM besides localStorage), tested in activegame.test.ts.
import { Chess } from 'chess.js';

export const BOT_SECONDS = [3, 5, 10, 15] as const;
export type BotSeconds = (typeof BOT_SECONDS)[number];
export const DEFAULT_BOT_SECONDS: BotSeconds = 10;
const PACE_KEY = 'cm-bot-seconds';
export const loadBotSeconds = (): BotSeconds => {
  const n = Number(localStorage.getItem(PACE_KEY));
  return (BOT_SECONDS as readonly number[]).includes(n) ? (n as BotSeconds) : DEFAULT_BOT_SECONDS;
};
export const saveBotSeconds = (s: BotSeconds) => localStorage.setItem(PACE_KEY, String(s));

/** How long the bot waits before it moves. With a clock it never spends more than 1/25 of its remaining time. */
export function botDelay(seconds: number, msLeft?: number): number {
  const t = seconds * 1000;
  return msLeft === undefined ? t : Math.max(150, Math.min(t, msLeft / 25));
}

export interface ActiveGame {
  v: 1; moves: string[]; startFen?: string; level: string; style: string; userColor: 'w' | 'b';
  tc: string; left?: { w: number; b: number }; hints: number; guardStops: number;
}
const KEY = 'cm-active-game';
export const saveActive = (g: ActiveGame) => { try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage full or blocked */ } };
export const clearActive = () => localStorage.removeItem(KEY);

/** Replays a saved game move by move; returns null for anything damaged, illegal, empty or already finished. */
export function restore(raw: string | null): { saved: ActiveGame; game: Chess } | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as ActiveGame;
    if (saved.v !== 1 || !Array.isArray(saved.moves) || !saved.moves.length || !['w', 'b'].includes(saved.userColor)) return null;
    const game = new Chess(saved.startFen);
    for (const m of saved.moves) game.move(m);
    return game.isGameOver() ? null : { saved, game };
  } catch { return null; }
}
export const loadActive = () => restore(localStorage.getItem(KEY));
