// Client for the ChessMind backend. API keys live only on the server.
import { useEffect, useState } from 'react';

// Same-origin backend. On static hosting without the server these calls fail and AI features report "offline".
const API = '';

export interface Health { ok: boolean; ai: boolean; model: string | null }
let healthPromise: Promise<Health> | null = null;

export function fetchHealth(force = false): Promise<Health> {
  if (!healthPromise || force) {
    healthPromise = fetch(API + '/api/health')
      .then((r) => (r.ok ? r.json() : { ok: false, ai: false, model: null }))
      .catch(() => ({ ok: false, ai: false, model: null }));
  }
  return healthPromise;
}

/** status: 'loading' | 'ready' (AI configured) | 'unconfigured' (server up, no key) | 'offline' (no backend) */
export function useAiStatus() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => { fetchHealth().then(setH); }, []);
  const status = !h ? 'loading' : !h.ok ? 'offline' : h.ai ? 'ready' : 'unconfigured';
  return { status, model: h?.model ?? null, refresh: () => fetchHealth(true).then(setH) } as const;
}

export class ApiError extends Error { constructor(msg: string, public code?: string, public status?: number) { super(msg); } }

async function asError(r: Response) {
  try { const j = await r.json(); return new ApiError(j.error ?? `Request failed (${r.status})`, j.code, r.status); }
  catch { return new ApiError(r.status === 404 || r.status === 502 || r.status === 504 ? 'The ChessMind server is not running. Start it with "npm run dev".' : `Request failed (${r.status})`, undefined, r.status); }
}

export interface VisionResult { placement: string; orientation: 'white_bottom' | 'black_bottom' | 'unknown'; sideToMove: 'w' | 'b' | 'unknown'; uncertainSquares: string[]; confidence: number; notes: string; model: string }

export async function recognizeBoard(file: File): Promise<VisionResult> {
  const data = await downscale(file);
  const r = await fetch(API + '/api/vision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  if (!r.ok) throw await asError(r);
  return r.json();
}

/** Resize large photos before upload (max 1568px on the long side) and re-encode as JPEG. */
async function downscale(file: File): Promise<{ image: string; mediaType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1568 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const url = canvas.toDataURL('image/jpeg', 0.9);
  return { image: url.split(',')[1], mediaType: 'image/jpeg' };
}

export interface CoachMessage { role: 'user' | 'assistant'; content: string }
export interface CoachContext { elo?: number; level?: string; mode: 'teach' | 'explain'; weaknesses?: string[]; fen?: string; engine?: string; progress?: string; lang?: 'he' | 'en' }

export async function streamCoach(messages: CoachMessage[], context: CoachContext, onText: (t: string) => void, signal?: AbortSignal) {
  const r = await fetch(API + '/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, context }), signal });
  if (!r.ok || !r.body) throw await asError(r);
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onText(dec.decode(value, { stream: true }));
  }
}

export async function checkVideos(ids: string[]): Promise<Record<string, { ok: boolean | null; title?: string; author?: string }>> {
  try {
    const r = await fetch(API + '/api/videos/check?ids=' + ids.join(','));
    if (!r.ok) return {};
    return r.json();
  } catch { return {}; }
}
