import { defaultChallenge } from '../src/domain/challenges';
import { NO_OPTIONS } from '../src/domain/options';
import type { Alarm, WakeRecord } from '../src/domain/types';

export const alarm = (p: Partial<Alarm> = {}): Alarm => ({
  id: 'a1', label: 'Work', hour: 7, minute: 0, days: [1, 2, 3, 4, 5], onceDate: null, enabled: true, soundId: 'aurora', gentle: true, vibrate: true,
  challenge: defaultChallenge('math'), snoozeMinutes: 5, snoozeMax: 2, options: NO_OPTIONS, createdAt: 0, updatedAt: 0, ...p,
});
export const wake = (at: Date, p: Partial<WakeRecord> = {}): WakeRecord => ({
  id: String(at.getTime()), alarmId: 'a1', label: '', scheduledAt: at.getTime(), rangAt: at.getTime(), dismissedAt: at.getTime() + 120_000,
  snoozes: 0, outcome: 'completed', challengeKind: 'math', challengeMs: 60_000, ...p,
});
export const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
