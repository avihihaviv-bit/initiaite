import { randomUUID } from 'expo-crypto';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { openDb } from '../data/open';
import * as repo from '../data/repo';
import { defaultChallenge } from '../domain/challenges';
import { fillRefs, type SavedCode, type SavedPhoto } from '../domain/challenges';
import type { FocusRule } from '../domain/focus';
import { NO_OPTIONS, isBundled } from '../domain/options';
import { achievements, levelFor, streak, totalXp } from '../domain/gamify';
import { applyEvent, unconfirmed, wakeId, type Ring, type RingEvent } from '../domain/ring';
import { backupAlarm, DUE_WINDOW_MS, findDue, preTimes, skipping, GUARD_MS, GUARD_RENEW_MS, isoDate, nextOccurrence, onceDateFor, planIosNotifications, type PlannedNotification } from '../domain/schedule';
import type { Alarm, AlarmOptions, ChallengeAttempt, ChallengeConfig, ChallengeKind, WakeRecord, Wallpaper } from '../domain/types';
import { strings, type Lang } from '../i18n';
import { clock } from '../ui/time';
import { Native, isAndroid, isWeb } from './native';

export interface Prefs {
  onboarded: boolean;
  language: Lang;
  theme: 'dark' | 'light' | 'system';
  clock24: boolean;
  name: string;
  challenge: ChallengeConfig;
  favourites: ChallengeKind[];
  phrase: string;
  soundId: string;
  /** Off until the user agrees: messages to the assistant then go to Gemini through our server. */
  cloudAi: boolean;
  /** Spoken replies, repetition counts and corrections. */
  speak: boolean;
  wallpaper: Wallpaper | null;
  /** IANA time zones for the world clock. */
  cities: string[];
  /** Planned sleep, for the bedtime suggestion and reminder. */
  bedtime: { hours: number; remind: boolean };
  reward: { text: string; streak: number } | null;
  'device.codes': SavedCode[];
  'device.photos': SavedPhoto[];
  /** The user's own pictures: a file on the phone, or image data in the browser. */
  'device.wallpapers': { id: string; uri: string }[];
  'device.focus': FocusRule[];
  'device.qr': string | null;
  'device.iosSnooze': (Ring & { until: number }) | null;
  'device.iosEngine': 'alarmkit' | 'notifications' | null;
}
const locale = getLocales()[0];
export const DEFAULT_PREFS: Prefs = {
  onboarded: false, language: locale?.languageCode === 'he' || locale?.languageCode === 'iw' ? 'he' : 'en', theme: 'dark', clock24: true, name: '',
  challenge: defaultChallenge('math'), favourites: ['math'], phrase: '', soundId: 'aurora', cloudAi: false, speak: true, wallpaper: null, cities: [], bedtime: { hours: 8, remind: false }, reward: null,
  'device.codes': [], 'device.photos': [], 'device.wallpapers': [], 'device.focus': [],
  'device.qr': null, 'device.iosSnooze': null, 'device.iosEngine': null,
};

export interface State {
  ready: boolean;
  error: string | null;
  alarms: Alarm[];
  wakes: WakeRecord[];
  attempts: ChallengeAttempt[];
  sounds: repo.Sound[];
  prefs: Prefs;
  ring: Ring | null;
  snoozed: (Ring & { until: number }) | null;
  /** Gentle sound playing now, before the main alarm. */
  gentle: { alarmId: string; mainAt: number } | null;
  /** Just finished by the user; shown until closed. */
  finished: Ring | null;
  /** Reached since last shown. */
  unlocked: string[];
}
let state: State = { ready: false, error: null, alarms: [], wakes: [], attempts: [], sounds: [], prefs: DEFAULT_PREFS, ring: null, snoozed: null, gentle: null, finished: null, unlocked: [] };
const listeners = new Set<() => void>();
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach(l => l()); };
export const getState = () => state;
export const useStore = () => useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb); }, getState, getState);

const soundFor = (id: string) => (isBundled(id) ? id : state.sounds.find(s => s.id === id)?.uri ?? 'aurora');
const notificationSound = (id: string) => (isBundled(id) ? `wake_${id}.wav` : state.sounds.find(s => s.id === id)?.notificationName ?? 'wake_aurora.wav');

