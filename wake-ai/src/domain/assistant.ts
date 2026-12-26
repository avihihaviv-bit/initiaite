import { clampCount, DEFAULT_COUNT } from './challenges';
import { parseFollow, parsePre } from './options';
import { SOUND_IDS, type SoundId } from './sounds';
import { CHALLENGE_KINDS, type Alarm, type ChallengeConfig, type ChallengeKind } from './types';
import { parseChallenges, parseRequest, parseTime, type AlarmDraft } from './voice';

/** What the assistant may propose. Nothing here is applied until the user confirms it. */
export type Proposal =
  /** Goes through the same dialog as speech: what is missing is asked, then confirmed. */
  | { type: 'create_alarm'; draft: AlarmDraft }
  | { type: 'update_alarm'; alarmId: string; hour?: number; minute?: number; days?: number[]; enabled?: boolean; challenge?: ChallengeConfig }
  | { type: 'harder'; kind: ChallengeKind | null; difficulty: 'medium' | 'hard' }
  | { type: 'delete_alarm'; alarmId: string }
  | { type: 'custom_challenge'; request: string };
export type LocalIntent = Proposal | { type: 'habits' } | { type: 'snoozes' } | { type: 'latest_day' } | { type: 'morning' } | { type: 'different' } | { type: 'routine' } | { type: 'suggest_challenge' } | { type: 'unknown' };

const isInt = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const isDays = (v: unknown): v is number[] => Array.isArray(v) && v.length <= 7 && v.every(d => isInt(d, 0, 6)) && new Set(v).size === v.length;
const isKind = (v: unknown): v is ChallengeKind => CHALLENGE_KINDS.includes(v as ChallengeKind) && v !== 'custom';

const toChallenge = (v: unknown): ChallengeConfig | null => {
  const o = (v ?? {}) as Record<string, unknown>;
  if (!isKind(o.kind)) return null;
  return { kind: o.kind, difficulty: o.difficulty === 'medium' || o.difficulty === 'hard' ? o.difficulty : 'easy', count: typeof o.count === 'number' ? clampCount(o.kind, o.count) : DEFAULT_COUNT[o.kind] };
};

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
      const draft: AlarmDraft = { hour: p.hour, minute: p.minute, days, date: typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && !days.length ? p.date : null };
      if (typeof p.label === 'string' && p.label) draft.label = p.label.slice(0, 60);
      const list = Array.isArray(p.challenges) ? p.challenges.slice(0, 5).map(toChallenge).filter(c => c !== null) : [];
      if (list.length) draft.challenges = list.filter(c => c.kind !== 'none');
      if (SOUND_IDS.includes(p.sound as SoundId)) draft.soundId = p.sound as SoundId;
      if (p.preMinutes) draft.pre = parsePre({ minutes: p.preMinutes });
      if (p.followEvery) draft.follow = parseFollow({ every: p.followEvery, times: p.followTimes });
      return { type: 'create_alarm', draft };
    }
    case 'update_alarm': {
      if (!known) return null;
      const out: Proposal = { type: 'update_alarm', alarmId: p.alarmId as string };
      if (isInt(p.hour, 0, 23) && isInt(p.minute, 0, 59)) { out.hour = p.hour; out.minute = p.minute; }
      if (isDays(p.days)) out.days = p.days;
      if (typeof p.enabled === 'boolean') out.enabled = p.enabled;
      const c = toChallenge(Array.isArray(p.challenges) ? p.challenges[0] : p.challenge);
      if (c) out.challenge = c;
      return Object.keys(out).length > 2 ? out : null;
    }
    case 'delete_alarm': return known ? { type: 'delete_alarm', alarmId: p.alarmId as string } : null;
    case 'custom_challenge': return typeof p.request === 'string' && p.request.trim() ? { type: 'custom_challenge', request: p.request.slice(0, 300) } : null;
    default: return null;
  }
}

/** On-device understanding for when no AI server is configured or reachable. Deliberately narrow. */
export function understand(message: string, alarms: Alarm[], now: Date): LocalIntent {
  const s = message.trim();
  const time = parseTime(s), said = parseChallenges(s), first = said.found[0];
  const target = time ? alarms.find(a => a.hour === time.hour && a.minute === time.minute) : alarms.length === 1 ? alarms[0] : undefined;
  if (/delete|remove|מחק|הסר/i.test(s)) return target ? { type: 'delete_alarm', alarmId: target.id } : { type: 'unknown' };
  if (/turn off|disable|switch off|כבה|השבת/i.test(s)) return target ? { type: 'update_alarm', alarmId: target.id, enabled: false } : { type: 'unknown' };
  if (/turn on|enable|הפעל/i.test(s) && target) return { type: 'update_alarm', alarmId: target.id, enabled: true };
  if (/harder|more difficult|קשה יותר|יותר קש|תקשה/i.test(s)) return { type: 'harder', kind: first?.kind ?? null, difficulty: 'hard' };
  if (/(?:why|how (?:many|often)).*snooz|snooz.*(?:why|how)|(?:למה|כמה).*נודניק|נודניק.*(?:למה|כמה)/i.test(s)) return { type: 'snoozes' };
  if (/(?:which|what) days?.*(?:late|latest)|(?:באיזה|באילו|איזה) (?:יום|ימים).*(?:מאוחר|באיחור)/i.test(s)) return { type: 'latest_day' };
  if (/different challenge|another challenge|new challenge|אתגר (?:אחר|שונה|חדש)/i.test(s) && !time) return { type: 'different' };
  if (/morning summary|summary|how was (?:my|this) morning|סיכום|איך היה הבוקר/i.test(s)) return { type: 'morning' };
  if (/habit|analy|how (am|have) i|sleep routine|הרגלי|נתח|סטטיסטיק/i.test(s)) return { type: 'habits' };
  if (/routine|שגרת|שגרה/i.test(s)) return { type: 'routine' };
  const draft = parseRequest(s, now);
  if (draft.hour !== undefined || /\balarm\b|wake me|שעון|תעיר|להעיר/i.test(s)) return { type: 'create_alarm', draft };
  if (/suggest|recommend|המלץ|הצע/i.test(s)) return { type: 'suggest_challenge' };
  if (/challenge|riddle|quiz|אתגר|חידה/i.test(s) || first?.kind === 'math' || first?.kind === 'memory') return { type: 'custom_challenge', request: s.slice(0, 300) };
  return { type: 'unknown' };
}

export { parseTime };
