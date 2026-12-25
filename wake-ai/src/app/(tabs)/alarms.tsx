import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { nextOccurrence } from '../../domain/schedule';
import { duplicateAlarm, saveAlarm, useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, Card, Empty, IconButton, Ltr, Row, Screen, Toggle, Touch, Txt } from '../../ui/kit';
import { clock, countdown, repeatText } from '../../ui/format';
import { space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';

export default function Alarms() {
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(60_000), { alarms, prefs } = useStore();
  return (
    <Screen title={t.tabs.alarms} right={<Row style={{ gap: space.s }}><IconButton name="history" label={t.history} onPress={() => router.push('/history')} /><IconButton name="plus" filled label={t.newAlarm} testID="add-alarm" onPress={() => router.push('/alarm/new')} /></Row>}>
      {!alarms.length && <Empty icon="alarm" title={t.noAlarms} body={t.noAlarmsHint}><Button title={t.newAlarm} onPress={() => router.push('/alarm/new')} /></Empty>}
      {alarms.map(a => {
        const at = nextOccurrence(a, now), time = clock(a.hour, a.minute, prefs.clock24);
        return (
          <Card key={a.id} testID="alarm-card">
            <Row>
              <Touch style={{ flex: 1 }} label={`${t.edit} ${time} ${a.label}`} onPress={() => router.push(`/alarm/${a.id}`)}>
                <View style={{ opacity: a.enabled ? 1 : 0.55, alignItems: 'flex-start' }}><Ltr v="big">{time}</Ltr>{a.label ? <Txt v="strong">{a.label}</Txt> : null}<Txt v="small" color={c.dim}>{repeatText(a, t, now)}</Txt></View>
              </Touch>
              <Toggle testID="alarm-toggle" label={`${time} ${a.label}`} value={a.enabled} onChange={enabled => void saveAlarm({ ...a, enabled })} />
            </Row>
            <Row style={{ gap: space.s }}><Icon name={a.challenge.kind} size={18} color={c.violet} /><Txt v="small" color={c.dim} style={{ flex: 1 }}>{`${a.challenge.spec?.title ?? t.kinds[a.challenge.kind]}${at ? ` · ${countdown(at.getTime() - now.getTime(), t)}` : ''}`}</Txt>
              <IconButton name="copy" label={`${t.duplicate} ${time}`} onPress={() => void duplicateAlarm(a)} /></Row>
          </Card>
        );
      })}
    </Screen>
  );
}
