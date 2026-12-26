import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { nextOccurrence, onceDateFor } from '../../domain/schedule';
import { lacksTarget } from '../../domain/challenges';
import { MissionList } from '../../features/ChallengePicker';
import { PrePicker } from '../../features/PrePicker';
import { WallpaperPicker } from '../../features/WallpaperPicker';
import { SoundPicker } from '../../features/SoundPicker';
import { isAndroid } from '../../services/native';
import { blankAlarm, duplicateAlarm, removeAlarm, saveAlarm, getDraft, useStore } from '../../services/store';
import { Button, Card, Chip, Dialog, Field, IconButton, Ltr, Row, Fold, Screen, Setting, Toggle, Touch, Txt, Wrap } from '../../ui/kit';
import { toast } from '../../ui/Toast';
import { countdown, repeatText } from '../../ui/format';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';
import { Wheel } from '../../ui/Wheel';

export default function EditAlarm() {
  const { id, draft: fromDraft } = useLocalSearchParams<{ id: string; draft?: string }>();
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(30_000), { alarms, prefs, sounds } = useStore();
  const existing = alarms.find(x => x.id === id);
  const [a, setA] = useState(() => existing ?? (fromDraft ? getDraft() : null) ?? blankAlarm()), [asking, setAsking] = useState(false), [saving, setSaving] = useState(false);
  const set = (p: Partial<typeof a>) => setA(x => ({ ...x, ...p })), options = (p: Partial<typeof a.options>) => setA(x => ({ ...x, options: { ...x.options, ...p } }));
  // Changing the time of a one-time alarm means its next occurrence, not the old date.
  const time = (p: { hour?: number; minute?: number }) => setA(x => { const n = { ...x, ...p }; return { ...n, onceDate: n.days.length ? null : onceDateFor(n.hour, n.minute, new Date()) }; });
  const shown = { ...a, enabled: true, options: { ...a.options, skipUntil: null }, onceDate: a.days.length ? null : a.onceDate ?? onceDateFor(a.hour, a.minute, now) };
  const at = nextOccurrence(shown, now);
  const missions = [a.challenge, ...a.options.more], lacking = missions.find(m => lacksTarget(m, prefs['device.photos'], prefs['device.codes'], prefs['device.qr'])), blocked = !!lacking;
  const paper = a.options.wallpaper?.image;
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/alarms'));
  const save = async () => { setSaving(true); try { await saveAlarm({ ...shown, label: a.label.trim() }); leave(); if (at) toast(t.ringsIn(countdown(at.getTime() - Date.now(), t))); } finally { setSaving(false); } };
  return (
    <Screen back title={existing ? t.editAlarm : t.newAlarm} right={existing && <Row style={{ gap: space.s }}><IconButton name="copy" label={t.duplicate} testID="duplicate-alarm" onPress={() => void duplicateAlarm(existing).then(leave)} /><IconButton name="trash" color={c.bad} label={t.delete} testID="delete-alarm" onPress={() => setAsking(true)} /></Row>}
      footer={<Button testID="save-alarm" title={lacking ? `${t.kinds[lacking.kind]}: ${t.noSaved}` : t.save} disabled={blocked || saving} onPress={() => void save()} />}>
      <Card style={{ alignItems: 'center' }}>
        <View style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Wheel testID="wheel-hour" label={t.hour} count={24} value={a.hour} onChange={hour => time({ hour })} format={prefs.clock24 ? undefined : n => `${n % 12 || 12}${n < 12 ? 'a' : 'p'}`} />
          <Ltr v="big">:</Ltr>
          <Wheel testID="wheel-minute" label={t.minute} count={60} value={a.minute} onChange={minute => time({ minute })} />
        </View>
        {at && <Txt v="small" color={c.cyan}>{`${repeatText(shown, t, now)} · ${countdown(at.getTime() - now.getTime(), t)}`}</Txt>}
      </Card>
      <Card>
        <Txt v="heading">{t.repeat}</Txt>
        <Row style={{ gap: 6 }}>{t.daysShort.map((d, i) => { const on = a.days.includes(i); return (
          <Touch key={i} testID={`day-${i}`} role="checkbox" selected={on} label={t.days[i]} onPress={() => set({ days: on ? a.days.filter(x => x !== i) : [...a.days, i].sort(), onceDate: null })} style={{ flex: 1, height: 46, borderRadius: radius.m, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.button : c.raised }}><Txt v="strong" color={on ? c.onAccent : c.dim}>{d}</Txt></Touch>); })}</Row>
        {!a.days.length && <Txt v="small" color={c.dim}>{t.onceHint}</Txt>}
        <Field label={t.label} placeholder={t.labelHint} value={a.label} maxLength={60} onChangeText={label => set({ label })} testID="alarm-label" />
      </Card>
      <Card><Txt v="heading">{t.missions}</Txt><MissionList first={a.challenge} more={a.options.more} onChange={(challenge, more) => setA(x => ({ ...x, challenge, options: { ...x.options, more } }))} /></Card>
      <Card testID="pre-card"><PrePicker value={a.options.pre} main={at} onChange={pre => options({ pre })} /></Card>
      <Card style={{ paddingVertical: space.xs, gap: 0 }}>
        <Fold first testID="fold-sound" icon="music" title={t.soundAndTouch} value={sounds.find(x => x.id === a.soundId)?.name ?? t.sounds[a.soundId] ?? ''}>
          <SoundPicker value={a.soundId} onChange={soundId => set({ soundId })} />
          <Setting title={t.gentle} hint={t.gentleHint}><Toggle label={t.gentle} value={a.gentle} onChange={gentle => set({ gentle })} /></Setting>
          {isAndroid && <Setting title={t.vibrate}><Toggle label={t.vibrate} value={a.vibrate} onChange={vibrate => set({ vibrate })} /></Setting>}
        </Fold>
        <Fold testID="fold-wallpaper" icon="photo" title={t.styleRow} value={paper ? t.wallpapers[paper as keyof typeof t.wallpapers] ?? t.ownPhoto : t.noWallpaper}><WallpaperPicker value={a.options.wallpaper} onChange={wallpaper => options({ wallpaper })} hour={a.hour} minute={a.minute} label={a.label} missions={missions} /></Fold>
        <Fold testID="fold-snooze" icon="moon" title={t.snoozeRow} value={a.snoozeMax ? `${t.times(a.snoozeMax)} · ${t.minutes(a.snoozeMinutes)}` : t.snoozeOff}>
          <Txt v="strong">{t.snoozeTimes}</Txt><Wrap>{[0, 1, 2, 3].map(n => <Chip key={n} title={n ? t.times(n) : t.snoozeOff} selected={a.snoozeMax === n} onPress={() => set({ snoozeMax: n })} />)}</Wrap>
          {a.snoozeMax > 0 && <><Txt v="strong">{t.snoozeLength}</Txt><Wrap>{[1, 3, 5, 9, 10, 15].map(n => <Chip key={n} title={t.minutes(n)} selected={a.snoozeMinutes === n} onPress={() => set({ snoozeMinutes: n })} />)}</Wrap></>}
        </Fold>
      </Card>
      <Card>
        <Setting title={t.follow} hint={t.followHint}><Toggle testID="follow-toggle" label={t.follow} value={!!a.options.follow} onChange={on => options({ follow: on ? { every: 5, times: 1 } : null })} /></Setting>
        {a.options.follow && <><Txt v="strong">{t.followEvery}</Txt><Wrap>{[3, 5, 10, 15].map(n => <Chip key={n} title={t.minutes(n)} selected={a.options.follow?.every === n} onPress={() => options({ follow: { times: a.options.follow?.times ?? 1, every: n } })} />)}</Wrap><Txt v="strong">{t.followTimes}</Txt><Wrap>{[1, 2, 3].map(n => <Chip key={n} title={t.times(n)} selected={a.options.follow?.times === n} onPress={() => options({ follow: { every: a.options.follow?.every ?? 5, times: n } })} />)}</Wrap></>}
      </Card>
      <Dialog visible={asking} title={t.deleteAlarmQ} confirm={t.delete} danger onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); void removeAlarm(a.id).then(() => { leave(); if (existing) toast(t.deletedNote, { title: t.undo, run: () => void saveAlarm(existing) }); }); }} />
    </Screen>
  );
}
