import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { bedtime, removeAlarm, setPref, startTimer, useStore } from '../services/store';
import { clock, clockAt, dateText } from '../ui/format';
import { Icon } from '../ui/Icon';
import { Button, Card, Chip, Field, IconButton, Ltr, Row, Screen, Setting, Toggle, Txt, Wrap } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';
import { useNow } from '../ui/useNow';
import { Wheel } from '../ui/Wheel';

const pad = (n: number) => String(n).padStart(2, '0');
const hms = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
const cs = (ms: number) => `${ms >= 3_600_000 ? `${Math.floor(ms / 3_600_000)}:` : ''}${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(Math.floor(ms / 10) % 100)}`;
const ZONES = ['Asia/Jerusalem', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Madrid', 'Europe/Rome', 'Europe/Athens', 'Europe/Moscow', 'Africa/Cairo', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'America/Mexico_City', 'America/Sao_Paulo'];
const inZone = (d: Date, timeZone: string, locale: string, h24: boolean) => { try { return new Intl.DateTimeFormat(locale, { timeZone, hour: '2-digit', minute: '2-digit', hour12: !h24 }).format(d); } catch { return '–'; } };
/** Minutes ahead of this phone, from the wall clocks themselves so daylight saving is always right. */
export const ahead = (d: Date, timeZone: string) => { try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, Number(x.value)])) as Record<string, number>; return Math.round((Date.UTC(p.year ?? 0, (p.month ?? 1) - 1, p.day, p.hour, p.minute) - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes())) / 60_000); } catch { return 0; } };

