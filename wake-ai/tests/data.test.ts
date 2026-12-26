import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { alarm, wake } from './helpers';
import { migrate, type Db, type Row, type Table } from '../src/data/db';
import { DEFAULT_PRE, DEFAULT_WALLPAPER, NO_OPTIONS } from '../src/domain/options';
import * as repo from '../src/data/repo';
import { sync, type Remote } from '../src/data/sync';
import { applyEvent, unconfirmed, type RingEvent } from '../src/domain/ring';

const open = async (): Promise<Db> => {
  const s = new DatabaseSync(':memory:');
  const db: Db = {
    exec: async q => { s.exec(q); },
    run: async (q, p = []) => { s.prepare(q).run(...p); },
    all: async <T,>(q: string, p: (string | number | null)[] = []) => s.prepare(q).all(...p) as T[],
    transaction: async w => { s.exec('BEGIN'); try { await w(); s.exec('COMMIT'); } catch (e) { s.exec('ROLLBACK'); throw e; } },
  };
  await migrate(db);
  return db;
};
/** Same rule as the server trigger: newer updated_at wins. */
const server = () => {
  const rows = new Map<string, Row & { synced_at: string }>();
  let clock = 0;
  const remote: Remote = {
    push: async (t, rs) => { for (const r of rs) { const k = `${t}/${r.id}`, old = rows.get(k); if (!old || (r.updated_at as number) > (old.updated_at as number)) rows.set(k, { ...r, synced_at: String(++clock).padStart(9, '0') }); } },
    pull: async (t, c, n) => [...rows].filter(([k, r]) => k.startsWith(t + '/') && (!c || r.synced_at > c)).map(([, r]) => r).sort((a, b) => (a.synced_at < b.synced_at ? -1 : 1)).slice(0, n),
  };
  return { remote, rows };
};

let db: Db;
beforeEach(async () => { db = await open(); });

describe('repository', () => {
  it('round-trips an alarm, including an AI challenge', async () => {
    const a = alarm({ days: [], onceDate: '2026-12-26', challenge: { kind: 'custom', difficulty: 'hard', count: 1, spec: { title: 'x', steps: [{ type: 'math', expression: '2*3' }] } } });
    await repo.saveAlarm(db, a, 5);
    expect(await repo.listAlarms(db)).toEqual([{ ...a, updatedAt: 5 }]);
    await repo.deleteAlarm(db, a.id, 6);
    expect(await repo.listAlarms(db)).toEqual([]);
  });
  it('keeps gentle alarm, wallpaper, extra challenges and the saved photo', async () => {
    const a = alarm({ challenge: { kind: 'photo', difficulty: 'easy', count: 1, ref: 'p1' }, options: { ...NO_OPTIONS, pre: { ...DEFAULT_PRE, minutes: 15 }, wallpaper: { ...DEFAULT_WALLPAPER, zoom: 2 }, follow: { every: 5, times: 2 }, more: [{ kind: 'pushups', difficulty: 'easy', count: 10 }] } });
    await repo.saveAlarm(db, a, 5);
    expect(await repo.listAlarms(db)).toEqual([{ ...a, updatedAt: 5 }]);
  });
  it('an alarm saved by the first version still loads', async () => {
    await repo.saveAlarm(db, alarm(), 5);
    await db.run('UPDATE alarms SET options = NULL');
    expect((await repo.listAlarms(db))[0]?.options).toEqual(NO_OPTIONS);
  });
  it('migrating twice is harmless; a failed save leaves nothing half-written', async () => {
    await migrate(db);
    await expect(repo.saveAlarm(db, { ...alarm(), challenge: null as never }, 1)).rejects.toThrow();
    expect(await db.all('SELECT * FROM alarms')).toEqual([]);
  });
  it('unlocks each achievement once and erases everything on request', async () => {
    const s = { xp: 1, level: 1, streak: 0, best_streak: 0 };
    expect(await repo.saveProgress(db, s, ['a'], 1)).toEqual(['a']);
    expect(await repo.saveProgress(db, s, ['a', 'b'], 2)).toEqual(['b']);
    await repo.saveAlarm(db, alarm(), 1);
    await repo.eraseLocal(db);
    expect(Object.values(await repo.exportAll(db)).flat()).toEqual([]);
  });
});

describe('sync', () => {
  it('moves alarms between devices, newest edit wins, deletes propagate', async () => {
    const other = await open(), { remote } = server();
    await repo.saveAlarm(db, alarm({ label: 'one' }), 10);
    await sync(db, remote); await sync(other, remote);
    expect((await repo.listAlarms(other))[0]?.label).toBe('one');
    await repo.saveAlarm(db, alarm({ label: 'older' }), 20);
    await repo.saveAlarm(other, alarm({ label: 'newer' }), 30);
    await sync(other, remote); await sync(db, remote);
    expect((await repo.listAlarms(db))[0]?.label).toBe('newer');
    await repo.deleteAlarm(db, 'a1', 40);
    await sync(db, remote); await sync(other, remote);
    expect(await repo.listAlarms(other)).toEqual([]);
    expect(await sync(db, remote)).toEqual({ pushed: 0, pulled: 0 });
  });
  it('keeps data and retries after a network failure', async () => {
    const { remote, rows } = server();
    await repo.saveAlarm(db, alarm(), 10);
    await expect(sync(db, { ...remote, push: async () => { throw new Error('offline'); } })).rejects.toThrow('offline');
    expect((await repo.listAlarms(db)).length).toBe(1);
    await sync(db, remote);
    expect(rows.size).toBe(3);
  });
  it('never uploads device-only preferences', async () => {
    const { remote, rows } = server();
    await repo.savePref(db, 'device.qr', 'secret', 1);
    await repo.savePref(db, 'theme', 'dark', 1);
    await sync(db, remote);
    expect([...rows.keys()]).toEqual(['user_preferences/theme' satisfies `${Table}/${string}`]);
  });
});

describe('ring history', () => {
  const e = (type: RingEvent['type'], at: number, snoozes = 0): RingEvent => ({ id: `${type}${at}`, type, at, alarmId: 'a1', label: '', scheduledAt: 1000, rangAt: at, snoozes, snoozeMax: 2 });
  it('folds ring, snooze, ring, dismiss into one completed wake', () => {
    const w = [e('rang', 1001), e('snoozed', 1050, 1), e('rang', 1300, 1), e('dismissed', 1400, 1)].reduce((r, x) => applyEvent(r, x, 'math'), null as ReturnType<typeof applyEvent> | null);
    expect(w).toMatchObject({ outcome: 'completed', snoozes: 1, rangAt: 1001, dismissedAt: 1400 });
    expect(applyEvent(w, e('missed', 1500), 'math').outcome).toBe('completed');
  });
  it('iOS occurrences we never heard about are marked unmeasured', () => {
    const now = new Date(2026, 11, 25, 12);
    const a = alarm({ days: [0, 1, 2, 3, 4, 5, 6], updatedAt: new Date(2026, 11, 22, 12).getTime() });
    const got = unconfirmed([a], id => id === wake(new Date(2026, 11, 24, 7)).id, now, 1);
    expect(got.map(w => new Date(w.scheduledAt).getDate())).toEqual([25, 24, 23]);
    expect(got.every(w => w.rangAt === null)).toBe(true);
  });
});