async function refresh() {
  const db = await openDb();
  const [alarms, wakes, attempts, sounds, saved] = await Promise.all([repo.listAlarms(db), repo.listWakes(db), repo.listAttempts(db), repo.listSounds(db), repo.loadPrefs(db)]);
  // An occurrence still ringing or snoozed has no outcome yet, so it stays out of every statistic.
  const open = new Set([state.ring, state.snoozed].flatMap(r => (r ? [wakeId(r.alarmId, r.scheduledAt)] : [])));
  const settled = wakes.filter(w => !open.has(w.id));
  const s = streak(settled), xp = totalXp(settled, attempts);
  const fresh = await repo.saveProgress(db, { xp, level: levelFor(xp).level, streak: s.current, best_streak: s.best }, achievements(settled, attempts).filter(a => a.done).map(a => a.id), Date.now());
  set({ alarms, wakes: settled, attempts, sounds, prefs: { ...DEFAULT_PREFS, ...saved } as Prefs, unlocked: [...state.unlocked, ...fresh] });
}

// ---- scheduling ----

/** Bedtime for the usual repeating alarm: its time less the planned sleep. */
export function bedtime() {
  const wake = state.alarms.filter(a => a.enabled && a.days.length && !a.options.temp).sort((a, b) => b.days.length - a.days.length || a.hour * 60 + a.minute - b.hour * 60 - b.minute)[0];
  if (!wake) return null;
  const at = wake.hour * 60 + wake.minute - Math.round(state.prefs.bedtime.hours * 60), before = at < 0, m = (at + 1440) % 1440;
  return { hour: Math.floor(m / 60), minute: m % 60, days: wake.days.map(d => (before ? (d + 6) % 7 : d)).sort(), wake: { hour: wake.hour, minute: wake.minute } };
}

async function scheduleAndroid() {
  await Native?.setAlarms(JSON.stringify(state.alarms.map(a => ({
    id: a.id, enabled: a.enabled, label: a.label, hour: a.hour, minute: a.minute, days: a.days, onceDate: a.onceDate, sound: soundFor(a.soundId),
    gentle: a.gentle, vibrate: a.vibrate, hasChallenge: a.challenge.kind !== 'none', snoozeMinutes: a.snoozeMinutes, snoozeMax: a.snoozeMax,
    exactAt: a.options.exactAt, skipUntil: a.options.skipUntil, pre: a.options.pre && { ...a.options.pre, sound: soundFor(a.options.pre.soundId) },
  }))));
  const bed = bedtime(), t = strings(state.prefs.language);
  await Native?.setBedtime(bed && state.prefs.bedtime.remind ? JSON.stringify({ hour: bed.hour, minute: bed.minute, days: bed.days, title: t.bedtimeTitle, body: t.bedtimeBody(clock(bed.wake.hour, bed.wake.minute, state.prefs.clock24)) }) : null);
}

