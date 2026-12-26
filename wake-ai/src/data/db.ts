export type Value = string | number | null;
export type Row = Record<string, Value>;
/** The small slice of SQLite we use, so tests can run the same code on node:sqlite. */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: Value[]): Promise<void>;
  all<T = Row>(sql: string, params?: Value[]): Promise<T[]>;
  transaction(work: () => Promise<void>): Promise<void>;
}

/** Synced tables. Column lists are the contract with supabase/migrations. */
export const TABLES = {
  alarms: ['label', 'enabled', 'sound_id', 'gentle', 'vibrate', 'snooze_minutes', 'snooze_max', 'created_at', 'options'],
  alarm_schedules: ['hour', 'minute', 'days', 'once_date'],
  challenges: ['kind', 'difficulty', 'count', 'phrase', 'spec', 'ref'],
  wake_history: ['alarm_id', 'label', 'scheduled_at', 'rang_at', 'dismissed_at', 'snoozes', 'outcome', 'challenge_kind', 'challenge_ms'],
  challenge_attempts: ['wake_id', 'kind', 'started_at', 'finished_at', 'success', 'mistakes'],
  user_statistics: ['xp', 'level', 'streak', 'best_streak'],
  achievements: ['unlocked_at'],
  user_preferences: ['value'],
} as const;
export type Table = keyof typeof TABLES;

const TEXT = new Set(['label', 'sound_id', 'days', 'once_date', 'kind', 'difficulty', 'phrase', 'spec', 'alarm_id', 'outcome', 'challenge_kind', 'wake_id', 'value', 'options', 'ref']);
/** Columns that arrived after the first release, added by a later migration. */
const LATER = new Set(['options', 'ref']);

const MIGRATIONS = [
  [
    ...(Object.entries(TABLES) as [Table, readonly string[]][]).map(([name, cols]) =>
      `CREATE TABLE ${name} (id TEXT PRIMARY KEY NOT NULL, ${cols.filter(c => !LATER.has(c)).map(c => `${c} ${TEXT.has(c) ? 'TEXT' : 'INTEGER'}`).join(', ')}, updated_at INTEGER NOT NULL, deleted_at INTEGER, dirty INTEGER NOT NULL DEFAULT 1)`),
    'CREATE INDEX wake_by_time ON wake_history (scheduled_at)',
    // Device-only: files and account details never leave through sync.
    'CREATE TABLE alarm_sounds (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, uri TEXT NOT NULL, notification_name TEXT, created_at INTEGER NOT NULL)',
    'CREATE TABLE users (id TEXT PRIMARY KEY NOT NULL, email TEXT, signed_in_at INTEGER NOT NULL)',
    'CREATE TABLE sync_state (id TEXT PRIMARY KEY NOT NULL, cursor TEXT)',
  ].join(';'),
  'ALTER TABLE alarms ADD COLUMN options TEXT; ALTER TABLE challenges ADD COLUMN ref TEXT',
];

export async function migrate(db: Db) {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  for (let v = row?.user_version ?? 0; v < MIGRATIONS.length; v++) {
    await db.transaction(async () => {
      await db.exec(MIGRATIONS[v] as string);
      await db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

export async function put(db: Db, table: Table, id: string, values: Row, now: number, deleted = false, dirty = true) {
  const cols = TABLES[table];
  const all = ['id', ...cols, 'updated_at', 'deleted_at', 'dirty'];
  await db.run(
    `INSERT OR REPLACE INTO ${table} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})`,
    [id, ...cols.map(c => values[c] ?? null), now, deleted ? now : null, dirty ? 1 : 0],
  );
}
