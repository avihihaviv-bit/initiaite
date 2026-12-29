// Pure puzzle rules: judging a move that isn't the stored solution, and choosing the next puzzle.
import type { EngineLine } from './engine';
import type { PuzzleDef } from '../data/puzzles';

/** Engine score as one number; a mate is worth ±10000 minus its distance. */
export const scoreOf = (l: EngineLine | undefined): number => (l ? (l.mate !== null ? (l.mate > 0 ? 10000 - l.mate : -10000 - l.mate) : l.cp ?? 0) : 0);
export const fmtScore = (v: number) => (Math.abs(v) >= 9000 ? (v > 0 ? 'מט בכוח' : 'מקבלים מט') : `${v > 0 ? '+' : ''}${(v / 100).toFixed(1)}`);

export type Verdict = 'accept' | 'soft' | 'wrong';
/**
 * Judge a legal move that differs from the solution.
 * `reply` is the engine line after the player's move (seen by the opponent); `best` is the solution's score for the player.
 * accept = as good as the solution; soft = still clearly winning, so the player may try again without a mistake.
 */
export function judge(reply: EngineLine | undefined, best: number | null, mateLeft: number | null): Verdict {
  if (!reply) return 'wrong'; // no legal reply and no mate: a draw
  const mine = -scoreOf(reply);
  if (mateLeft !== null) return mine >= 9000 && 10000 - mine <= mateLeft ? 'accept' : mine >= 300 ? 'soft' : 'wrong';
  if (best === null) return 'wrong';
  if (best >= 9000) return mine >= 9000 ? 'accept' : mine >= 300 ? 'soft' : 'wrong';
  if (mine >= 150 && mine >= best - Math.max(60, best * 0.1)) return 'accept';
  return mine >= 200 && mine >= best * 0.5 ? 'soft' : 'wrong';
}

export type Difficulty = 'auto' | 'easy' | 'medium' | 'hard';
// Cut points follow the real spread of the collection (most puzzles are rated 400–900 on the app's scale).
export const inDifficulty = (p: { rating: number }, d: Difficulty) => d === 'auto' || (d === 'easy' ? p.rating < 600 : d === 'medium' ? p.rating >= 600 && p.rating < 780 : p.rating >= 780);

/** Closest rating first, preferring puzzles not shown this session, then not solved, then not tried recently. */
export function pickPuzzle<T extends Pick<PuzzleDef, 'id' | 'rating'>>(pool: T[], o: { target: number; seen: ReadonlySet<string>; attempts: { id: string; solved: boolean }[]; random?: () => number }): T | null {
  if (!pool.length) return null;
  const solved = new Set(o.attempts.filter((a) => a.solved).map((a) => a.id));
  const recent = new Set(o.attempts.slice(-30).map((a) => a.id));
  const unseen = pool.filter((p) => !o.seen.has(p.id));
  const tiers = [unseen.filter((p) => !solved.has(p.id) && !recent.has(p.id)), unseen.filter((p) => !solved.has(p.id)), unseen.filter((p) => !recent.has(p.id)), unseen, pool];
  const list = tiers.find((t) => t.length)!;
  const near = [...list].sort((a, b) => Math.abs(a.rating - o.target) - Math.abs(b.rating - o.target)).slice(0, 4);
  return near[Math.floor((o.random ?? Math.random)() * near.length)];
}
