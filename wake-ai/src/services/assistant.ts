import { summarize } from '../domain/analytics';
import { parseProposal, understand, type Proposal } from '../domain/assistant';
import { DEFAULT_COUNT, localCustomSpec, parseCustomSpec } from '../domain/challenges';
import { HAS_DIFFICULTY, isBody } from '../domain/challenges';
import { streak } from '../domain/gamify';
import { soonest } from '../domain/schedule';
import { advance, missing, type Dialog } from '../domain/voice';
import { CHALLENGE_KINDS, type CustomSpec } from '../domain/types';
import { strings } from '../i18n';
import { clock, clockAt } from '../ui/format';
import { callAi, getSession } from './cloud';
import { getState } from './store';

export interface Reply { text: string; proposal: Proposal | null; /** An alarm still being talked through. */ dialog?: Dialog | null; source: 'device' | 'cloud'; fellBack?: boolean }
export const cloudReady = () => !!getSession() && getState().prefs.cloudAi;

/** The question that belongs to a dialog. Nothing is saved until it is answered with yes. */
export function talk(dialog: Dialog): Reply {
  const t = strings(getState().prefs.language);
  const text = dialog.lost ? (dialog.ask === 'time' ? t.lostTime : dialog.ask === 'challenge' ? t.askChallenge : t.lostOther) : dialog.ask === 'time' ? t.askTime : dialog.ask === 'challenge' ? t.askChallenge : t.askSave;
  return { text, proposal: null, dialog, source: 'device' };
}
/** One sentence inside an open dialog. Null when it was about something else. */
export function proceed(dialog: Dialog, message: string): Dialog | null {
  const next = advance(dialog, message, new Date());
  if (!next.lost) return next;
  const other = understand(message, getState().alarms, new Date());
  return other.type === 'unknown' || other.type === 'create_alarm' ? next : null;
}

function local(message: string): Reply {
  const { alarms, wakes, attempts, prefs } = getState(), t = strings(prefs.language), now = new Date();
  const intent = understand(message, alarms, now);
  const say = (text: string, proposal: Proposal | null = null): Reply => ({ text, proposal, source: 'device' });
  switch (intent.type) {
    case 'habits': {
      const s = summarize(wakes, attempts, 30, now);
      const up = s.avgUpMinutes === null ? null : clock(Math.floor(s.avgUpMinutes / 60), Math.round(s.avgUpMinutes) % 60, prefs.clock24);
      return say(t.habits(s.alarms, s.onTimePct, up, s.snoozes));
    }
    case 'routine': { const a = alarms.find(x => x.enabled); return say(t.routine(a ? clock(a.hour, a.minute, prefs.clock24) : t.greeting.morning)); }
    case 'suggest_challenge': {
      const s = summarize(wakes, attempts, 30, now), tried = new Set(attempts.map(a => a.kind));
      const fresh = CHALLENGE_KINDS.find(k => k !== 'none' && k !== 'custom' && k !== 'qr' && !tried.has(k));
      return s.snoozes >= 3 ? say(t.suggest(t.kinds.squats, 'snooze')) : say(t.suggest(t.kinds[fresh ?? 'memory'], fresh ? 'new' : 'ok'));
    }
    case 'snoozes': {
      const from = now.getTime() - 7 * 86_400_000, late = wakes.filter(w => w.scheduledAt >= from && w.snoozes > 0), n = late.reduce((s, w) => s + w.snoozes, 0), by = new Map<number, number>();
      for (const w of late) { const d = new Date(w.scheduledAt).getDay(); by.set(d, (by.get(d) ?? 0) + w.snoozes); }
      const top = [...by].sort((a, b) => b[1] - a[1]), avg = late.length ? late.reduce((s, w) => { const d = new Date(w.scheduledAt); return s + d.getHours() * 60 + d.getMinutes(); }, 0) / late.length : 0;
      return say(t.snoozeAnswer(n, top.length > 1 ? t.days[top[0]?.[0] ?? 0] ?? null : null, late.length ? clock(Math.floor(avg / 60), Math.round(avg) % 60, prefs.clock24) : null));
    }
    case 'latest_day': {
      const from = now.getTime() - 30 * 86_400_000, by = new Map<number, number[]>();
      for (const w of wakes) if (w.scheduledAt >= from && w.dismissedAt) { const d = new Date(w.scheduledAt).getDay(); by.set(d, [...(by.get(d) ?? []), (w.dismissedAt - w.scheduledAt) / 60_000]); }
      const days = [...by].map(([d, xs]) => [d, xs.reduce((a, b) => a + b, 0) / xs.length] as const).sort((a, b) => b[1] - a[1]);
      return say(t.latestAnswer(days.length > 1 ? t.days[days[0]?.[0] ?? 0] ?? null : null, Math.round(days[0]?.[1] ?? 0)));
    }
    case 'morning': {
      const w = [...wakes].reverse().find(x => x.outcome === 'completed' && x.dismissedAt), next = soonest(alarms, now);
      return say(w?.dismissedAt ? t.morningAnswer(clockAt(w.scheduledAt, prefs.clock24), Math.floor((w.dismissedAt - w.scheduledAt) / 60_000), w.snoozes, streak(wakes).current, next ? `${t.days[next.at.getDay()]} ${clockAt(next.at, prefs.clock24)}` : null) : t.noMorning);
    }
    case 'different': {
      const a = soonest(alarms, now)?.alarm, was = a?.challenge.kind ?? prefs.challenge.kind, pool = CHALLENGE_KINDS.filter(k => !['none', 'custom', 'qr', 'photo', was].includes(k) && isBody(k) === isBody(was)), kind = pool[Math.floor(Math.random() * pool.length)] ?? 'memory';
      return a ? say(t.differentAnswer(t.kinds[kind]), { type: 'update_alarm', alarmId: a.id, challenge: { kind, difficulty: 'easy', count: DEFAULT_COUNT[kind] } }) : say(t.suggest(t.kinds[kind], 'new'));
    }
    case 'harder': {
      if (intent.kind && !HAS_DIFFICULTY.includes(intent.kind)) return say(t.harderBody);
      const kind = intent.kind ?? alarms.map(a => a.challenge.kind).find(k => HAS_DIFFICULTY.includes(k)) ?? (HAS_DIFFICULTY.includes(prefs.challenge.kind) ? prefs.challenge.kind : null);
      return kind ? say(t.harderAnswer(t.kinds[kind], alarms.filter(a => [a.challenge, ...a.options.more].some(c => c.kind === kind)).length), { ...intent, kind }) : say(t.nothingToHarden);
    }
    case 'create_alarm': return talk({ draft: intent.draft, ask: missing(intent.draft) });
    case 'unknown': return say(t.notUnderstood);
    case 'custom_challenge': return say(t.challengeReady, intent);
    default: return say('', intent);
  }
}

