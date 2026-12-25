import { View } from 'react-native';
import { isOnTime } from '../domain/gamify';
import { useStore } from '../services/store';
import { Card, Empty, Ltr, Row, Screen, Txt } from '../ui/kit';
import { clockAt, dateText } from '../ui/format';
import { useT, useTheme } from '../ui/theme';
import { wakeStatus } from './(tabs)';

export default function History() {
  const t = useT(), c = useTheme(), { wakes, prefs } = useStore();
  return (
    <Screen back title={t.history}>
      {!wakes.length && <Empty icon="history" title={t.history} body={t.noHistory} />}
      {[...wakes].reverse().slice(0, 200).map(w => (
        <Card key={w.id}><Row><View style={{ flex: 1 }}><Txt v="strong">{w.label || dateText(new Date(w.scheduledAt), t)}</Txt><Txt v="small" color={c.dim}>{`${dateText(new Date(w.scheduledAt), t, { day: 'numeric', month: 'short' })} · ${wakeStatus(w, t)}${w.snoozes ? ` · ${t.snoozes}: ${w.snoozes}` : ''}`}</Txt></View><Ltr v="heading" color={isOnTime(w) ? c.good : c.text}>{clockAt(w.scheduledAt, prefs.clock24)}</Ltr></Row></Card>
      ))}
    </Screen>
  );
}
