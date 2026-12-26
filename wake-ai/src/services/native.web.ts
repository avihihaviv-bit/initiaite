import { preVolume } from '../domain/schedule';
import { getBlob } from './blobs';
import type { AlarmNative, FocusNative, SpeechNative } from './native';

/** The browser: it can ring only while the page is open, so everything here is plain Web Audio. */
const TRY_FOR = 20_000;
let ctx: AudioContext | null = null;
const audio = () => (ctx ??= new AudioContext());
const wake = async () => {
  const a = audio();
  // resume() never settles while the browser waits for a tap, so do not wait for it for ever.
  if (a.state !== 'running') await Promise.race([a.resume(), new Promise(r => setTimeout(r, 400))]);
  return a.state === 'running';
};
if (typeof document !== 'undefined') for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, () => { if (audio().state !== 'running') void audio().resume(); }, { capture: true, passive: true });

const cache = new Map<string, Promise<AudioBuffer>>();
async function read(sound: string): Promise<ArrayBuffer> {
  if (sound.startsWith('idb:')) { const b = await getBlob(sound.slice(4)); if (!b) throw new Error('missing file'); return b.arrayBuffer(); }
  const r = await fetch(/^(blob|data|https?):/.test(sound) ? sound : `/sounds/wake_${sound}.wav`);
  if (!r.ok) throw new Error(`sound ${r.status}`);
  return r.arrayBuffer();
}
function load(sound: string) {
  let b = cache.get(sound);
  if (!b) { b = read(sound).then(x => audio().decodeAudioData(x)); cache.set(sound, b); b.catch(() => cache.delete(sound)); }
  return b;
}
/** Two tones made on the spot: the last resort when no sound file can be read. */
function emergency(): AudioBuffer {
  const a = audio(), rate = a.sampleRate, b = a.createBuffer(1, rate, rate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) { const s = i / rate; d[i] = s % 0.5 < 0.35 ? Math.sin(2 * Math.PI * (s < 0.5 ? 740 : 988) * s) * 0.6 : 0; }
  return b;
}
class Player {
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  async play(buffer: AudioBuffer, level: number) {
    this.stop();
    const a = audio(), gain = a.createGain(), source = a.createBufferSource();
    gain.gain.value = level; source.buffer = buffer; source.loop = true;
    source.connect(gain).connect(a.destination); source.start();
    this.source = source; this.gain = gain;
  }
  get playing() { return !!this.source; }
  level(v: number, seconds = 0.2) { const g = this.gain?.gain, now = audio().currentTime; if (g) { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(v, now + seconds); } }
  stop() { try { this.source?.stop(); } catch { /* not started */ } this.source?.disconnect(); this.gain?.disconnect(); this.source = this.gain = null; }
}
const ring = new Player(), pre = new Player(), trial = new Player();
let buzzing: ReturnType<typeof setInterval> | undefined, rising: ReturnType<typeof setInterval> | undefined, scheduled = 0, notice: Notification | null = null;

let lock: WakeLockSentinel | null = null, awake = false, hum: OscillatorNode | null = null;
const holdScreen = async () => { try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch { lock = null; } return !!lock; };
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (awake && document.visibilityState === 'visible' && !lock) void holdScreen(); });
/** Screen on, plus an inaudible tone: a page that plays sound is not slowed down by the browser. */
export async function keepAwake(on: boolean): Promise<boolean> {
  awake = on;
  if (!on) { hum?.stop(); hum = null; await lock?.release().catch(() => {}); return false; }
  if (await wake() && !hum) { const a = audio(), g = a.createGain(); hum = a.createOscillator(); hum.frequency.value = 30; g.gain.value = 0.0005; hum.connect(g).connect(a.destination); hum.start(); }
  return holdScreen();
}

