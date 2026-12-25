import { previousOccurrence } from './schedule';
import type { Alarm, ChallengeKind, WakeRecord } from './types';

export interface Ring { alarmId: string; label: string; scheduledAt: number; rangAt: number; snoozes: number; snoozeMax: number }
export interface RingEvent extends Ring { id: string; type: 'rang' | 'snoozed' | 'dismissed' | 'missed' | 'skipped'; at: number }

export const wakeId = (alarmId: string, scheduledAt: number) => `${alarmId}:${scheduledAt}`;

/** Folds the native journal into one history row per occurrence. Replaying an event changes nothing. */
export function applyEvent(w: WakeRecord | null, e: RingEvent, kind: ChallengeKind): WakeRecord {
  const r: WakeRecord = w ?? {
    id: wakeId(e.alarmId, e.scheduledAt), alarmId: e.alarmId, label: e.label, scheduledAt: e.scheduledAt, rangAt: e.rangAt,
    dismissedAt: null, snoozes: 0, outcome: 'missed', challengeKind: kind, challengeMs: null,
  };
  const next = { ...r, snoozes: Math.max(r.snoozes, e.snoozes), rangAt: Math.min(r.rangAt ?? e.rangAt, e.rangAt) };
  if (r.outcome === 'completed') return next;
  if (e.type === 'dismissed') return { ...next, outcome: 'completed', dismissedAt: e.at };
  if (e.type === 'skipped') return { ...next, outcome: 'skipped' };
  return next;
}

/**
 * iOS never tells us an alarm rang if the app was not opened. Those occurrences are
 * recorded with rangAt = null and shown as "not confirmed", never as a measured miss.
 */
export function unconfirmed(alarms: Alarm[], handled: (id: string) => boolean, now: Date, windowMs: number): WakeRecord[] {
  const out: WakeRecord[] = [];
  const oldest = now.getTime() - 14 * 86_400_000;
  for (const a of alarms) {
    if (!a.enabled) continue;
    let t = previousOccurrence(a, now);
    while (t && t.getTime() >= Math.max(oldest, a.updatedAt)) {
      const at = t.getTime(), id = wakeId(a.id, at);
      if (now.getTime() - at > windowMs && !handled(id))
        out.push({ id, alarmId: a.id, label: a.label, scheduledAt: at, rangAt: null, dismissedAt: null, snoozes: 0, outcome: 'missed', challengeKind: a.challenge.kind, challengeMs: null });
      t = a.days.length ? previousOccurrence(a, new Date(at - 1)) : null;
    }
  }
  return out;
}
