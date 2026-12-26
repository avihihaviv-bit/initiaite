import { isOnTime } from './gamify';
import { isoDate } from './schedule';
import type { ChallengeAttempt, WakeRecord } from './types';

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const minutesOfDay = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };

/** Null always means "not measured", so the UI can say so rather than show a zero. */
export function summarize(wakes: WakeRecord[], attempts: ChallengeAttempt[], days: number, now: Date) {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime();
  const w = wakes.filter(x => x.scheduledAt >= from && x.outcome !== 'skipped');
  const done = w.filter(x => x.outcome === 'completed' && x.dismissedAt !== null);
  const a = attempts.filter(x => x.finishedAt >= from);
  const times = w.flatMap(x => (x.outcome === 'completed' && x.challengeMs !== null && x.challengeKind !== 'none' ? [x.challengeMs] : []));
  return {
    alarms: w.length,
    completed: done.length,
    onTimePct: w.length ? Math.round(w.filter(isOnTime).length / w.length * 100) : null,
    avgAlarmMinutes: mean(done.map(x => minutesOfDay(x.scheduledAt))),
    avgUpMinutes: mean(done.map(x => minutesOfDay(x.dismissedAt as number))),
    avgDelayMs: mean(done.map(x => (x.dismissedAt as number) - x.scheduledAt)),
    snoozes: w.reduce((s, x) => s + x.snoozes, 0),
    avgChallengeMs: mean(times),
    successPct: a.length ? Math.round(a.filter(x => x.success).length / a.length * 100) : null,
    byDay: Array.from({ length: days }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1 + i);
      const key = isoDate(d);
      const delays = done.filter(x => isoDate(new Date(x.scheduledAt)) === key).map(x => ((x.dismissedAt as number) - x.scheduledAt) / 60_000);
      return { date: d, delayMin: mean(delays) };
    }),
    byWeekday: Array.from({ length: 7 }, (_, day) => {
      const on = w.filter(x => new Date(x.scheduledAt).getDay() === day);
      return { day, alarms: on.length, onTimePct: on.length ? Math.round(on.filter(isOnTime).length / on.length * 100) : null };
    }),
  };
}
/** This period against the one before it, in points of "on time". Null without at least three alarms in each. */
export function trend(wakes: WakeRecord[], days: number, now: Date): number | null {
  const start = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n + 1).getTime(), rung = wakes.filter(w => w.outcome !== 'skipped');
  const pct = (w: WakeRecord[]) => w.filter(isOnTime).length / w.length * 100;
  const cur = rung.filter(w => w.scheduledAt >= start(days)), old = rung.filter(w => w.scheduledAt >= start(days * 2) && w.scheduledAt < start(days));
  return cur.length < 3 || old.length < 3 ? null : Math.round(pct(cur) - pct(old));
}
/** How far getting up strays from the average time, in minutes. Weekends count: that is the point. */
export function spread(wakes: WakeRecord[], days: number, now: Date): number | null {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).getTime(), ups = wakes.filter(w => w.scheduledAt >= from && w.outcome === 'completed' && w.dismissedAt !== null).map(w => minutesOfDay(w.dismissedAt as number)), m = mean(ups);
  return m === null || ups.length < 3 ? null : Math.round(Math.sqrt(mean(ups.map(x => (x - m) ** 2)) as number));
}
export type Summary = ReturnType<typeof summarize>;