async function scheduleIos() {
  if (!Native) return;
  const now = new Date(), t = strings(state.prefs.language);
  // An alarm that is ringing or snoozed is re-armed too, so quitting the app mid-challenge is not a way out.
  const pending = state.ring ? { ring: state.ring, until: now.getTime() + GUARD_MS } : state.snoozed ? { ring: state.snoozed, until: Math.max(state.snoozed.until, now.getTime() + 2_000) } : null;
  const source = pending && state.alarms.find(a => a.id === pending.ring.alarmId);
  const extra: Alarm[] = [];
  if (pending && source) extra.push(backupAlarm(source, randomUUID(), pending.until));
  const all = [...state.alarms.filter(a => a.enabled), ...extra];
  const decorate = (ps: PlannedNotification[]) => ps.map(p => {
    const a = all.find(x => x.id === p.alarmId) as Alarm;
    return { ...p, title: a.label || t.timeToWake, body: a.challenge.kind === 'none' ? t.openToStop : t.openToChallenge, sound: notificationSound(a.soundId) };
  });
  // The gentle sound: iOS cannot raise a notification's volume, so it is a short series of soft ones. Only for the next alarm; the limit is 64 in all.
  const soon = all.filter(a => !skipping(a, now) && a.options.pre).map(a => ({ a, main: nextOccurrence(a, now)?.getTime() ?? 0 })).filter(x => x.main).sort((x, y) => x.main - y.main)[0];
  const dated = (id: string, alarmId: string, at: Date) => ({ id, alarmId, weekday: null, year: at.getFullYear(), month: at.getMonth() + 1, day: at.getDate(), hour: at.getHours(), minute: at.getMinutes(), second: at.getSeconds() });
  const pre = soon?.a.options.pre;
  const soft = pre && soon ? preTimes({ ...pre, mode: 'chimes', every: pre.mode === 'chimes' ? pre.every : Math.max(1, pre.minutes / 6) }, soon.main).filter(x => x > now.getTime()).slice(0, 10).map((x, i) => ({ ...dated(`${soon.a.id}:p${i}`, soon.a.id, new Date(x)), title: t.gentleTitle(clock(soon.a.hour, soon.a.minute, state.prefs.clock24)), body: t.gentleBody, sound: notificationSound(pre.soundId) })) : [];
  const bed = state.prefs.bedtime.remind ? bedtime() : null;
  const night = bed ? bed.days.map(d => ({ id: `bed:w${d}`, alarmId: 'bed', weekday: d, year: null, month: null, day: null, hour: bed.hour, minute: bed.minute, second: 0, title: t.bedtimeTitle, body: t.bedtimeBody(clock(bed.wake.hour, bed.wake.minute, state.prefs.clock24)), sound: 'wake_bowl.wav' })) : [];
  const extras = [...soft, ...night];
  const plan = planIosNotifications(all, now, 4 + extras.length);
  const engine = await Native.schedule(JSON.stringify({
    alarms: all.map(a => ({ id: a.id, label: a.label, hour: a.hour, minute: a.minute, days: skipping(a, now) ? [] : a.days, nextAt: pending && extra.includes(a) ? pending.until : nextOccurrence(a, now)?.getTime() ?? null, sound: notificationSound(a.soundId) })),
    // The system alarm rings first; reminders start after two minutes and only matter if it was silenced without the challenge.
    followUps: [...extras, ...decorate(plan.filter(p => { const a = all.find(x => x.id === p.alarmId); return a?.challenge.kind !== 'none' && /:c(\d+)$/.test(p.id) && Number(p.id.split(':c')[1]) > 3; }))],
    notifications: [...decorate(plan), ...extras],
  }));
  if (engine !== state.prefs['device.iosEngine']) await setPref('device.iosEngine', engine);
}
let scheduling: Promise<void> = Promise.resolve();
const reschedule = () => (scheduling = scheduling.catch(() => {}).then(() => (isAndroid ? scheduleAndroid() : scheduleIos())));

// ---- ringing ----

async function drainAndroid() {
  if (!Native) return;
  const db = await openDb();
  const parse = <T,>(s: string | null) => (s ? (JSON.parse(s) as T) : null);
  const events = JSON.parse(await Native.getEvents()) as RingEvent[];
  for (const e of events) {
    const id = wakeId(e.alarmId, e.scheduledAt), alarm = state.alarms.find(a => a.id === e.alarmId);
    // Timers, naps and wake-up checks are not wake-ups: no history, and gone once handled.
    if (alarm?.options.temp) { if (alarm && e.type !== 'rang' && e.type !== 'snoozed') await repo.deleteAlarm(db, alarm.id, Date.now()); continue; }
    await repo.saveWake(db, applyEvent(await repo.getWake(db, id), e, alarm?.challenge.kind ?? 'none'), Date.now());
    if (e.type === 'rang' && alarm?.enabled && !alarm.days.length && e.scheduledAt >= alarm.updatedAt) await repo.saveAlarm(db, { ...alarm, enabled: false }, Date.now());
  }
  if (events.length) await Native.acknowledgeEvents(events.map(e => e.id));
  set({ gentle: parse<{ alarmId: string; mainAt: number }>(Native.getPre()), ring: parse<Ring>(Native.getRinging()), snoozed: parse<Ring & { until: number }>(Native.getSnoozed()) });
  if (events.length || state.ring) await refresh();
}

