import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { isOnTime, levelFor, streak, totalXp, weeklyGoals } from '../../domain/gamify';
import { soonest } from '../../domain/schedule';
import type { WakeRecord } from '../../domain/types';
import { useReliability } from '../../services/reliability';
import { cancelSnooze, saveAlarm, useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, Card, IconButton, Ltr, Progress, Row, Screen, Txt } from '../../ui/kit';
import { clock, clockAt, countdown, dateText } from '../../ui/format';
import type { Strings } from '../../i18n';
import { space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';

export const wakeStatus = (w: WakeRecord, t: Strings) =>
  w.outcome === 'completed' && w.dismissedAt ? t.upAfter(Math.floor((w.dismissedAt - w.scheduledAt) / 60_000)) : w.outcome === 'skipped' ? t.skipped : w.rangAt === null ? t.unconfirmed : t.missed;

export default function Home() {
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(60_000), { alarms, wakes, attempts, prefs, snoozed } = useStore();
  const { value: health } = useReliability();
  const next = soonest(alarms, now), last = wakes[wakes.length - 1], s = streak(wakes), lv = levelFor(totalXp(wakes, attempts));
  const h = now.getHours(), hello = h < 5 ? t.greeting.night : h < 12 ? t.greeting.morning : h < 18 ? t.greeting.day : t.greeting.evening;
  return (
    <Screen glow right={<IconButton name="gear" label={t.settings} testID="open-settings" onPress={() => router.push('/settings')} />} title={prefs.name ? `${hello}, ${prefs.name}` : hello}>
      <View style={{ alignItems: 'center', paddingVertical: space.l }}>
        <Ltr v="hero" testID="home-clock">{clockAt(now, prefs.clock24)}</Ltr>
        <Txt color={c.dim}>{dateText(now, t)}</Txt>
      </View>

      {health && !health.ok && <Card onPress={() => router.push('/reliability')} label={t.needsAttention} testID="reliability-warning" style={{ borderWidth: 1, borderColor: c.warn }}><Row><Icon name="warning" color={c.warn} /><View style={{ flex: 1 }}><Txt v="strong">{t.needsAttention}</Txt><Txt v="small" color={c.dim}>{t.needsAttentionHint}</Txt></View></Row></Card>}
      {snoozed && <Card><Row><Txt v="strong" style={{ flex: 1 }}>{t.snoozedUntil(clockAt(snoozed.until, prefs.clock24))}</Txt><Button kind="soft" title={t.cancelSnooze} onPress={() => void cancelSnooze()} /></Row></Card>}

      <Card style={{ padding: space.xl, gap: space.m }} testID="next-alarm">
        {next ? <>
          <Row><Txt v="small" color={c.dim} style={{ flex: 1 }}>{next.alarm.label || t.nextAlarm}</Txt><Txt v="small" color={c.cyan} testID="countdown">{countdown(next.at.getTime() - now.getTime(), t)}</Txt></Row>
          <Ltr start v="hero" style={{ fontSize: 64, lineHeight: 72 }}>{clock(next.alarm.hour, next.alarm.minute, prefs.clock24)}</Ltr>
          <Row style={{ gap: space.s }}><Icon name={next.alarm.challenge.kind} size={20} color={c.violet} /><Txt v="small" color={c.dim}>{`${t.wakeWith}: ${next.alarm.challenge.spec?.title ?? t.kinds[next.alarm.challenge.kind]}`}</Txt></Row>
          <Row style={{ marginTop: space.s }}><Button kind="soft" title={t.turnOff} style={{ flex: 1 }} testID="home-toggle" onPress={() => void saveAlarm({ ...next.alarm, enabled: false })} /><Button title={t.edit} style={{ flex: 1 }} onPress={() => router.push(`/alarm/${next.alarm.id}`)} /></Row>
        </> : <><Txt v="heading">{t.noNext}</Txt><Txt color={c.dim}>{t.noNextHint}</Txt>{alarms[0] && <Button kind="soft" testID="home-toggle" title={`${t.turnOn} ${clock(alarms[0].hour, alarms[0].minute, prefs.clock24)}`} onPress={() => alarms[0] && void saveAlarm({ ...alarms[0], enabled: true })} />}</>}
      </Card>
      <Button icon="plus" title={t.newAlarm} testID="new-alarm" onPress={() => router.push('/alarm/new')} />

      <Row style={{ alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }}><Icon name="flame" color={s.current ? c.warn : c.faint} /><Txt v="title">{t.daysCount(s.current)}</Txt><Txt v="small" color={c.dim}>{t.streakLabel}</Txt></Card>
        <Card style={{ flex: 1 }} onPress={() => router.push('/history')} label={t.history}><Icon name="history" color={last && isOnTime(last) ? c.good : c.faint} />{last ? <><Ltr start v="title">{clockAt(last.scheduledAt, prefs.clock24)}</Ltr><Txt v="small" color={c.dim}>{wakeStatus(last, t)}</Txt></> : <Txt v="small" color={c.dim}>{t.noWakes}</Txt>}</Card>
      </Row>
      <Card>
        <Row><Txt v="heading" style={{ flex: 1 }}>{t.weeklyGoals}</Txt><Txt v="small" color={c.dim}>{t.level(lv.level)}</Txt></Row>
        <Progress value={lv.pct / 100} /><Ltr start v="small" color={c.dim}>{t.xpOf(lv.into, lv.need)}</Ltr>
        {weeklyGoals(wakes, attempts, now).map(g => <Row key={g.id} style={{ minHeight: 32 }}><Icon name="check" size={18} color={g.done ? c.good : c.faint} /><Txt v="small" style={{ flex: 1 }}>{t.goals[g.id]}</Txt><Ltr v="small" color={c.dim}>{`${g.value}/${g.target}`}</Ltr></Row>)}
      </Card>
    </Screen>
  );
}
