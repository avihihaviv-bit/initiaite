import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { isIos, Native } from './native';

/** Copies into the app's own folder: the picked original may be moved or belong to a cloud drive. */
async function keep(uri: string, folder: string, name: string): Promise<string> {
  const dir = new Directory(Paths.document, folder);
  if (!dir.exists) dir.create();
  const target = new File(dir, name);
  await new File(uri).copy(target);
  return target.uri;
}
export async function importSound(uri: string, fileName: string): Promise<{ id: string; uri: string; notificationName: string | null }> {
  const id = randomUUID(), name = id + (/\.[a-z0-9]+$/i.exec(fileName)?.[0] ?? ''), kept = await keep(uri, 'sounds', name);
  const installed = isIos ? await Native?.installSound(kept, name) : false;
  return { id, uri: kept, notificationName: installed ? name : null };
}
export async function importPicture(uri: string): Promise<{ id: string; uri: string }> { const id = randomUUID(); return { id, uri: await keep(uri, 'wallpapers', `${id}.jpg`) }; }
export function discard(uri: string) { try { const f = new File(uri); if (f.exists) f.delete(); } catch { /* already gone */ } }
