import { TABLES, put, type Db, type Row, type Table } from './db';

export interface Remote {
  /** Upserts rows. The server keeps whichever version has the newer updated_at. */
  push(table: Table, rows: Row[]): Promise<void>;
  /** Rows changed after `cursor` (server time), oldest first. */
  pull(table: Table, cursor: string | null, limit: number): Promise<(Row & { synced_at: string })[]>;
}

const PAGE = 500;
/** Preferences that only make sense on this phone. */
export const isDevicePref = (key: string) => key.startsWith('device.');

/**
 * Local-first, last write wins per row. Alarms always ring from the local copy;
 * a failed or partial sync leaves rows marked dirty and is simply retried.
 */
export async function sync(db: Db, remote: Remote): Promise<{ pushed: number; pulled: number }> {
  let pushed = 0, pulled = 0;
  for (const table of Object.keys(TABLES) as Table[]) {
    const cols = ['id', ...TABLES[table], 'updated_at', 'deleted_at'];
    const dirty = (await db.all(`SELECT * FROM ${table} WHERE dirty = 1`)).filter(r => table !== 'user_preferences' || !isDevicePref(r.id as string));
    for (let i = 0; i < dirty.length; i += PAGE) {
      const page = dirty.slice(i, i + PAGE);
      await remote.push(table, page.map(r => Object.fromEntries(cols.map(c => [c, r[c] ?? null]))));
      // Only clear rows that were not edited again while the request was in flight.
      for (const r of page) await db.run(`UPDATE ${table} SET dirty = 0 WHERE id = ? AND updated_at = ?`, [r.id as string, r.updated_at as number]);
      pushed += page.length;
    }
    let cursor = (await db.all<{ cursor: string }>('SELECT cursor FROM sync_state WHERE id = ?', [table]))[0]?.cursor ?? null;
    for (;;) {
      const rows = await remote.pull(table, cursor, PAGE);
      await db.transaction(async () => {
        for (const r of rows) {
          const [mine] = await db.all<{ updated_at: number }>(`SELECT updated_at FROM ${table} WHERE id = ?`, [r.id as string]);
          if (mine && mine.updated_at >= (r.updated_at as number)) continue;
          await put(db, table, r.id as string, r, r.updated_at as number, false, false);
          if (r.deleted_at) await db.run(`UPDATE ${table} SET deleted_at = ? WHERE id = ?`, [r.deleted_at, r.id as string]);
          pulled++;
        }
        const last = rows[rows.length - 1];
        if (last) await db.run('INSERT OR REPLACE INTO sync_state VALUES (?, ?)', [table, (cursor = last.synced_at)]);
      });
      if (rows.length < PAGE) break;
    }
  }
  return { pushed, pulled };
}
