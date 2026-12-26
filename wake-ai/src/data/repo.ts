import { parseChallenge } from '../domain/challenges';
import { parseOptions } from '../domain/options';
import type { Alarm, ChallengeAttempt, ChallengeKind, WakeOutcome, WakeRecord } from '../domain/types';
import { put, TABLES, type Db, type Row, type Table } from './db';

const json = (s: unknown): unknown => { try { return typeof s === 'string' ? JSON.parse(s) : null; } catch { return null; } };

export async function listAlarms(db: Db): Promise<Alarm[]> {
  const rows = await db.all(`SELECT a.*, s.hour, s.minute, s.days, s.once_date, c.kind, c.difficulty, c.count, c.phrase, c.spec, c.ref
    FROM alarms a JOIN alarm_schedules s ON s.id = a.id LEFT JOIN challenges c ON c.id = a.id
    WHERE a.deleted_at IS NULL ORDER BY s.hour, s.minute, a.created_at`);
  return rows.map(r => ({
    id: r.id as string, label: (r.label as string) ?? '', hour: r.hour as number, minute: r.minute as number,
    days: ((json(r.days) as number[] | null) ?? []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6), onceDate: r.once_date as string | null,
    enabled: r.enabled === 1, soundId: (r.sound_id as string) ?? 'aurora', gentle: r.gentle === 1, vibrate: r.vibrate === 1,
    challenge: parseChallenge({ kind: r.kind, difficulty: r.difficulty, count: r.count, phrase: r.phrase, spec: json(r.spec), ref: r.ref }),
    options: parseOptions(json(r.options)),
    snoozeMinutes: r.snooze_minutes as number, snoozeMax: r.snooze_max as number, createdAt: r.created_at as number, updatedAt: r.updated_at as number,
  }));
}

export async function saveAlarm(db: Db, a: Alarm, now: number) {
  await db.transaction(async () => {
    await put(db, 'alarms', a.id, { label: a.label, enabled: a.enabled ? 1 : 0, sound_id: a.soundId, gentle: a.gentle ? 1 : 0, vibrate: a.vibrate ? 1 : 0, snooze_minutes: a.snoozeMinutes, snooze_max: a.snoozeMax, created_at: a.createdAt, options: JSON.stringify(a.options) }, now);
    await put(db, 'alarm_schedules', a.id, { hour: a.hour, minute: a.minute, days: JSON.stringify(a.days), once_date: a.onceDate }, now);
    const c = a.challenge;
    await put(db, 'challenges', a.id, { kind: c.kind, difficulty: c.difficulty, count: c.count, phrase: c.phrase ?? null, spec: c.spec ? JSON.stringify(c.spec) : null, ref: c.ref ?? null }, now);
  });
}
export async function deleteAlarm(db: Db, id: string, now: number) {
  await db.transaction(async () => {
    for (const t of ['alarms', 'alarm_schedules', 'challenges'] as const) await db.run(`UPDATE ${t} SET deleted_at = ?, updated_at = ?, dirty = 1 WHERE id = ?`, [now, now, id]);
  });
}

const toWake = (r: Row): WakeRecord => ({
  id: r.id as string, alarmId: r.alarm_id as string, label: (r.label as string) ?? '', scheduledAt: r.scheduled_at as number, rangAt: r.rang_at as number | null,
  dismissedAt: r.dismissed_at as number | null, snoozes: r.snoozes as number, outcome: r.outcome as WakeOutcome, challengeKind: r.challenge_kind as ChallengeKind, challengeMs: r.challenge_ms as number | null,
});
export const listWakes = async (db: Db) => (await db.all('SELECT * FROM wake_history WHERE deleted_at IS NULL ORDER BY scheduled_at')).map(toWake);
export const getWake = async (db: Db, id: string) => (await db.all('SELECT * FROM wake_history WHERE id = ?', [id])).map(toWake)[0] ?? null;
export const saveWake = (db: Db, w: WakeRecord, now: number) => put(db, 'wake_history', w.id, {
  alarm_id: w.alarmId, label: w.label, scheduled_at: w.scheduledAt, rang_at: w.rangAt, dismissed_at: w.dismissedAt, snoozes: w.snoozes, outcome: w.outcome, challenge_kind: w.challengeKind, challenge_ms: w.challengeMs,
}, now);

export const listAttempts = async (db: Db): Promise<ChallengeAttempt[]> =>
  (await db.all('SELECT * FROM challenge_attempts WHERE deleted_at IS NULL ORDER BY finished_at')).map(r => ({
    id: r.id as string, wakeId: r.wake_id as string | null, kind: r.kind as ChallengeKind, startedAt: r.started_at as number, finishedAt: r.finished_at as number, success: r.success === 1, mistakes: r.mistakes as number,
  }));
export const saveAttempt = (db: Db, a: ChallengeAttempt, now: number) => put(db, 'challenge_attempts', a.id, {
  wake_id: a.wakeId, kind: a.kind, started_at: a.startedAt, finished_at: a.finishedAt, success: a.success ? 1 : 0, mistakes: a.mistakes,
}, now);

export async function loadPrefs(db: Db): Promise<Record<string, unknown>> {
  const rows = await db.all('SELECT id, value FROM user_preferences WHERE deleted_at IS NULL');
  return Object.fromEntries(rows.map(r => [r.id as string, json(r.value)]));
}
export const savePref = (db: Db, key: string, value: unknown, now: number) => put(db, 'user_preferences', key, { value: JSON.stringify(value) }, now);

export interface Sound { id: string; name: string; uri: string; notificationName: string | null }
export const listSounds = async (db: Db): Promise<Sound[]> =>
  (await db.all('SELECT * FROM alarm_sounds ORDER BY created_at')).map(r => ({ id: r.id as string, name: r.name as string, uri: r.uri as string, notificationName: r.notification_name as string | null }));
export const saveSound = (db: Db, s: Sound, now: number) => db.run('INSERT OR REPLACE INTO alarm_sounds VALUES (?, ?, ?, ?, ?)', [s.id, s.name, s.uri, s.notificationName, now]);
export const removeSound = (db: Db, id: string) => db.run('DELETE FROM alarm_sounds WHERE id = ?', [id]);

/** Stores derived progress for sync and records when each achievement was first reached. Returns the new ones. */
export async function saveProgress(db: Db, stats: { xp: number; level: number; streak: number; best_streak: number }, unlocked: string[], now: number): Promise<string[]> {
  const [old] = await db.all('SELECT * FROM user_statistics WHERE id = ?', ['me']);
  if (!old || TABLES.user_statistics.some(k => old[k] !== stats[k])) await put(db, 'user_statistics', 'me', stats, now);
  const have = new Set((await db.all<{ id: string }>('SELECT id FROM achievements')).map(r => r.id));
  const fresh = unlocked.filter(id => !have.has(id));
  for (const id of fresh) await put(db, 'achievements', id, { unlocked_at: now }, now);
  return fresh;
}

/** Erases everything stored on this device. */
export async function eraseLocal(db: Db) {
  await db.transaction(async () => {
    for (const t of [...Object.keys(TABLES), 'alarm_sounds', 'users', 'sync_state']) await db.run(`DELETE FROM ${t}`);
  });
}
export async function exportAll(db: Db) {
  const out: Record<string, Row[]> = {};
  for (const t of [...(Object.keys(TABLES) as Table[]), 'alarm_sounds'] as string[]) out[t] = await db.all(`SELECT * FROM ${t}`);
  return out;
}
