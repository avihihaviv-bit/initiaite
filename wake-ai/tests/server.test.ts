import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { TABLES } from '../src/data/db';
import { handleAi, type Deps } from '../supabase/functions/_shared/ai';

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
let pg: PGlite;
const as = async (user: string, sql: string, p: unknown[] = []) => pg.transaction(async tx => {
  await tx.query(`select set_config('test.uid', $1, true)`, [user]);
  await tx.exec('set local role authenticated');
  return tx.query<Record<string, unknown>>(sql, p);
});
beforeAll(async () => {
  pg = new PGlite();
  // The parts of a Supabase project the migration relies on.
  await pg.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema public, auth to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated;`);
  for (const f of ['20261225000000_init.sql', '20261226000000_options.sql']) await pg.exec(readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8'));
  await pg.query('insert into auth.users values ($1), ($2)', [A, B]);
}, 60_000);

const upsert = `insert into alarms (user_id, id, label, updated_at) values ($1, 'x', $2, $3) on conflict (user_id, id) do update set label = excluded.label, updated_at = excluded.updated_at`;
describe('database', () => {
  it('has every column the app syncs', async () => {
    for (const [t, cols] of Object.entries(TABLES)) {
      const { rows } = await pg.query<{ column_name: string }>('select column_name from information_schema.columns where table_name = $1', [t]);
      expect(rows.map(r => r.column_name), t).toEqual(expect.arrayContaining(['id', ...cols, 'updated_at', 'deleted_at', 'synced_at']));
    }
  });
  it('isolates users from each other', async () => {
    await as(A, upsert, [A, 'mine', 10]);
    expect((await as(B, 'select * from alarms')).rows).toEqual([]);
    await expect(as(B, upsert, [A, 'stolen', 99])).rejects.toThrow(/row-level security/);
    expect((await as(B, `update alarms set label = 'x' returning id`)).rows).toEqual([]);
    await expect(as(A, 'select * from ai_usage')).rejects.toThrow(/permission denied/);
    await expect(as(A, `select take_ai_call('${B}', 5)`)).rejects.toThrow(/permission denied/);
  });
  it('keeps the newest edit', async () => {
    await as(A, upsert, [A, 'new', 30]); await as(A, upsert, [A, 'stale', 20]);
    expect((await as(A, 'select label from alarms')).rows).toEqual([{ label: 'new' }]);
  });
  it('limits AI calls and refuses device-only preferences', async () => {
    const take = async () => (await pg.query<{ ok: boolean | null }>('select take_ai_call($1, 2) ok', [A])).rows[0]?.ok;
    expect([await take(), await take(), await take()]).toEqual([true, true, null]);
    await expect(as(A, `insert into user_preferences (user_id, id, updated_at) values ('${A}', 'device.qr', 1)`)).rejects.toThrow();
  });
  it('deleting the account removes everything', async () => {
    await pg.query('delete from auth.users where id = $1', [A]);
    for (const t of [...Object.keys(TABLES), 'ai_usage']) expect((await pg.query(`select 1 from ${t} where user_id = $1`, [A])).rows).toEqual([]);
  });
});

describe('AI proxy', () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const deps = (over: Partial<Deps> = {}): Deps => ({ authenticate: async h => (h === 'Bearer ok' ? A : null), takeCall: async () => true, apiKey: 'SECRET', model: 'm',
    fetch: (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ thought: true, text: 'hmm' }, { text: '{"reply":"hi"}' }] } }] })); }) as unknown as typeof fetch, ...over });
  const post = (body: unknown, auth = 'Bearer ok') => new Request('http://x', { method: 'POST', headers: { Authorization: auth }, body: JSON.stringify(body) });
  const chat = { task: 'chat', message: 'hello', history: [{ role: 'assistant', text: 'a' }, { role: 'user', text: 'b' }] };
  it('answers, keeps the key out of URL and response', async () => {
    const r = await handleAi(post(chat), deps()), body = await r.text();
    expect([r.status, body]).toEqual([200, '{"reply":"hi"}']);
    expect(calls[0]?.url).not.toContain('SECRET');
    expect(JSON.parse(calls[0]?.init.body as string).contents[0].role).toBe('user');
  });
  it('rejects strangers, junk and overuse before calling Gemini', async () => {
    const n = calls.length;
    const status = async (r: Request, d = deps()) => (await handleAi(r, d)).status;
    expect(await status(post(chat, 'Bearer no'))).toBe(401);
    expect(await status(post({ task: 'nope' }))).toBe(400);
    expect(await status(post({ task: 'chat', message: 'x'.repeat(1001) }))).toBe(400);
    expect(await status(post({ ...chat, pad: 'x'.repeat(50_000) }))).toBe(413);
    expect(await status(post(chat), deps({ takeCall: async () => false }))).toBe(429);
    expect(calls.length).toBe(n);
  });
  it('hides upstream failures', async () => {
    const r = await handleAi(post(chat), deps({ fetch: (async () => new Response('SECRET detail', { status: 500 })) as unknown as typeof fetch }));
    expect([r.status, await r.text()]).toEqual([502, '{"error":"upstream"}']);
  });
});
