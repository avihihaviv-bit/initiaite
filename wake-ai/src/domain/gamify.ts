import { isoDate } from './schedule';
import { ACTIVE } from './challenges';
import type { ChallengeAttempt, ChallengeKind, WakeRecord } from './types';

/** All progress is derived from recorded history, so it can never drift from it. Nothing is ever deducted. */
export const xpForWake = (w: WakeRecord) =>
  w.outcome !== 'completed' ? 0 : 50 + (w.snoozes === 0 ? 25 : 0) + (w.challengeKind !== 'none' ? 25 : 0);
export const xpForPractice = (a: ChallengeAttempt) => (a.success && !a.wakeId ? 10 : 0);

export const ON_TIME_MS = 10 * 60_000;
export const isOnTime = (w: WakeRecord) =>
  w.outcome === 'completed' && w.snoozes === 0 && w.dismissedAt !== null && w.dismissedAt - w.scheduledAt <= ON_TIME_MS;

export function levelFor(xp: number) {
  let level = 1, floor = 0, need = 200;
  while (xp >= floor + need) { floor += need; level++; need = 200 + (level - 1) * 100; }
  return { level, into: xp - floor, need, pct: Math.floor((xp - floor) / need * 100) };
}

/** Consecutive alarm days with an on-time wake. Days without an alarm neither help nor break it. */
export function streak(wakes: WakeRecord[]): { current: number; best: number } {
  const byDay = new Map<string, boolean>();
  for (const w of wakes) {
    if (w.outcome === 'skipped') continue;
    const key = isoDate(new Date(w.scheduledAt));
    byDay.set(key, (byDay.get(key) ?? false) || isOnTime(w));
  }
  let run = 0, best = 0;
  for (const key of [...byDay.keys()].sort()) {
    run = byDay.get(key) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return { current: run, best };
}

export const weekStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());

export interface Goal { id: string; value: number; target: number; done: boolean }
const goal = (id: string, value: number, target: number): Goal => ({ id, value: Math.min(value, target), target, done: value >= target });

export function weeklyGoals(wakes: WakeRecord[], attempts: ChallengeAttempt[], now: Date): Goal[] {
  const from = weekStart(now).getTime();
  const w = wakes.filter(x => x.scheduledAt >= from), a = attempts.filter(x => x.finishedAt >= from && x.success);
  return [
    goal('on_time_3', w.filter(isOnTime).length, 3),
    goal('no_snooze_4', w.filter(x => x.outcome === 'completed' && x.snoozes === 0).length, 4),
    goal('variety_3', new Set(a.map(x => x.kind)).size, 3),
  ];
}

export const ACHIEVEMENTS = ['first_wake', 'streak_3', 'streak_7', 'streak_30', 'wakes_25', 'wakes_100', 'moves_10', 'minds_25', 'early_5', 'explorer'] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number];

export function achievements(wakes: WakeRecord[], attempts: ChallengeAttempt[]): Goal[] {
  const done = wakes.filter(w => w.outcome === 'completed'), won = attempts.filter(a => a.success);
  const kinds = (...k: ChallengeKind[]) => won.filter(a => k.includes(a.kind)).length;
  const best = streak(wakes).best;
  const value: Record<AchievementId, [number, number]> = {
    first_wake: [done.length, 1], streak_3: [best, 3], streak_7: [best, 7], streak_30: [best, 30],
    wakes_25: [done.length, 25], wakes_100: [done.length, 100],
    moves_10: [kinds(...ACTIVE), 10], minds_25: [kinds('math', 'operator', 'series', 'memory', 'logic', 'slide', 'custom'), 25],
    early_5: [done.filter(w => new Date(w.scheduledAt).getHours() < 6).length, 5],
    explorer: [new Set(won.map(a => a.kind)).size, 5],
  };
  return ACHIEVEMENTS.map(id => goal(id, ...value[id]));
}

export const totalXp = (wakes: WakeRecord[], attempts: ChallengeAttempt[]) =>
  wakes.reduce((s, w) => s + xpForWake(w), 0) + attempts.reduce((s, a) => s + xpForPractice(a), 0);

/** Best results, from passed challenges and finished alarms only. */
export function records(wakes: WakeRecord[], attempts: ChallengeAttempt[]) {
  const done = wakes.filter(w => w.outcome === 'completed' && w.dismissedAt !== null && w.rangAt !== null);
  const fastest = done.reduce<WakeRecord | null>((b, w) => (!b || (w.dismissedAt as number) - w.scheduledAt < (b.dismissedAt as number) - b.scheduledAt ? w : b), null);
  const earliest = done.reduce<number | null>((b, w) => { const d = new Date(w.dismissedAt as number), m = d.getHours() * 60 + d.getMinutes(); return b === null || m < b ? m : b; }, null);
  const byKind = new Map<ChallengeKind, number>();
  for (const a of attempts) if (a.success) byKind.set(a.kind, Math.min(byKind.get(a.kind) ?? Infinity, a.finishedAt - a.startedAt));
  return { fastestMs: fastest ? Math.max(0, (fastest.dismissedAt as number) - fastest.scheduledAt) : null, earliestMinute: earliest, bestStreak: streak(wakes).best, byKind: [...byKind].sort((a, b) => a[1] - b[1]) };
}
