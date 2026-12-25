import { summarize } from '../domain/analytics';
import { parseProposal, understand, type Proposal } from '../domain/assistant';
import { localCustomSpec, parseCustomSpec } from '../domain/challenges';
import { CHALLENGE_KINDS, type CustomSpec } from '../domain/types';
import { strings } from '../i18n';
import { clock } from '../ui/format';
import { callAi, getSession } from './cloud';
import { getState } from './store';

export interface Reply { text: string; proposal: Proposal | null; source: 'device' | 'cloud'; fellBack?: boolean }
export const cloudReady = () => !!getSession() && getState().prefs.cloudAi;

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
    return { text: r.reply.slice(0, 2000), proposal: r.proposal ? parseProposal(r.proposal, alarms) : null, source: 'cloud' };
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