/** Kept outside the screen: it goes on while you look at something else. */
const watch = { from: 0, before: 0, laps: [] as number[] };
function Stopwatch() {
  const t = useT(), c = useTheme(), [, tick] = useState(0), total = watch.before + (watch.from ? Date.now() - watch.from : 0);
  useEffect(() => { const id = setInterval(() => { if (watch.from) tick(n => n + 1); }, 50); return () => clearInterval(id); }, []);
  const redraw = () => tick(n => n + 1), splits = watch.laps.map((x, i) => x - (watch.laps[i - 1] ?? 0)), best = Math.min(...splits);
  return <>
    <Card style={{ alignItems: 'center', paddingVertical: space.xl }}><Ltr v="hero" testID="stopwatch" style={{ fontSize: 56, lineHeight: 66 }}>{cs(total)}</Ltr></Card>
    <Row><Button kind="soft" style={{ flex: 1 }} testID="lap" disabled={!total} title={watch.from ? t.lap : t.reset} onPress={() => { if (watch.from) watch.laps.push(total); else { watch.before = 0; watch.laps = []; } redraw(); }} /><Button style={{ flex: 1 }} testID="stopwatch-go" title={watch.from ? t.stop : total ? t.resume : t.start} onPress={() => { if (watch.from) { watch.before = total; watch.from = 0; } else watch.from = Date.now(); redraw(); }} /></Row>
    {splits.length > 0 && <Card>{splits.map((x, i) => <Row key={i} style={{ minHeight: 36 }}><Txt style={{ flex: 1 }}>{`${t.lap} ${i + 1}`}</Txt>{splits.length > 1 && x === best && <Txt v="small" color={c.good}>{t.bestLap}</Txt>}<Ltr>{cs(x)}</Ltr></Row>).reverse()}</Card>}
  </>;
}
function Timer() {
  const t = useT(), c = useTheme(), now = useNow(1000), { alarms } = useStore(), [h, setH] = useState(0), [m, setM] = useState(5), [s, setS] = useState(0), [name, setName] = useState('');
  const running = alarms.filter(a => a.options.temp === 'timer').sort((a, b) => (a.options.exactAt ?? 0) - (b.options.exactAt ?? 0)), ms = (h * 3600 + m * 60 + s) * 1000;
  return <>
    {running.length > 0 && <Card testID="timers"><Txt v="heading">{t.timers}</Txt>{running.map(a => <Row key={a.id}><View style={{ flex: 1 }}><Ltr start v="big">{hms((a.options.exactAt ?? 0) - now.getTime())}</Ltr>{a.label ? <Txt v="small" color={c.dim}>{a.label}</Txt> : null}</View><IconButton name="close" label={t.cancel} onPress={() => void removeAlarm(a.id)} /></Row>)}</Card>}
    <Card style={{ alignItems: 'center' }}>
      <View style={{ direction: 'ltr', flexDirection: 'row', gap: space.xs }}>{([[24, h, setH, t.hoursWord], [60, m, setM, t.minutesWord], [60, s, setS, t.secondsShort]] as const).map(([n, v, set, label]) => <View key={label} style={{ alignItems: 'center' }}><Wheel label={label} count={n} value={v} onChange={set} /><Txt v="small" color={c.dim}>{label}</Txt></View>)}</View>
      <Wrap>{[1, 3, 5, 10, 15, 30].map(n => <Chip key={n} role="button" testID={`timer-${n}`} title={t.minutes(n)} onPress={() => { setH(0); setM(n); setS(0); }} />)}</Wrap>
    </Card>
    <Field label={t.timerName} value={name} maxLength={40} onChangeText={setName} />
    <Button title={t.start} testID="timer-start" disabled={!ms} onPress={() => { void startTimer('timer', ms, name.trim()); setName(''); }} />
  </>;
}
function World() {
  const t = useT(), c = useTheme(), now = useNow(10_000), { prefs } = useStore(), [adding, setAdding] = useState(false);
  const city = (z: string) => { try { return new Intl.DisplayNames([t.locale], { type: 'region' }) && (z.split('/').pop() as string).replace(/_/g, ' '); } catch { return z; } };
  const gap = (z: string) => { const g = ahead(now, z); return t.cityGap(g ? `${g > 0 ? '+' : '−'}${Math.floor(Math.abs(g) / 60)}${g % 60 ? `:${pad(Math.abs(g) % 60)}` : ''}` : '0'); };
  return <>
    {!prefs.cities.length && <Txt color={c.dim}>{t.noCities}</Txt>}
    {prefs.cities.map(z => <Card key={z}><Row><View style={{ flex: 1 }}><Txt v="strong">{city(z)}</Txt><Ltr start v="small" color={c.dim}>{gap(z)}</Ltr></View><Ltr v="big">{inZone(now, z, 'en-US', prefs.clock24)}</Ltr><IconButton name="trash" label={`${t.remove} ${city(z)}`} onPress={() => void setPref('cities', prefs.cities.filter(x => x !== z))} /></Row></Card>)}
    <Button kind="soft" icon="plus" title={t.addCity} testID="add-city" onPress={() => setAdding(!adding)} />
    {adding && <Wrap>{ZONES.filter(z => !prefs.cities.includes(z)).map(z => <Chip key={z} role="button" testID={`city-${z}`} title={city(z)} onPress={() => { void setPref('cities', [...prefs.cities, z]); setAdding(false); }} />)}</Wrap>}
  </>;
}
function Sleep() {
  const t = useT(), c = useTheme(), { prefs, alarms } = useStore(), bed = bedtime(), naps = alarms.filter(a => a.options.temp === 'nap'), [mission, setMission] = useState(false), set = (p: Partial<typeof prefs.bedtime>) => void setPref('bedtime', { ...prefs.bedtime, ...p });
  return <>
    <Card><Row><Icon name="moon" color={c.violet} /><Txt v="heading">{t.bedtime}</Txt></Row>
      <Txt>{bed ? t.bedtimeHint(clock(bed.hour, bed.minute, prefs.clock24), t.hoursOf(prefs.bedtime.hours)) : t.noRepeating}</Txt>
      <Txt v="strong">{t.sleepHours}</Txt><Wrap>{[6, 7, 7.5, 8, 9].map(n => <Chip key={n} title={String(n)} selected={prefs.bedtime.hours === n} onPress={() => set({ hours: n })} />)}</Wrap>
      <Setting title={t.remindBed}><Toggle label={t.remindBed} testID="bed-remind" value={prefs.bedtime.remind} onChange={remind => set({ remind })} /></Setting>
      <Txt v="small" color={c.dim}>{t.bedtimeNote}</Txt></Card>
    <Card><Row><Icon name="timer" color={c.cyan} /><Txt v="heading">{t.nap}</Txt></Row><Txt v="small" color={c.dim}>{t.napHint}</Txt>
      <Setting title={t.napWith} hint={t.kinds[prefs.challenge.kind]}><Toggle label={t.napWith} value={mission} onChange={setMission} /></Setting>
      <Wrap>{[10, 20, 30, 45, 90].map(n => <Chip key={n} role="button" testID={`nap-${n}`} title={t.minutes(n)} onPress={() => void startTimer('nap', n * 60_000, t.napLabel, mission ? prefs.challenge : undefined)} />)}</Wrap>
      {naps.map(a => <Row key={a.id}><Txt style={{ flex: 1 }}>{`${t.napLabel}: ${clockAt(a.options.exactAt ?? 0, prefs.clock24)}`}</Txt><IconButton name="close" label={t.cancel} onPress={() => void removeAlarm(a.id)} /></Row>)}</Card>
  </>;
}
export default function ClockTools() {
  const t = useT(), c = useTheme(), now = useNow(1000), { prefs } = useStore(), [tab, setTab] = useState<'timer' | 'stopwatch' | 'world' | 'sleep'>('timer');
  return (
    <Screen back title={t.clockTools}>
      <View style={{ alignItems: 'center' }}><Ltr v="big">{clockAt(now, prefs.clock24)}</Ltr><Txt v="small" color={c.dim}>{dateText(now, t)}</Txt></View>
      <Wrap>{(['timer', 'stopwatch', 'world', 'sleep'] as const).map(k => <Chip key={k} testID={`tool-${k}`} title={t.tools[k] as string} selected={tab === k} onPress={() => setTab(k)} />)}</Wrap>
      {tab === 'timer' ? <Timer /> : tab === 'stopwatch' ? <Stopwatch /> : tab === 'world' ? <World /> : <Sleep />}
    </Screen>
  );
}
