import { randomUUID } from 'expo-crypto';
import { putBlob, removeBlob } from './blobs';

/** In the browser: sounds in IndexedDB, pictures as image data in the preferences. */
export async function importSound(uri: string): Promise<{ id: string; uri: string; notificationName: string | null }> {
  const id = randomUUID();
  await putBlob(id, await (await fetch(uri)).blob());
  return { id, uri: `idb:${id}`, notificationName: null };
}
export async function importPicture(uri: string): Promise<{ id: string; uri: string }> {
  const blob = await (await fetch(uri)).blob();
  const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  return { id: randomUUID(), uri: data };
}
export function discard(uri: string) { if (uri.startsWith('idb:')) void removeBlob(uri.slice(4)); else if (uri.startsWith('blob:')) URL.revokeObjectURL(uri); }
