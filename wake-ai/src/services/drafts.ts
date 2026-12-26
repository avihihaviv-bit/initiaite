import { defaultChallenge, lacksTarget } from '../domain/challenges';
import { APP_PACKAGES, focusForAlarm } from '../domain/focus';
import { DEFAULT_WALLPAPER } from '../domain/options';
import { nextOccurrence, onceDateFor } from '../domain/schedule';
import type { Alarm, ChallengeConfig } from '../domain/types';
import type { AlarmDraft } from '../domain/voice';
import type { Strings } from '../i18n';
import { clock, repeatText } from '../ui/format';
import { addRule, canBlock, newRule } from './focus';
import { blankAlarm, getState, saveAlarm } from './store';

/** The exact alarm that will be saved for what was said. */
export function draftToAlarm(d: AlarmDraft, now = new Date()): Alarm {
  const base = blankAlarm(), hour = d.hour ?? 7, minute = d.minute ?? 0, days = d.days ?? [], [first, ...more] = d.challenges ?? [];
  return {
    ...base, hour, minute, days, onceDate: days.length ? null : d.date ?? onceDateFor(hour, minute, now), label: d.label ?? '', soundId: d.soundId ?? base.soundId, snoozeMax: d.snoozeMax ?? base.snoozeMax,
    challenge: first ?? defaultChallenge('none'),
    options: { ...base.options, more, pre: d.pre ?? null, follow: d.follow ?? null, wallpaper: d.wallpaper ? { ...(base.options.wallpaper ?? DEFAULT_WALLPAPER), image: d.wallpaper } : base.options.wallpaper },
  };
}
export const amount = (c: ChallengeConfig, t: Strings) => {
  const name = c.spec?.title ?? t.kinds[c.kind];
  if (c.kind === 'none' || c.kind === 'custom' || c.count <= 1) return name;
  return c.kind === 'plank' ? `${name}, ${t.seconds(c.count)}` : t.countOf(c.count, name);
};
export const apps = (ids: string[], t: Strings) => ids.map(a => t.apps[a] ?? a).join(', ');

/** Everything that was understood, one fact per line, for the card and to be read out. */
export function describe(d: AlarmDraft, t: Strings, h24: boolean): { when: string; lines: string[]; spoken: string } {
  const a = draftToAlarm(d), missions = d.challenges?.length ? d.challenges.map(c => amount(c, t)).join(', ') : t.kinds.none;
  const lines = [
    missions, d.label && `${t.label}: ${d.label}`, d.soundId && `${t.sound}: ${t.sounds[d.soundId]}`, d.wallpaper && `${t.wallpaper}: ${t.wallpapers[d.wallpaper]}`,
    d.pre && t.preLine(d.pre.minutes), d.follow && t.followLine(d.follow.times, d.follow.every), d.snoozeMax === 0 && t.snoozeOff,
    d.block && t.blockLine(apps(d.block.apps, t), clock(d.block.untilHour, d.block.untilMinute, h24)),
  ].filter(x => typeof x === 'string' && !!x) as string[];
  const when = repeatText(a, t);
  return { when, lines, spoken: `${when}, ${clock(a.hour, a.minute, h24)}. ${lines.join('. ')}.` };
}
/** What the user should know before confirming. */
export function draftNotes(d: AlarmDraft, t: Strings): string[] {
  const { prefs } = getState();
  return [
    d.challenges?.some(c => c.kind === 'photo' && lacksTarget(c, prefs['device.photos'], [], null)) && t.needsPhoto,
    d.challenges?.some(c => c.kind === 'qr' && lacksTarget(c, [], prefs['device.codes'], prefs['device.qr'])) && t.needsCode,
    d.block && !canBlock && t.blockUnavailable,
  ].filter(x => typeof x === 'string') as string[];
}
/** Called only after an explicit yes. Returns the screen that must be visited for the rest to work, if any. */
export async function saveDraft(d: AlarmDraft): Promise<string | null> {
  const a = draftToAlarm(d), { prefs } = getState();
  await saveAlarm(a);
  if (d.block && canBlock) {
    const list = d.block.apps.flatMap(x => APP_PACKAGES[x] ?? []), from = a.hour * 60 + a.minute, to = d.block.untilHour * 60 + d.block.untilMinute, ring = nextOccurrence(a, new Date());
    if (a.days.length) await addRule(newRule({ name: a.label, apps: list, days: a.days, from, to }));
    else if (ring) await addRule(newRule({ name: a.label, apps: list, ...focusForAlarm({ ring: ring.getTime(), untilHour: d.block.untilHour, untilMinute: d.block.untilMinute }) }));
  }
  const all = [a.challenge, ...a.options.more];
  if (all.some(c => c.kind === 'photo') && !prefs['device.photos'].length) return '/save-photo';
  if (all.some(c => c.kind === 'qr') && !prefs['device.codes'].length && !prefs['device.qr']) return '/qr';
  return d.block && canBlock ? '/focus' : null;
}