async function checkIos() {
  if (state.ring) return;
  const now = new Date(), db = await openDb();
  const snoozed = state.prefs['device.iosSnooze'];
  const known = new Set(state.wakes.map(w => w.id));
  if (snoozed) {
    if (snoozed.until > now.getTime()) return set({ snoozed });
    await savePref('device.iosSnooze', null);
    if (now.getTime() - snoozed.until < DUE_WINDOW_MS) return startIosRing({ ...snoozed, rangAt: now.getTime() });
    set({ snoozed: null });
  }
  await followGentle(now);
  const silent = unconfirmed(state.alarms, id => known.has(id), now, DUE_WINDOW_MS);
  for (const w of silent) {
    const a = state.alarms.find(x => x.id === w.alarmId);
    if (a?.options.temp) { await repo.deleteAlarm(db, a.id, Date.now()); continue; }
    await repo.saveWake(db, w, Date.now());
    if (a && !a.days.length) await repo.saveAlarm(db, { ...a, enabled: false }, Date.now());
  }
  const due = findDue(state.alarms, (id, at) => known.has(wakeId(id, at)), now);
  if (due) return startIosRing({ alarmId: due.alarm.id, label: due.alarm.label, scheduledAt: due.scheduledAt, rangAt: now.getTime(), snoozes: 0, snoozeMax: due.alarm.snoozeMax });
  if (silent.length) await refresh();
}
let gentleStopped = 0;
/** iOS and the browser: while the app is open it plays the gentle sound itself, with a real rise. */
async function followGentle(now: Date) {
  const at = now.getTime();
  const due = AppState.currentState === 'active' || isWeb ? state.alarms.map(a => ({ a, main: nextOccurrence(a, now)?.getTime() ?? 0 })).find(({ a, main }) => a.options.pre && main > at && main !== gentleStopped && at >= main - a.options.pre.minutes * 60_000) : undefined;
  if (due && state.gentle?.mainAt !== due.main) {
    const pre = due.a.options.pre as NonNullable<AlarmOptions['pre']>;
    try { await Native?.startPre(soundFor(pre.soundId), pre.from, due.main - pre.minutes * 60_000, due.main, pre.mode === 'chimes' ? pre.every : 0); set({ gentle: { alarmId: due.a.id, mainAt: due.main } }); } catch { /* the main alarm does not depend on it */ }
  } else if (!due && state.gentle) { set({ gentle: null }); await Native?.stopPre().catch(() => {}); }
}
/** "I am up already": stops the music. The main alarm stays unless it is skipped as well. */
export async function stopGentle(skipMain: boolean) {
  const g = state.gentle, alarm = state.alarms.find(a => a.id === g?.alarmId);
  if (!g) return;
  gentleStopped = g.mainAt;
  await Native?.stopPre();
  set({ gentle: null });
  if (skipMain && alarm) await (alarm.days.length ? skipNext(alarm) : saveAlarm({ ...alarm, enabled: false }));
}
async function startIosRing(ring: Ring) {
  const alarm = state.alarms.find(a => a.id === ring.alarmId);
  set({ ring, snoozed: null, gentle: null });
  await startSound(ring, soundFor(alarm?.soundId ?? 'aurora'), alarm?.gentle ?? false);
}
/** iOS can refuse the audio session, for example during a phone call. Rescheduling silences the system's own alarm, so it waits until ours is heard. */
async function startSound(ring: Ring, sound: string, gentle: boolean): Promise<void> {
  try { await Native?.startRinging(sound, gentle); } catch {
    setTimeout(() => { if (state.ring === ring) void startSound(ring, sound, gentle); }, 3000);
    return;
  }
  await reschedule();
}

let checking: Promise<void> | null = null;
/** Finds out whether something is ringing. Cheap, and safe to call often. */
export const check = () => (checking ??= (isAndroid ? drainAndroid() : checkIos()).finally(() => { checking = null; }));