const nothing = async () => {};
export const Native: AlarmNative | null = {
  addListener: () => ({ remove() {} }),
  async requestPermission() { await wake(); if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission(); },
  openSettings: async () => { await wake(); },
  getReliability: async () => ({ engine: 'web', sound: ctx?.state === 'running', awake: awake && !!lock, scheduled }),
  async preview(sound) { const b = await load(sound); await wake(); await trial.play(b, 0.7); },
  stopPreview: async () => trial.stop(),
  previewLevel: async v => trial.level(v),
  setLevel: async v => ring.level(v),
  async schedule(json) { scheduled = (JSON.parse(json) as { alarms: { nextAt: number | null }[] }).alarms.filter(a => a.nextAt).length; return 'notifications'; },
  async startRinging(sound, gentle) {
    trial.stop(); clearInterval(rising); pre.stop();
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') { try { notice ??= new Notification('WAKE AI', { requireInteraction: true, tag: 'wake' }); notice.onclick = () => window.focus(); } catch { /* phones allow this only from a service worker */ } }
    const buffer = await load(sound).catch(() => load('aurora')).catch(emergency);
    if (!(await wake())) throw new Error('waiting for a tap'); // the caller tries again, and any tap unlocks it
    await ring.play(buffer, gentle ? 0.12 : 1);
    if (gentle) ring.level(1, 30);
    clearInterval(buzzing); const vibrate = () => { navigator.vibrate?.([600, 400, 600]); }; vibrate(); buzzing = setInterval(vibrate, 2500);
  },
  async stopRinging() { ring.stop(); clearInterval(buzzing); navigator.vibrate?.(0); notice?.close(); notice = null; },
  async startPre(sound, from, start, main, every) {
    const buffer = await load(sound).catch(() => load('dawn'));
    if (!(await wake())) throw new Error('waiting for a tap');
    clearInterval(rising);
    const step = () => {
      const now = Date.now();
      if (now >= main) { clearInterval(rising); return pre.stop(); }
      if (every > 0 && (now - start) % (every * 60_000) > TRY_FOR) return pre.stop();
      const v = preVolume(from, start, main, now);
      if (pre.playing) pre.level(v, 1); else void pre.play(buffer, v);
    };
    step(); rising = setInterval(step, 1000);
  },
  async stopPre() { clearInterval(rising); pre.stop(); },
  installSound: async () => false,
  // Android only
  getPre: () => null, setBedtime: nothing, setAlarms: async () => '', getRinging: () => null, getSnoozed: () => null, finishRinging: async () => true, snooze: async () => true, cancelSnooze: nothing, getEvents: async () => '[]', acknowledgeEvents: nothing,
};

// ---- speech ----
interface Recognition { lang: string; interimResults: boolean; processLocally?: boolean; onresult: (e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void; onerror: (e: { error: string }) => void; onend: () => void; start(): void; stop(): void; abort(): void }
type RecognitionClass = { new (): Recognition; available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string> };
const Recognizer = typeof window === 'undefined' ? undefined : ((window as unknown as Record<string, RecognitionClass | undefined>).SpeechRecognition ?? (window as unknown as Record<string, RecognitionClass | undefined>).webkitSpeechRecognition);
type EndError = 'no_match' | 'permission' | 'language' | 'failed' | null;
const onResult = new Set<(e: { text: string; final: boolean }) => void>(), onEnd = new Set<(e: { error: EndError }) => void>();
let current: Recognition | null = null;
export const Speech: SpeechNative | null = Recognizer ? {
  addListener(event: 'onResult' | 'onEnd', cb: never) { const set = (event === 'onResult' ? onResult : onEnd) as Set<unknown>; set.add(cb); return { remove: () => set.delete(cb) }; },
  isAvailable: () => true,
  requestPermission: async () => ({ granted: true }), // the browser asks by itself when listening starts
  async start(locale, allowNetwork) {
    current?.abort();
    // Most browsers send speech to their maker's servers. That needs the user's consent first.
    const local = (await Recognizer.available?.({ langs: [locale], processLocally: true }).catch(() => '')) === 'available';
    if (!local && !allowNetwork) { onEnd.forEach(f => f({ error: 'language' })); return false; }
    const r = new Recognizer(); let error: EndError = null;
    r.lang = locale; r.interimResults = true; if (local) r.processLocally = true;
    r.onresult = e => { const all = Array.from(e.results); onResult.forEach(f => f({ text: all.map(x => x[0].transcript).join(' '), final: !!all[all.length - 1]?.isFinal })); };
    r.onerror = e => { error = e.error === 'not-allowed' ? 'permission' : e.error === 'language-not-supported' ? 'language' : e.error === 'no-speech' ? 'no_match' : 'failed'; };
    r.onend = () => { if (current !== r) return; current = null; onEnd.forEach(f => f({ error })); };
    current = r; r.start(); return true;
  },
  stop: async () => { current?.stop(); },
} : null;
export const speechOverNetwork = { allowed: false };
export const Blocker: FocusNative | null = null;
export const isAndroid = false, isIos = false, isWeb = true;
