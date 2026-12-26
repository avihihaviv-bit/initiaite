import type { Motion } from './motion';

const G = 9.81;
export function watchMotion(cb: (m: Motion) => void): () => void {
  const on = (e: DeviceMotionEvent) => { const a = e.accelerationIncludingGravity; if (a && a.x !== null) cb({ x: a.x / G, y: (a.y ?? 0) / G, z: (a.z ?? 0) / G }); };
  window.addEventListener('devicemotion', on);
  return () => window.removeEventListener('devicemotion', on);
}
/** Safari on iPhone asks, and only from a tap. */
export const askMotion = async () => { await (window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> } | undefined)?.requestPermission?.().catch(() => ''); };
