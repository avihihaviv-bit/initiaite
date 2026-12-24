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

function knock(gain: number, freq = 180) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const t = c.currentTime;
  const len = Math.floor(c.sampleRate * 0.06);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq * 6; f.Q.value = 1.2;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
  tone(freq, 0.08, 'sine', gain * 0.5);
}

export type SoundKind = 'move' | 'capture' | 'check' | 'illegal' | 'success' | 'error' | 'end';

const HAPTIC: Partial<Record<SoundKind, number | number[]>> = { capture: 25, check: [20, 40, 20], illegal: 60, error: [40, 60, 40], success: 15, end: [30, 50, 30, 50, 60] };
/** Short vibration on phones that support it (Android Chrome; iOS Safari ignores it). Off with haptics=false in settings. */
export function haptic(kind: SoundKind) {
  try { if (localStorage.getItem('cm-haptics') === '0') return; const p = HAPTIC[kind]; if (p && typeof navigator.vibrate === 'function') navigator.vibrate(p); } catch { /* ignore */ }
}

export function playSound(kind: SoundKind) {
  haptic(kind);
  switch (kind) {
    case 'move': knock(0.35, 170); break;
    case 'capture': knock(0.55, 130); tone(90, 0.12, 'triangle', 0.15, 0.02); break;
    case 'check': knock(0.4, 170); tone(880, 0.12, 'sine', 0.08, 0.04); break;
    case 'illegal': tone(160, 0.14, 'square', 0.04); break;
    case 'success': tone(660, 0.12, 'sine', 0.1); tone(990, 0.18, 'sine', 0.1, 0.1); break;
    case 'error': tone(300, 0.16, 'triangle', 0.1); tone(200, 0.2, 'triangle', 0.1, 0.12); break;
    case 'end': tone(523, 0.18, 'sine', 0.1); tone(659, 0.18, 'sine', 0.1, 0.15); tone(784, 0.3, 'sine', 0.1, 0.3); break;
  }
}

/** Unlock audio on a user gesture. */
export function unlockAudio() { ac(); }
