import { CHALLENGE_KINDS, type Alarm, type ChallengeKind } from './types';

/** What the assistant may propose. Nothing here is applied until the user confirms it. */
export type Proposal =
  | { type: 'create_alarm'; hour: number; minute: number; days: number[]; date: string | null; label: string; challenge: ChallengeKind | null }
  | { type: 'update_alarm'; alarmId: string; hour?: number; minute?: number; days?: number[]; enabled?: boolean; challenge?: ChallengeKind }
  | { type: 'delete_alarm'; alarmId: string }
  | { type: 'custom_challenge'; request: string };
export type LocalIntent = Proposal | { type: 'habits' } | { type: 'routine' } | { type: 'suggest_challenge' } | { type: 'unknown' };

const isInt = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const isDays = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 7 && v.every(d => isInt(d, 0, 6)) && new Set(v).size === v.length;
const isKind = (v: unknown): v is ChallengeKind => CHALLENGE_KINDS.includes(v as ChallengeKind) && v !== 'custom';

/** Rejects anything malformed or pointing at an alarm that does not exist. */
export function parseProposal(v: unknown, alarms: Pick<Alarm, 'id'>[]): Proposal | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  const known = typeof p.alarmId === 'string' && alarms.some(a => a.id === p.alarmId);
  switch (p.type) {
    case 'create_alarm': {
      if (!isInt(p.hour, 0, 23) || !isInt(p.minute, 0, 59)) return null;
      const days = p.days ?? [];
      if (!isDays(days)) return null;
      const date = typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && !days.length ? p.date : null;
      return { type: 'create_alarm', hour: p.hour, minute: p.minute, days, date, label: typeof p.label === 'string' ? p.label.slice(0, 60) : '', challenge: isKind(p.challenge) ? p.challenge : null };
    }
    case 'update_alarm': {
      if (!known) return null;
      const out: Proposal = { type: 'update_alarm', alarmId: p.alarmId as string };
      if (isInt(p.hour, 0, 23) && isInt(p.minute, 0, 59)) { out.hour = p.hour; out.minute = p.minute; }
      if (isDays(p.days)) out.days = p.days;
      if (typeof p.enabled === 'boolean') out.enabled = p.enabled;
      if (isKind(p.challenge)) out.challenge = p.challenge;
      return Object.keys(out).length > 2 ? out : null;
    }
    case 'delete_alarm': return known ? { type: 'delete_alarm', alarmId: p.alarmId as string } : null;
    case 'custom_challenge': return typeof p.request === 'string' && p.request.trim() ? { type: 'custom_challenge', request: p.request.slice(0, 300) } : null;
    default: return null;
  }
}

const DAY_WORDS: [RegExp, number[]][] = [
  [/every ?day|daily|כל יום|יומי/i, [0, 1, 2, 3, 4, 5, 6]],
  [/ראשון עד חמישי|א.?[-–]ה/i, [0, 1, 2, 3, 4]],
  [/weekdays?|ימי חול/i, [1, 2, 3, 4, 5]],
  [/weekends?|סופ(?:י|"|״)? ?ש/i, [5, 6]],
  [/sundays?|יום ראשון|בראשון/i, [0]], [/mondays?|יום שני|בשני/i, [1]], [/tuesdays?|יום שלישי|בשלישי/i, [2]],
  [/wednesdays?|יום רביעי|ברביעי/i, [3]], [/thursdays?|יום חמישי|בחמישי/i, [4]], [/fridays?|יום שי?שי|בשי?שי/i, [5]], [/saturdays?|שבת/i, [6]],
];
const KIND_WORDS: [RegExp, ChallengeKind][] = [
  [/push[- ]?ups?|שכיב/i, 'pushups'], [/squats?|סקוואט|כפיפות ברכי/i, 'squats'], [/math|חשבון|מתמטי/i, 'math'], [/memor|זי?כרון/i, 'memory'],
  [/shak|ניעור|לנער/i, 'shake'], [/\bqr\b|ברקוד/i, 'qr'], [/voice|phrase|קולי|משפט/i, 'voice'],
];

export function parseTime(s: string): { hour: number; minute: number } | null {
  const m = /(?:^|[^\d])(\d{1,2})[:.](\d{2})\s*(am|pm)?/i.exec(s) ?? /(?:\bat\s+|\bfor\s+|\bto\s+|בשעה\s+|ב[-־ ]?|ל[-־ ]?)(\d{1,2})()\s*(am|pm)?(?!\d)/i.exec(s) ?? /(?:^|[^\d])(\d{1,2})()\s*(am|pm)/i.exec(s);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : /half|וחצי/i.test(s) ? 30 : /ורבע/.test(s) ? 15 : 0;
  const pm = m[3]?.toLowerCase() === 'pm' || (!m[3] && /בערב|אחרי הצהריים|evening|afternoon/i.test(s));
  if (pm && hour < 12) hour += 12;
  if (m[3]?.toLowerCase() === 'am' && hour === 12) hour = 0;
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** On-device understanding for when no AI server is configured or reachable. Deliberately narrow. */
export function understand(message: string, alarms: Alarm[], now: Date): LocalIntent {
  const s = message.trim();
  const time = parseTime(s);
  const kind = KIND_WORDS.find(([re]) => re.test(s))?.[1] ?? null;
  const target = time ? alarms.find(a => a.hour === time.hour && a.minute === time.minute) : alarms.length === 1 ? alarms[0] : undefined;
  if (/delete|remove|מחק|הסר/i.test(s)) return target ? { type: 'delete_alarm', alarmId: target.id } : { type: 'unknown' };
  if (/turn off|disable|switch off|כבה|השבת/i.test(s)) return target ? { type: 'update_alarm', alarmId: target.id, enabled: false } : { type: 'unknown' };
  if (/turn on|enable|הפעל/i.test(s) && target) return { type: 'update_alarm', alarmId: target.id, enabled: true };
  if (/habit|analy|how (am|have) i|הרגלי|נתח|סטטיסטיק/i.test(s)) return { type: 'habits' };
  if (/routine|שגרת|שגרה/i.test(s)) return { type: 'routine' };
  if (time) {
    const days = [...new Set(DAY_WORDS.filter(([re]) => re.test(s)).flatMap(([, d]) => d))].sort();
    let date: string | null = null;
    if (!days.length && /tomorrow|מחר/i.test(s)) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }
    return { type: 'create_alarm', ...time, days, date, label: '', challenge: kind };
  }
  if (/suggest|recommend|המלץ|הצע/i.test(s)) return { type: 'suggest_challenge' };
  if (/challenge|riddle|quiz|אתגר|חידה/i.test(s) || kind === 'math' || kind === 'memory') return { type: 'custom_challenge', request: s.slice(0, 300) };
  return { type: 'unknown' };
}
