// Backup/restore of the local progress (zustand persist record). Validated before it replaces anything.
const KEY = 'chessmind-progress-v1';
const EXTRA = ['cm-guard', 'cm-danger', 'cm-nick', 'cm-haptics', 'cm-link-games'];

export function exportBackup() {
  const data = { app: 'chessmind', v: 1, exportedAt: new Date().toISOString(), progress: localStorage.getItem(KEY), extra: Object.fromEntries(EXTRA.map((k) => [k, localStorage.getItem(k)])) };
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `chessmind-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Returns a user-facing message. On success the page reloads so the store rehydrates from the restored data. */
export function validateBackup(text: string): { ok: true; progress: string; extra: Record<string, string | null> } | { ok: false; text: string } {
  let d: { app?: string; progress?: unknown; extra?: unknown };
  try { d = JSON.parse(text); } catch { return { ok: false, text: 'הקובץ אינו JSON תקין.' }; }
  if (d?.app !== 'chessmind' || typeof d.progress !== 'string') return { ok: false, text: 'זה לא קובץ גיבוי של ChessMind.' };
  try {
    const p = JSON.parse(d.progress);
    if (!p || typeof p !== 'object' || !p.state || !Array.isArray(p.state.attempts) || typeof p.state.profile !== 'object') return { ok: false, text: 'קובץ הגיבוי פגום (חסרים נתוני התקדמות).' };
  } catch { return { ok: false, text: 'קובץ הגיבוי פגום.' }; }
  const extra: Record<string, string | null> = {};
  if (d.extra && typeof d.extra === 'object') for (const k of EXTRA) { const v = (d.extra as Record<string, unknown>)[k]; extra[k] = typeof v === 'string' ? v : null; }
  return { ok: true, progress: d.progress, extra };
}

export async function importBackup(file: File): Promise<{ ok: boolean; text: string }> {
  if (file.size > 20_000_000) return { ok: false, text: 'הקובץ גדול מדי.' };
  const v = validateBackup(await file.text());
  if (!v.ok) return v;
  localStorage.setItem(KEY, v.progress);
  for (const [k, val] of Object.entries(v.extra)) { if (val === null) localStorage.removeItem(k); else localStorage.setItem(k, val); }
  setTimeout(() => window.location.reload(), 600);
  return { ok: true, text: 'ההתקדמות שוחזרה. הדף נטען מחדש…' };
}
