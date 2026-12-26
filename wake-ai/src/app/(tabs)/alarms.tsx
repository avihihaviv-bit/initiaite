import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { nextOccurrence, onceDateFor, skipping } from '../../domain/schedule';
import { amount } from '../../services/drafts';
import { pauseAll, removeAlarm, saveAlarm, skipNext, unskip, useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, Card, Chip, Empty, Wrap, IconButton, Ltr, Row, Screen, Toggle, Touch, Txt } from '../../ui/kit';
import { clock, clockAt, countdown, dateText, repeatText } from '../../ui/format';
import { toast } from '../../ui/Toast';
import { space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';

export default function Alarms() {
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(60_000), { alarms, prefs } = useStore();
  const list = alarms.filter(a => !a.options.temp), temps = alarms.filter(a => a.options.temp), repeating = list.filter(a => a.enabled && a.days.length), paused = repeating.length > 0 && repeating.every(a => skipping(a, now)) ? repeating.reduce((m, a) => Math.max(m, a.options.skipUntil ?? 0), 0) : 0;
  const pause = (days: number) => void pauseAll(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59).getTime());
  return (
    <Screen title={t.tabs.alarms} right={<Row style={{ gap: space.s }}><IconButton name="history" label={t.history} onPress={() => router.push('/history')} /><IconButton name="mic" label={t.voiceTitle} testID="voice-alarm" onPress={() => router.push('/voice')} /><IconButton name="plus" filled label={t.newAlarm} testID="add-alarm" onPress={() => router.push('/alarm/new')} /></Row>}>
      {!list.length && <Empty icon="alarm" title={t.noAlarms} body={t.noAlarmsHint}><Button title={t.newAlarm} onPress={() => router.push('/alarm/new')} /></Empty>}
      {temps.map(a => <Card key={a.id} testID="temp-card"><Row><Icon name={a.options.temp === 'follow' ? 'eye' : 'timer'} color={c.cyan} /><View style={{ flex: 1 }}><Txt v="strong">{a.label || t.tools.timer}</Txt><Txt v="small" color={c.dim}>{clockAt(a.options.exactAt ?? 0, prefs.clock24)}</Txt></View><IconButton name="trash" color={c.bad} label={t.delete} onPress={() => void removeAlarm(a.id)} /></Row></Card>)}
      {list.map(a => {
        const at = nextOccurrence(a, now), time = clock(a.hour, a.minute, prefs.clock24);
        return (
          <Card key={a.id} testID="alarm-card">
            <Row>
              <Touch style={{ flex: 1 }} label={`${t.edit} ${time} ${a.label}`} onPress={() => router.push(`/alarm/${a.id}`)}>
                <View style={{ opacity: a.enabled ? 1 : 0.55, alignItems: 'flex-start' }}><Ltr v="big">{time}</Ltr>{a.label ? <Txt v="strong">{a.label}</Txt> : null}<Txt v="small" color={c.dim}>{repeatText(a, t, now)}</Txt></View>
              </Touch>
              <Toggle testID="alarm-toggle" label={`${time} ${a.label}`} value={a.enabled} onChange={enabled => void saveAlarm({ ...a, enabled }).then(() => { const next = enabled && nextOccurrence({ ...a, enabled, onceDate: a.days.length ? null : onceDateFor(a.hour, a.minute, new Date()) }, new Date()); if (next) toast(t.ringsIn(countdown(next.getTime() - Date.now(), t))); })} />
            </Row>
            <Row style={{ gap: space.s }}><Icon name={a.challenge.kind} size={18} color={c.violet} /><Txt v="small" color={c.dim} style={{ flex: 1 }}>{`${[a.challenge, ...a.options.more].map(m => amount(m, t)).join(' + ')}${at ? ` · ${countdown(at.getTime() - now.getTime(), t)}` : ''}`}</Txt></Row>
            {(a.options.pre || a.options.follow) && <Txt v="small" color={c.dim}>{[a.options.pre && t.preLine(a.options.pre.minutes), a.options.follow && t.followLine(a.options.follow.times, a.options.follow.every)].filter(Boolean).join(' · ')}</Txt>}
            {a.enabled && a.days.length > 0 && !paused && (skipping(a, now) && at ? <Row><Txt v="small" color={c.warn} style={{ flex: 1 }}>{t.skippedUntil(dateText(at, t))}</Txt><Chip role="button" title={t.unskip} onPress={() => void unskip(a)} /></Row> : <Wrap><Chip role="button" title={t.skipOnce} testID="skip-next" onPress={() => void skipNext(a)} /></Wrap>)}
          </Card>
        );
      })}
      {repeating.length > 0 && <Card><Txt v="strong">{paused ? t.holidayOn(dateText(new Date(paused), t)) : t.holiday}</Txt><Txt v="small" color={c.dim}>{t.holidayHint}</Txt>{paused ? <Button kind="soft" title={t.holidayEnd} onPress={() => void pauseAll(null)} /> : <Wrap>{[1, 3, 7, 14].map(n => <Chip key={n} role="button" title={t.forDays(n)} onPress={() => pause(n - 1)} />)}</Wrap>}</Card>}
    </Screen>
  );
}
