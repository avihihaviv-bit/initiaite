import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { nextOccurrence, onceDateFor } from '../../domain/schedule';
import { ChallengePicker } from '../../features/ChallengePicker';
import { SoundPicker } from '../../features/SoundPicker';
import { isAndroid } from '../../services/native';
import { blankAlarm, removeAlarm, saveAlarm, useStore } from '../../services/store';
import { Button, Card, Chip, Dialog, Field, IconButton, Ltr, Row, Screen, Setting, tap, Toggle, Touch, Txt, Wrap } from '../../ui/kit';
import { countdown, repeatText } from '../../ui/format';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';
import { Wheel } from '../../ui/Wheel';

export default function EditAlarm() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(30_000), { alarms, prefs } = useStore();
  const existing = alarms.find(x => x.id === id);
  const [a, setA] = useState(() => existing ?? blankAlarm()), [asking, setAsking] = useState(false), [saving, setSaving] = useState(false);
  const set = (p: Partial<typeof a>) => setA(x => ({ ...x, ...p }));
  // Changing the time of a one-time alarm means its next occurrence, not the old date.
  const time = (p: { hour?: number; minute?: number }) => setA(x => { const n = { ...x, ...p }; return { ...n, onceDate: n.days.length ? null : onceDateFor(n.hour, n.minute, new Date()) }; });
  const shown = { ...a, enabled: true, onceDate: a.days.length ? null : a.onceDate ?? onceDateFor(a.hour, a.minute, now) };
  const at = nextOccurrence(shown, now);
  const blocked = a.challenge.kind === 'qr' && !prefs['device.qr'];
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/alarms'));
  const save = async () => { setSaving(true); try { await saveAlarm({ ...a, label: a.label.trim(), enabled: true }); leave(); } finally { setSaving(false); } };
  return (
    <Screen back title={existing ? t.editAlarm : t.newAlarm} right={existing && <IconButton name="trash" color={c.bad} label={t.delete} testID="delete-alarm" onPress={() => setAsking(true)} />}
      footer={<Button testID="save-alarm" title={blocked ? t.qrMissing : t.save} disabled={blocked || saving} onPress={() => void save()} />}>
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
      <Card><Txt v="heading">{t.challenge}</Txt><ChallengePicker value={a.challenge} onChange={challenge => set({ challenge })} /></Card>
      <Card>
        <Txt v="heading">{t.sound}</Txt><SoundPicker value={a.soundId} onChange={soundId => set({ soundId })} />
        <Setting title={t.gentle} hint={t.gentleHint}><Toggle label={t.gentle} value={a.gentle} onChange={gentle => set({ gentle })} /></Setting>
        {isAndroid && <Setting title={t.vibrate}><Toggle label={t.vibrate} value={a.vibrate} onChange={vibrate => set({ vibrate })} /></Setting>}
      </Card>
      <Card>
        <Txt v="heading">{t.snoozeTimes}</Txt><Wrap>{[0, 1, 2, 3].map(n => <Chip key={n} title={n ? t.times(n) : t.snoozeOff} selected={a.snoozeMax === n} onPress={() => set({ snoozeMax: n })} />)}</Wrap>
        {a.snoozeMax > 0 && <><Txt v="strong">{t.snoozeLength}</Txt><Wrap>{[3, 5, 10, 15].map(n => <Chip key={n} title={t.minutes(n)} selected={a.snoozeMinutes === n} onPress={() => { tap(); set({ snoozeMinutes: n }); }} />)}</Wrap></>}
      </Card>
      <Dialog visible={asking} title={t.deleteAlarmQ} confirm={t.delete} danger onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); void removeAlarm(a.id).then(leave); }} />
    </Screen>
  );
}
