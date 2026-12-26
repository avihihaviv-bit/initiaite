import { parseChallenge } from './challenges';
import { SOUND_IDS } from './sounds';
import type { AlarmOptions, ClockFont, PreAlarm, Wallpaper } from './types';

export const NO_OPTIONS: AlarmOptions = { pre: null, follow: null, wallpaper: null, more: [], exactAt: null, skipUntil: null, temp: null };
export const DEFAULT_PRE: PreAlarm = { minutes: 10, soundId: 'dawn', from: 0.08, mode: 'ramp', every: 5 };
export const DEFAULT_WALLPAPER: Wallpaper = { image: 'nebula', dim: 0.15, blur: 0, x: 0.5, y: 0.5, zoom: 1, font: 'light', size: 'l', showChallenge: true };

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const whole = (v: unknown, lo: number, hi: number, d: number) => Math.round(num(v, lo, hi, d));
const text = (v: unknown, d: string) => (typeof v === 'string' && v && v.length < 600 ? v : d);

export function parsePre(v: unknown): PreAlarm | null {
  if (!isObj(v)) return null;
  return { minutes: whole(v.minutes, 1, 60, DEFAULT_PRE.minutes), soundId: text(v.soundId, DEFAULT_PRE.soundId), from: num(v.from, 0.02, 0.5, DEFAULT_PRE.from), mode: v.mode === 'chimes' ? 'chimes' : 'ramp', every: whole(v.every, 1, 30, DEFAULT_PRE.every) };
}
export function parseWallpaper(v: unknown): Wallpaper | null {
  if (!isObj(v)) return null;
  const d = DEFAULT_WALLPAPER;
  return {
    image: text(v.image, d.image), dim: num(v.dim, 0, 0.9, d.dim), blur: num(v.blur, 0, 1, d.blur), x: num(v.x, 0, 1, d.x), y: num(v.y, 0, 1, d.y), zoom: num(v.zoom, 1, 3, d.zoom),
    font: (['light', 'bold', 'serif', 'mono'] as ClockFont[]).find(f => f === v.font) ?? d.font, size: v.size === 'm' || v.size === 'xl' ? v.size : 'l', showChallenge: v.showChallenge !== false,
  };
}
export const parseFollow = (v: unknown) => (isObj(v) ? { every: whole(v.every, 1, 30, 5), times: whole(v.times, 1, 5, 1) } : null);

/** Tolerant: an alarm must load and ring even if its extras are damaged or come from a newer version. */
export function parseOptions(v: unknown): AlarmOptions {
  if (!isObj(v)) return NO_OPTIONS;
  const at = (x: unknown) => (typeof x === 'number' && x > 0 ? x : null);
  return {
    pre: parsePre(v.pre), follow: parseFollow(v.follow), wallpaper: parseWallpaper(v.wallpaper),
    more: Array.isArray(v.more) ? v.more.slice(0, 4).map(parseChallenge).filter(c => c.kind !== 'none') : [],
    exactAt: at(v.exactAt), skipUntil: at(v.skipUntil), temp: v.temp === 'timer' || v.temp === 'nap' || v.temp === 'follow' ? v.temp : null,
  };
}
export const isBundled = (id: string) => (SOUND_IDS as readonly string[]).includes(id);
