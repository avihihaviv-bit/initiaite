import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { isOnTime, levelFor, streak, totalXp, weeklyGoals } from '../../domain/gamify';
import { soonest } from '../../domain/schedule';
import type { WakeRecord } from '../../domain/types';
import { RewardCard } from '../../features/RewardCard';
import { useReliability } from '../../services/reliability';
import { amount } from '../../services/drafts';
import { cancelFollowUps, cancelSnooze, saveAlarm, stopGentle, useStore } from '../../services/store';
import { activeUntil } from '../../domain/focus';
import { Icon, type IconName } from '../../ui/Icon';
import { Button, Card, IconButton, Ltr, Progress, Row, Screen, Toggle, Touch, Txt } from '../../ui/kit';
import { clock, clockAt, countdown, dateText } from '../../ui/format';
import type { Strings } from '../../i18n';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { useNow } from '../../ui/useNow';

export const wakeStatus = (w: WakeRecord, t: Strings) =>
  w.outcome === 'completed' && w.dismissedAt ? t.upAfter(Math.floor((w.dismissedAt - w.scheduledAt) / 60_000)) : w.outcome === 'skipped' ? t.skipped : w.rangAt === null ? t.unconfirmed : t.missed;

export default function Home() {
  const t = useT(), c = useTheme(), router = useRouter(), now = useNow(60_000), { alarms, wakes, attempts, prefs, snoozed, gentle } = useStore();
  const { value: health } = useReliability();
  const list = alarms.filter(a => !a.options.temp), checks = alarms.filter(a => a.options.temp === 'follow'), next = soonest(list, now), blocking = Math.max(0, ...prefs['device.focus'].map(f => activeUntil(f, now) ?? 0)), last = wakes[wakes.length - 1], s = streak(wakes), lv = levelFor(totalXp(wakes, attempts));
  const h = now.getHours(), hello = h < 5 ? t.greeting.night : h < 12 ? t.greeting.morning : h < 18 ? t.greeting.day : t.greeting.evening;
  return (
    <Screen right={<IconButton name="gear" label={t.settings} testID="open-settings" onPress={() => router.push('/settings')} />} title={prefs.name ? `${hello}, ${prefs.name}` : hello}>
      <Row style={{ gap: space.s }}><Ltr v="strong" testID="home-clock">{clockAt(now, prefs.clock24)}</Ltr><Txt color={c.dim}>{dateText(now, t)}</Txt></Row>

      {health && !health.ok && <Card onPress={() => router.push('/reliability')} label={t.needsAttention} testID="reliability-warning" style={{ borderWidth: 1, borderColor: c.warn }}><Row><Icon name="warning" color={c.warn} /><View style={{ flex: 1 }}><Txt v="strong">{t.needsAttention}</Txt><Txt v="small" color={c.dim}>{t.needsAttentionHint}</Txt></View></Row></Card>}
      {snoozed && <Card><Row><Txt v="strong" style={{ flex: 1 }}>{t.snoozedUntil(clockAt(snoozed.until, prefs.clock24))}</Txt><Button kind="soft" title={t.cancelSnooze} onPress={() => void cancelSnooze()} /></Row></Card>}

      {gentle && <Card testID="gentle-card" style={{ borderWidth: 1, borderColor: c.cyan }}><Row><Icon name="music" color={c.cyan} /><View style={{ flex: 1 }}><Txt v="strong">{t.gentleNow}</Txt><Txt v="small" color={c.dim}>{t.gentleMain(clockAt(gentle.mainAt, prefs.clock24))}</Txt></View></Row><Button title={t.upAlready} testID="gentle-up" onPress={() => void stopGentle(true)} /><Button kind="soft" title={t.stopMusic} testID="gentle-stop" onPress={() => void stopGentle(false)} /></Card>}
      {checks.length > 0 && <Card><Txt v="strong">{t.checksComing(checks.length, clockAt(Math.min(...checks.map(a => a.options.exactAt ?? 0)), prefs.clock24))}</Txt><Button kind="soft" title={t.imUp} testID="cancel-checks" onPress={() => void cancelFollowUps()} /></Card>}

      <Card style={{ padding: space.xl, gap: space.m }} testID="next-alarm">
        {next ? <>
          <Row><Txt v="small" color={c.dim} style={{ flex: 1 }}>{next.alarm.label || t.nextAlarm}</Txt><Toggle testID="home-toggle" label={t.turnOff} value onChange={() => void saveAlarm({ ...next.alarm, enabled: false })} /></Row>
          <Touch testID="next-edit" label={`${t.edit} ${clock(next.alarm.hour, next.alarm.minute, prefs.clock24)}`} onPress={() => router.push(`/alarm/${next.alarm.id}`)}><View style={{ gap: space.m }}>
            <Ltr start v="hero">{clock(next.alarm.hour, next.alarm.minute, prefs.clock24)}</Ltr>
            <Txt v="strong" color={c.cyan} testID="countdown">{countdown(next.at.getTime() - now.getTime(), t)}</Txt>
            <Row style={{ gap: space.s }}><Icon name={next.alarm.challenge.kind} size={20} color={c.violet} /><Txt v="small" color={c.dim} style={{ flex: 1 }}>{`${t.wakeWith}: ${[next.alarm.challenge, ...next.alarm.options.more].map(m => amount(m, t)).join(' + ')}`}</Txt><Icon name={t.rtl ? 'backward' : 'forward'} size={18} color={c.faint} /></Row>
          </View></Touch>
        </> : <><Txt v="heading">{t.noNext}</Txt><Txt color={c.dim}>{t.noNextHint}</Txt>{list[0] && <Button kind="soft" testID="home-toggle" title={`${t.turnOn} ${clock(list[0].hour, list[0].minute, prefs.clock24)}`} onPress={() => list[0] && void saveAlarm({ ...list[0], enabled: true })} />}</>}
      </Card>
      <Row><Button icon="mic" title={t.byVoice} testID="voice-alarm" style={{ minWidth: 130 }} kind="soft" onPress={() => router.push('/voice')} /><View style={{ flex: 1 }}><Button icon="plus" title={t.newAlarm} testID="new-alarm" onPress={() => router.push('/alarm/new')} /></View></Row>
      <Row style={{ alignItems: 'stretch' }}>{([['clock', 'timer', t.clockTools], ['focus', 'lock', blocking ? t.focusActive(clockAt(blocking, prefs.clock24)) : t.focus], ['sounds', 'music', t.sound], ['wallpapers', 'photo', t.wallpaper]] as [string, IconName, string][]).map(([path, icon, name]) => (
        <Touch key={path} label={name} testID={`open-${path}`} onPress={() => router.push(`/${path}` as '/focus')} style={{ flex: 1, minHeight: 84, borderRadius: radius.m, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', gap: 6, padding: space.s }}><Icon name={icon} color={path === 'focus' && blocking ? c.good : c.cyan} /><Txt v="small" center style={{ fontSize: 12, lineHeight: 16 }}>{name}</Txt></Touch>))}</Row>

      <Row style={{ alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }}><Icon name="flame" color={s.current ? c.warn : c.faint} /><Txt v="title">{t.daysCount(s.current)}</Txt><Txt v="small" color={c.dim}>{t.streakLabel}</Txt></Card>
        <Card style={{ flex: 1 }} onPress={() => router.push('/history')} label={t.history}><Icon name="history" color={last && isOnTime(last) ? c.good : c.faint} />{last ? <><Ltr start v="title">{clockAt(last.scheduledAt, prefs.clock24)}</Ltr><Txt v="small" color={c.dim}>{wakeStatus(last, t)}</Txt></> : <Txt v="small" color={c.dim}>{t.noWakes}</Txt>}</Card>
      </Row>
      <RewardCard streak={s.current} />
      <Card>
        <Row><Txt v="heading" style={{ flex: 1 }}>{t.weeklyGoals}</Txt><Txt v="small" color={c.dim}>{t.level(lv.level)}</Txt></Row>
        <Progress value={lv.pct / 100} /><Ltr start v="small" color={c.dim}>{t.xpOf(lv.into, lv.need)}</Ltr>
        {weeklyGoals(wakes, attempts, now).map(g => <Row key={g.id} style={{ minHeight: 32 }}><Icon name="check" size={18} color={g.done ? c.good : c.faint} /><Txt v="small" style={{ flex: 1 }}>{t.goals[g.id]}</Txt><Ltr v="small" color={c.dim}>{`${g.value}/${g.target}`}</Ltr></Row>)}
      </Card>
    </Screen>
  );
}
