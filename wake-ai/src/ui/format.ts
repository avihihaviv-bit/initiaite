import type { Strings } from '../i18n';
import { isoDate } from '../domain/schedule';
import type { Alarm } from '../domain/types';

export function clock(hour: number, minute: number, h24: boolean): string {
  const m = String(minute).padStart(2, '0');
  return h24 ? `${String(hour).padStart(2, '0')}:${m}` : `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
}
export const clockAt = (t: number | Date, h24: boolean) => { const d = new Date(t); return clock(d.getHours(), d.getMinutes(), h24); };
export const dateText = (d: Date, t: Strings, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => d.toLocaleDateString(t.locale, opts);

export function countdown(ms: number, t: Strings) {
  const m = Math.max(1, Math.ceil(ms / 60_000));
  return t.inTime(Math.floor(m / 1440), Math.floor((m % 1440) / 60), m % 60);
}
export function repeatText(a: Pick<Alarm, 'days' | 'onceDate'>, t: Strings, now = new Date()): string {
  const d = [...a.days].sort();
  if (!d.length) {
    if (!a.onceDate) return t.once;
    if (a.onceDate === isoDate(now)) return `${t.once}, ${t.today}`;
    if (a.onceDate === isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1))) return `${t.once}, ${t.tomorrow}`;
    return `${t.once}, ${dateText(new Date(`${a.onceDate}T12:00:00`), t, { day: 'numeric', month: 'short' })}`;
  }
  if (d.length === 7) return t.everyDay;
  if (d.join() === '1,2,3,4,5') return t.weekdays;
  if (d.join() === '5,6') return t.weekend;
  return d.map(x => t.daysMid[x]).join(', ');
}
export const duration = (ms: number, t: Strings) => (ms < 90_000 ? t.seconds(Math.round(ms / 1000)) : t.minutes(Math.round(ms / 60_000)));
