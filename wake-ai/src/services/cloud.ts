import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { TABLES, type Row } from '../data/db';
import { openDb } from '../data/open';
import { sync, type Remote } from '../data/sync';
import { cloudConfigured, SUPABASE_ANON_KEY, SUPABASE_URL } from './config';
import { eraseDevice, getState, reload } from './store';

// SecureStore values are limited to about 2 KB, and a session is larger, so it is split.
const CHUNK = 1800;
const secure = {
  async getItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`));
    if (!n) return null;
    const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
    return parts.some(p => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(`${key}.n`, String(n));
  },
  async removeItem(key: string) {
    const n = Number(await SecureStore.getItemAsync(`${key}.n`));
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
    await SecureStore.deleteItemAsync(`${key}.n`);
  },
};

let client: SupabaseClient | null = null;
const supabase = () => (client ??= createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: secure, storageKey: 'wake.session', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } }));

export interface Session { userId: string; email: string }
let session: Session | null = null;
const listeners = new Set<() => void>();
const setSession = (s: Session | null) => { session = s; listeners.forEach(l => l()); };
export const getSession = () => session;
export const useSession = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getSession, getSession);

export async function startCloud() {
  if (!cloudConfigured) return;
  const { data } = await supabase().auth.getSession();
  if (data.session) { setSession({ userId: data.session.user.id, email: data.session.user.email ?? '' }); await syncNow().catch(() => {}); }
}

export async function signIn(email: string, password: string, create: boolean): Promise<'ok' | 'confirm'> {
  const { data, error } = create ? await supabase().auth.signUp({ email, password }) : await supabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
  if (!data.session || !data.user) return 'confirm';
  const db = await openDb();
  const [previous] = await db.all<{ id: string }>('SELECT id FROM users');
  // A different account starts from scratch: nothing on this phone has been uploaded to it yet.
  if (previous && previous.id !== data.user.id) {
    await db.run('DELETE FROM sync_state');
    for (const t of Object.keys(TABLES)) await db.run(`UPDATE ${t} SET dirty = 1`);
  }
  await db.run('DELETE FROM users');
  await db.run('INSERT INTO users VALUES (?, ?, ?)', [data.user.id, data.user.email ?? null, Date.now()]);
  setSession({ userId: data.user.id, email: data.user.email ?? '' });
  await syncNow();
  return 'ok';
}
export async function signOut() { await supabase().auth.signOut({ scope: 'local' }); setSession(null); }

const remote = (userId: string): Remote => ({
  async push(table, rows) {
    const { error } = await supabase().from(table).upsert(rows.map(r => ({ ...r, user_id: userId })), { onConflict: 'user_id,id' });
    if (error) throw error;
  },
  async pull(table, cursor, limit) {
    let q = supabase().from(table).select('*').order('synced_at').limit(limit);
    if (cursor) q = q.gt('synced_at', cursor);
    const { data, error } = await q;
    if (error) throw error;
    return data as (Row & { synced_at: string })[];
  },
});

let running: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  const s = session;
  if (!s) return Promise.resolve();
  return (running ??= (async () => {
    const { pulled } = await sync(await openDb(), remote(s.userId));
    if (pulled) await reload();
  })().finally(() => { running = null; }));
}

export async function callAi<T>(body: Record<string, unknown>): Promise<T> {
  if (!session || !getState().prefs.cloudAi) throw new Error('cloud AI is off');
  const { data, error } = await supabase().functions.invoke('ai', { body });
  if (error) throw error;
  return data as T;
}
export async function deleteAccount() {
  const { error } = await supabase().functions.invoke('delete-account', { body: { confirm: true } });
  if (error) throw error;
  await supabase().auth.signOut({ scope: 'local' }).catch(() => {});
  setSession(null);
  await eraseDevice();
}