export interface MissionResult { kind: ChallengeKind; startedAt: number; finishedAt: number; mistakes: number }
/** Ends the current ring. Practice runs never come through here. */
export async function finishRing(results: MissionResult[]) {
  const ring = state.ring;
  if (!ring) return;
  const db = await openDb(), now = Date.now(), id = wakeId(ring.alarmId, ring.scheduledAt);
  const alarm = state.alarms.find(a => a.id === ring.alarmId), temp = !!alarm?.options.temp;
  if (isAndroid) { await Native?.finishRinging(); await check(); } else {
    await Native?.stopRinging();
    if (alarm && !temp && !alarm.days.length) await repo.saveAlarm(db, { ...alarm, enabled: false }, now);
  }
  if (temp && alarm) await repo.deleteAlarm(db, alarm.id, now);
  else {
    const w = (await repo.getWake(db, id)) ?? { id, alarmId: ring.alarmId, label: ring.label, scheduledAt: ring.scheduledAt, rangAt: ring.rangAt, dismissedAt: now, snoozes: ring.snoozes, outcome: 'completed' as const, challengeKind: 'none' as const, challengeMs: null };
    await repo.saveWake(db, { ...w, outcome: 'completed', dismissedAt: w.dismissedAt ?? now, challengeKind: results[0]?.kind ?? 'none', challengeMs: results[0] ? now - results[0].startedAt : null }, now);
    for (const r of results) await repo.saveAttempt(db, { id: randomUUID(), wakeId: id, kind: r.kind, startedAt: r.startedAt, finishedAt: r.finishedAt, success: true, mistakes: r.mistakes }, now);
    const follow = alarm?.options.follow;
    if (follow) for (let k = 1; k <= follow.times; k++) await repo.saveAlarm(db, tempAlarm('follow', now + k * follow.every * 60_000, strings(state.prefs.language).wakeCheck, { soundId: alarm.soundId, gentle: true, vibrate: alarm.vibrate }), now);
  }
  set({ ring: null, finished: temp ? null : ring });
  await refresh();
  await reschedule();
}
export async function snoozeRing() {
  const ring = state.ring;
  if (!ring || ring.snoozes >= ring.snoozeMax) return;
  if (isAndroid) { await Native?.snooze(); return check(); }
  const minutes = state.alarms.find(a => a.id === ring.alarmId)?.snoozeMinutes ?? 5;
  const snoozed = { ...ring, snoozes: ring.snoozes + 1, until: Date.now() + minutes * 60_000 };
  await savePref('device.iosSnooze', snoozed);
  await Native?.stopRinging();
  set({ ring: null, snoozed });
  await reschedule();
}
export async function cancelSnooze() {
  const s = state.snoozed;
  if (!s) return;
  if (isAndroid) { await Native?.cancelSnooze(); return check(); }
  const db = await openDb();
  if (state.alarms.find(a => a.id === s.alarmId)?.options.temp) await repo.deleteAlarm(db, s.alarmId, Date.now());
  else await repo.saveWake(db, { id: wakeId(s.alarmId, s.scheduledAt), alarmId: s.alarmId, label: s.label, scheduledAt: s.scheduledAt, rangAt: s.rangAt, dismissedAt: null, snoozes: s.snoozes, outcome: 'skipped', challengeKind: 'none', challengeMs: null }, Date.now());
  await savePref('device.iosSnooze', null);
  set({ snoozed: null });
  await refresh();
  await reschedule();
}

// ---- actions ----

export function blankAlarm(): Alarm {
  const p = state.prefs, now = Date.now();
  return { id: randomUUID(), label: '', hour: 7, minute: 0, days: [], onceDate: null, enabled: true, soundId: p.soundId, gentle: true, vibrate: true, challenge: p.challenge, snoozeMinutes: 5, snoozeMax: 2, options: { ...NO_OPTIONS, wallpaper: p.wallpaper }, createdAt: now, updatedAt: now };
}
/** Rings once at an exact moment and then disappears. */
function tempAlarm(temp: 'timer' | 'nap' | 'follow', at: number, label: string, more: Partial<Alarm> = {}): Alarm {
  const d = new Date(at);
  return { ...blankAlarm(), label, hour: d.getHours(), minute: d.getMinutes(), onceDate: isoDate(d), gentle: false, challenge: defaultChallenge('none'), snoozeMax: 0, ...more, options: { ...NO_OPTIONS, wallpaper: state.prefs.wallpaper, exactAt: at, temp } };
}
export async function startTimer(temp: 'timer' | 'nap', ms: number, label: string, challenge?: ChallengeConfig) {
  await repo.saveAlarm(await openDb(), tempAlarm(temp, Date.now() + ms, label, challenge ? { challenge } : {}), Date.now());
  await refresh();
  await reschedule();
}
/** "I am up": the wake-up checks are not needed. */
export async function cancelFollowUps() {
  const db = await openDb();
  for (const a of state.alarms) if (a.options.temp === 'follow') await repo.deleteAlarm(db, a.id, Date.now());
  await refresh();
  await reschedule();
}
export async function skipNext(a: Alarm) {
  const at = nextOccurrence(a, new Date());
  if (at) await saveAlarm({ ...a, options: { ...a.options, skipUntil: at.getTime() } });
}
export const unskip = (a: Alarm) => saveAlarm({ ...a, options: { ...a.options, skipUntil: null } });
/** Holiday: every repeating alarm is quiet until `until`, then returns by itself. Null ends it. */
export async function pauseAll(until: number | null) {
  const db = await openDb();
  for (const a of state.alarms) if (a.days.length) await repo.saveAlarm(db, { ...a, options: { ...a.options, skipUntil: until } }, Date.now());
  await refresh();
  await reschedule();
}
let draft: Alarm | null = null;
/** Hands an alarm prepared by voice to the editor. */
export const leaveDraft = (a: Alarm) => { draft = a; };
export const takeDraft = () => { const a = draft; draft = null; return a; };

