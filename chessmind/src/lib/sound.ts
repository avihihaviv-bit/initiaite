// Small synthesized board sounds (no audio files). Browsers only allow audio after a user gesture;
// the first click or drag on the board unlocks it.
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return ctx;
  } catch { return null; }
}

function tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.6), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export type SoundKind = 'move' | 'capture' | 'check' | 'illegal' | 'success' | 'error' | 'end';

const HAPTIC: Partial<Record<SoundKind, number | number[]>> = { capture: 25, check: [20, 40, 20], illegal: 60, error: [40, 60, 40], success: 15, end: [30, 50, 30, 50, 60] };
/** Short vibration on phones that support it (Android Chrome; iOS Safari ignores it). Off with haptics=false in settings. */
export function haptic(kind: SoundKind) {
  try { if (localStorage.getItem('cm-haptics') === '0') return; const p = HAPTIC[kind]; if (p && typeof navigator.vibrate === 'function') navigator.vibrate(p); } catch { /* ignore */ }
}

/** Soft wooden "tok": a short damped sine with a tiny click, no harsh noise. */
function wood(freq: number, gain: number, delay = 0) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(); const g = c.createGain(); const f = c.createBiquadFilter();
  o.type = 'triangle'; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + 0.07);
  f.type = 'lowpass'; f.frequency.value = 1800;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(f).connect(g).connect(c.destination); o.start(t); o.stop(t + 0.11);
}

/** Volume 0..1 (settings); 0.55 by default — quiet enough for long sessions. */
const volume = () => { const v = Number(localStorage.getItem('cm-volume') ?? 0.55); return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.55; };

export function playSound(kind: SoundKind) {
  haptic(kind);
  const v = volume();
  if (v <= 0) return;
  switch (kind) {
    case 'move': wood(420, 0.16 * v); break;
    case 'capture': wood(300, 0.2 * v); wood(220, 0.12 * v, 0.03); break;
    case 'check': wood(420, 0.16 * v); tone(740, 0.1, 'sine', 0.035 * v, 0.05); break;
    case 'illegal': tone(180, 0.1, 'sine', 0.05 * v); break;
    case 'success': tone(660, 0.1, 'sine', 0.06 * v); tone(880, 0.16, 'sine', 0.06 * v, 0.09); break;
    case 'error': tone(330, 0.14, 'sine', 0.06 * v); tone(247, 0.18, 'sine', 0.06 * v, 0.1); break;
    case 'end': tone(523, 0.16, 'sine', 0.06 * v); tone(659, 0.16, 'sine', 0.06 * v, 0.14); tone(784, 0.26, 'sine', 0.06 * v, 0.28); break;
  }
}

/** Unlock audio on a user gesture. */
export function unlockAudio() { ac(); }
