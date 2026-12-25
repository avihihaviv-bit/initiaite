import * as SQLite from 'expo-sqlite';
import { migrate, type Db, type Value } from './db';

let ready: Promise<Db> | null = null;
export function openDb(): Promise<Db> {
  return (ready ??= (async () => {
    const s = await SQLite.openDatabaseAsync('wake.db');
    await s.execAsync('PRAGMA journal_mode = WAL');
    // One queue for transactions: two overlapping BEGINs on one connection would fail.
    let tail: Promise<unknown> = Promise.resolve();
    const db: Db = {
      exec: sql => s.execAsync(sql),
      run: async (sql, p: Value[] = []) => { await s.runAsync(sql, p); },
      all: <T,>(sql: string, p: Value[] = []) => s.getAllAsync<T>(sql, p),
      transaction: work => {
        const next = tail.then(() => s.withTransactionAsync(work));
        tail = next.catch(() => {});
        return next;
      },
    };
    await migrate(db);
    return db;
  })());
}
