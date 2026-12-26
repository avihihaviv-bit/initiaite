import type { Alarm } from './types';

type Timing = Pick<Alarm, 'hour' | 'minute' | 'days' | 'onceDate' | 'enabled'>;

export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const at = (base: Date, offset: number, a: Timing) =>
  new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, a.hour, a.minute, 0, 0);

const onceAt = (a: Timing) => {
  const [y, m, d] = (a.onceDate ?? '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d, a.hour, a.minute, 0, 0) : null;
};

/** Next local wall-clock occurrence strictly after `now`. Mirrored by AlarmTime.kt; both run tests/fixtures/schedule.json. */
export function nextOccurrence(a: Timing, now: Date): Date | null {
  if (!a.enabled) return null;
  if (!a.days.length) {
    const t = onceAt(a);
    return t && t > now ? t : null;
  }
  for (let i = 0; i <= 7; i++) {
    const t = at(now, i, a);
    if (t > now && a.days.includes(t.getDay())) return t;
  }
  return null;
}

export function previousOccurrence(a: Timing, now: Date): Date | null {
  if (!a.days.length) {
    const t = onceAt(a);
    return t && t <= now ? t : null;
  }
  for (let i = 0; i >= -7; i--) {
    const t = at(now, i, a);
    if (t <= now && a.days.includes(t.getDay())) return t;
  }
  return null;
}

/** Date a one-time alarm should use when it is saved or switched back on. */
export function onceDateFor(hour: number, minute: number, now: Date): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute);
  return isoDate(today > now ? today : new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
}

/** How far ahead the back-up alarm is kept while a ring is being solved, and how often it is pushed ahead. */
export const GUARD_MS = 90_000, GUARD_RENEW_MS = 30_000;
/** The one-time alarm that rings again at `until`. Rounded up to a whole minute: rounding down made it ring over the challenge. */
export function backupAlarm(source: Alarm, id: string, until: number): Alarm {
  const at = new Date(Math.ceil(until / 60_000) * 60_000);
  return { ...source, id, enabled: true, days: [], hour: at.getHours(), minute: at.getMinutes(), onceDate: isoDate(at) };
}

export function soonest(alarms: Alarm[], now: Date): { alarm: Alarm; at: Date } | null {
  let best: { alarm: Alarm; at: Date } | null = null;
  for (const alarm of alarms) {
    const t = nextOccurrence(alarm, now);
    if (t && (!best || t < best.at)) best = { alarm, at: t };
  }
  return best;
}

export const DUE_WINDOW_MS = 30 * 60_000;

/**
 * iOS runs none of our code when an alarm goes off, so on open we work out
 * whether one is due: it occurred recently, after the alarm was last edited,
 * and has no outcome recorded yet.
 */
export function findDue(alarms: Alarm[], handled: (alarmId: string, scheduledAt: number) => boolean, now: Date) {
  let best: { alarm: Alarm; scheduledAt: number } | null = null;
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const t = previousOccurrence(alarm, now)?.getTime();
    if (t === undefined || now.getTime() - t > DUE_WINDOW_MS || t < alarm.updatedAt || handled(alarm.id, t)) continue;
    if (!best || t > best.scheduledAt) best = { alarm, scheduledAt: t };
  }
  return best;
}

export interface PlannedNotification {
  id: string;
  alarmId: string;
  /** Local components. `weekday` set (0 = Sunday) means repeats weekly. */
  weekday: number | null;
  year: number | null; month: number | null; day: number | null;
  hour: number; minute: number; second: number;
}

export const IOS_PENDING_LIMIT = 64;
const CHAIN_GAP_S = 30;
const CHAIN_MAX = 20;

/**
 * iOS keeps only 64 pending notifications, each with at most 30s of sound.
 * Every enabled occurrence gets one notification first (repeating ones survive
 * the app never being opened); what is left of the budget becomes a chain of
 * follow-ups for the soonest alarms so they keep ringing.
 */
export function planIosNotifications(alarms: Alarm[], now: Date, reserve = 4): PlannedNotification[] {
  const budget = IOS_PENDING_LIMIT - reserve;
  const out: PlannedNotification[] = [];
  const upcoming = alarms
    .map(alarm => ({ alarm, at: nextOccurrence(alarm, now) }))
    .filter((x): x is { alarm: Alarm; at: Date } => !!x.at)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const dated = (id: string, alarmId: string, t: Date): PlannedNotification => ({
    id, alarmId, weekday: null, year: t.getFullYear(), month: t.getMonth() + 1, day: t.getDate(),
    hour: t.getHours(), minute: t.getMinutes(), second: t.getSeconds(),
  });
  for (const { alarm, at: t } of upcoming) {
    if (!alarm.days.length) out.push(dated(`${alarm.id}:once`, alarm.id, t));
    else for (const d of [...alarm.days].sort()) {
      out.push({ id: `${alarm.id}:w${d}`, alarmId: alarm.id, weekday: d, year: null, month: null, day: null, hour: alarm.hour, minute: alarm.minute, second: 0 });
    }
  }
  if (out.length > budget) return out.slice(0, budget);
  for (const { alarm, at: t } of upcoming) {
    const n = Math.min(CHAIN_MAX, budget - out.length);
    for (let i = 1; i <= n; i++) out.push(dated(`${alarm.id}:c${i}`, alarm.id, new Date(t.getTime() + i * CHAIN_GAP_S * 1000)));
  }
  return out;
}