export async function ask(message: string, history: { role: 'user' | 'assistant'; text: string }[]): Promise<Reply> {
  if (!cloudReady()) return local(message);
  const { alarms, wakes, attempts, prefs } = getState(), now = new Date(), s = summarize(wakes, attempts, 30, now);
  try {
    const r = await callAi<{ reply?: unknown; proposal?: unknown }>({
      task: 'chat', language: prefs.language, message: message.slice(0, 1000), history: history.slice(-8).map(h => ({ role: h.role, text: h.text.slice(0, 1000) })),
      now: `${now.toDateString()} ${now.toTimeString().slice(0, 5)}`,
      alarms: alarms.slice(0, 30).map(a => ({ id: a.id, label: a.label, hour: a.hour, minute: a.minute, days: a.days, date: a.onceDate, enabled: a.enabled, challenge: a.challenge.kind })),
      habits: { alarms: s.alarms, onTimePct: s.onTimePct, avgUpMinutes: s.avgUpMinutes, snoozes: s.snoozes, avgChallengeMs: s.avgChallengeMs },
    });
    if (typeof r.reply !== 'string') throw new Error('bad reply');
    const proposal = r.proposal ? parseProposal(r.proposal, alarms) : null;
    return { text: r.reply.slice(0, 2000), proposal: proposal?.type === 'create_alarm' ? null : proposal, dialog: proposal?.type === 'create_alarm' ? { draft: { challenges: [], ...proposal.draft }, ask: 'confirm' } : null, source: 'cloud' };
  } catch { return { ...local(message), fellBack: true }; }
}

export async function createChallenge(request: string): Promise<{ spec: CustomSpec; source: 'device' | 'cloud' }> {
  const { prefs } = getState();
  if (cloudReady()) {
    try {
      const spec = parseCustomSpec(await callAi({ task: 'challenge', language: prefs.language, request: request.slice(0, 300) }));
      if (spec) return { spec, source: 'cloud' };
    } catch { /* fall through to the on-device generator */ }
  }
  return { spec: localCustomSpec(request, request.trim().slice(0, 60) || strings(prefs.language).kinds.custom), source: 'device' };
}
