/** Small key-value store for files in the browser. */
const open = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('wake-files', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((ok, no) => { const r = work(db.transaction('files', mode).objectStore('files')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { db.close(); }
}
export const putBlob = (id: string, b: Blob) => run('readwrite', s => s.put(b, id));
export const getBlob = (id: string) => run<Blob | undefined>('readonly', s => s.get(id) as IDBRequest<Blob | undefined>);
export const removeBlob = (id: string) => run('readwrite', s => s.delete(id));
