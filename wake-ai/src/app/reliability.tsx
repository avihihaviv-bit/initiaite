import { View } from 'react-native';
import { Native } from '../services/native';
import { useReliability } from '../services/reliability';
import { requestAlarmPermission } from '../services/store';
import { Icon } from '../ui/Icon';
import { Button, Card, Row, Screen, Txt } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

export function ReliabilityList() {
  const t = useT(), c = useTheme(), { value, refresh } = useReliability();
  if (!value) return <Txt color={c.dim}>{t.webPreview}</Txt>;
  const fix = async (which: string) => {
    await requestAlarmPermission().catch(() => {});
    const again = await Native?.getReliability();
    if (which === 'notifications' && again?.notifications) return refresh();
    if (which === 'app' && (again?.alarmKit === 'granted' || (again?.alarmKit === 'unsupported' && again?.notifications))) return refresh();
    await Native?.openSettings(which);
  };
  return (
    <Card style={{ gap: space.l }}>
      <Row><Icon name={value.ok ? 'shield' : 'warning'} size={30} color={value.ok ? c.good : c.warn} /><View style={{ flex: 1 }}><Txt v="heading" testID="reliability-status">{value.ok ? t.reliable : t.notReliable}</Txt><Txt v="small" color={c.dim}>{t.scheduledCount(value.scheduled)}</Txt></View></Row>
      {value.checks.map(k => { const [title, hint] = t.checks[k.id] ?? t.webChecks[k.id] ?? [k.id, '']; return (
        <Row key={k.id}><Icon name={k.ok ? 'check' : k.critical ? 'warning' : 'spark'} color={k.ok ? c.good : k.critical ? c.warn : c.dim} /><View style={{ flex: 1 }}><Txt v="strong">{title}</Txt>{!k.ok && <Txt v="small" color={c.dim}>{hint}</Txt>}</View>{!k.ok && k.settings !== 'awake' && <Button kind="soft" title={t.fix} onPress={() => void fix(k.settings)} />}</Row>); })}
    </Card>
  );
}
export default function ReliabilityScreen() {
  const t = useT(), c = useTheme(), { value } = useReliability();
  const limits = value?.engine === 'web' ? t.limitsWeb : value?.engine === 'alarmkit' ? t.limitsAlarmKit : value?.engine === 'notifications' ? t.limitsNotifications : t.limitsAndroid;
  return <Screen back title={t.reliability}><Txt color={c.dim}>{t.reliabilityIntro}</Txt><ReliabilityList />{value?.engine === 'web' && <Txt color={c.warn}>{t.nightWarning}</Txt>}{value && <Card><Txt v="heading">{t.limitsTitle}</Txt>{limits.map(l => <Txt key={l} v="small" color={c.dim}>{l}</Txt>)}</Card>}</Screen>;
}