export async function saveAlarm(input: Alarm) {
  const a = fillRefs(input, state.prefs['device.photos'], state.prefs['device.codes']);
  const now = new Date();
  const next = nextOccurrence({ ...a, enabled: true }, now);
  // Saving a one-time alarm whose moment has passed means "the next time it is that hour".
  const onceDate = a.options.exactAt ? a.onceDate : a.days.length ? null : next ? a.onceDate : onceDateFor(a.hour, a.minute, now);
  await repo.saveAlarm(await openDb(), { ...a, onceDate }, now.getTime());
  if (state.snoozed?.alarmId === a.id && !a.enabled) await cancelSnooze();
  await refresh();
  await reschedule();
}
export async function removeAlarm(id: string) {
  if (state.snoozed?.alarmId === id) await cancelSnooze();
  await repo.deleteAlarm(await openDb(), id, Date.now());
  await refresh();
  await reschedule();
}
export const duplicateAlarm = (a: Alarm) => saveAlarm({ ...a, id: randomUUID(), createdAt: Date.now(), enabled: false });

async function savePref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  set({ prefs: { ...state.prefs, [key]: value } });
  await repo.savePref(await openDb(), key, value, Date.now());
}
export async function setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
  await savePref(key, value);
  if (key === 'language' || key === 'bedtime' || key === 'clock24') await reschedule(); // notification text is written at scheduling time
}
/** A challenge outside finishRing: practice, or one given up during an alarm. */
export async function recordAttempt(kind: ChallengeKind, startedAt: number, mistakes: number, success: boolean) {
  const wake = state.ring && wakeId(state.ring.alarmId, state.ring.scheduledAt);
  await repo.saveAttempt(await openDb(), { id: randomUUID(), wakeId: wake, kind, startedAt, finishedAt: Date.now(), success, mistakes }, Date.now());
  await refresh();
}
export async function addSound(s: repo.Sound) { await repo.saveSound(await openDb(), s, Date.now()); await refresh(); }
export async function deleteSound(id: string) { await repo.removeSound(await openDb(), id); await refresh(); await reschedule(); }
export const clearFinished = () => set({ unlocked: [], finished: null });
export const requestAlarmPermission = async () => { await Native?.requestPermission(); await reschedule(); };
export async function reload() { await refresh(); await reschedule(); }
export async function eraseDevice() { await repo.eraseLocal(await openDb()); set({ unlocked: [], snoozed: null }); await refresh(); await reschedule(); }

let booted = false;
export async function boot() {
  if (booted) return;
  booted = true;
  try {
    await refresh();
    await check();
    await reschedule();
    set({ ready: true });
  } catch (e) {
    booted = false;
    return set({ error: e instanceof Error ? e.message : String(e) });
  }
  Native?.addListener('onChange', () => void check());
  AppState.addEventListener('change', s => { if (s === 'active') void check().then(reschedule); });
  // iOS gives no callback while the app is open, so look at the clock.
  if (!isAndroid) {
    setInterval(() => void check(), isWeb ? 1_000 : 5_000);
    // The back-up alarm only rings when the app is left or killed, so it is pushed ahead while the challenge is on screen.
    setInterval(() => { if (state.ring && AppState.currentState === 'active') void reschedule(); }, GUARD_RENEW_MS);
  }
}
