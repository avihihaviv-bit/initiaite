import { useState } from 'react';
import { View } from 'react-native';
import { spread, summarize, trend } from '../../domain/analytics';
import { achievements, levelFor, records, streak, totalXp } from '../../domain/gamify';
import { useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Card, Chip, Empty, Ltr, Progress, Row, Screen, Txt, Wrap } from '../../ui/kit';
import { clock, duration } from '../../ui/format';
import { space, useT, useTheme } from '../../ui/theme';

function Bars({ data, format, empty }: { data: { label: string; name: string; value: number | null }[]; format: (n: number) => string; empty: string }) {
  const c = useTheme(), max = Math.max(1, ...data.map(d => d.value ?? 0)), dense = data.length > 10;
  return (
    <View accessible accessibilityLabel={data.filter(d => d.value !== null).map(d => `${d.name}: ${format(d.value as number)}`).join(', ') || empty} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: dense ? 2 : 8, height: 140 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 140, gap: 4 }}>
          {!dense && <Ltr v="small" color={d.value === null ? c.faint : c.text} style={{ fontSize: 12 }}>{d.value === null ? '–' : format(d.value)}</Ltr>}
          <View style={{ width: '100%', maxWidth: 30, height: d.value === null ? 2 : Math.max(4, d.value / max * 88), borderRadius: 5, backgroundColor: d.value === null ? c.line : c.violet }} />
          <Txt v="small" color={c.dim} style={{ fontSize: 12 }}>{!dense || i % (data.length > 40 ? 15 : 7) === 0 ? d.label : ' '}</Txt>
        </View>
      ))}
    </View>
  );
}

export default function Analytics() {
  const t = useT(), c = useTheme(), { wakes, attempts, prefs } = useStore();
  const [days, setDays] = useState(7);
  const now = new Date(), s = summarize(wakes, attempts, days, now), st = streak(wakes), xp = totalXp(wakes, attempts), lv = levelFor(xp), change = trend(wakes, days, now), steady = spread(wakes, days, now), rec = records(wakes, attempts);
  const at = (m: number | null) => (m === null ? null : clock(Math.floor(m / 60), Math.floor(m) % 60, prefs.clock24));
  const Stat = ({ label, value }: { label: string; value: string | null }) => <Card style={{ flex: 1 }}>{value === null ? <Txt v="small" color={c.faint}>{t.noData}</Txt> : <Txt v="title">{value}</Txt>}<Txt v="small" color={c.dim}>{label}</Txt></Card>;
  return (
    <Screen title={t.tabs.analytics}>
      <Wrap>{[7, 30, 90].map(n => <Chip key={n} title={t.range[n] ?? ''} selected={days === n} onPress={() => setDays(n)} />)}</Wrap>
      {!wakes.length && <Card><Empty icon="chart" title={t.noData} body={t.insightsEmpty} /></Card>}
      {wakes.length > 0 && <>
        {s.alarms > 0 && s.onTimePct !== null && <Card testID="summary"><Row><Icon name="spark" color={c.violet} /><Txt v="heading">{t.summaryTitle}</Txt></Row><Txt>{t.summary(s.alarms, s.onTimePct, change, steady)}</Txt></Card>}
        <Card>
          <Row><View style={{ flex: 1 }}><Txt v="small" color={c.dim}>{t.alarmAt}</Txt><Ltr start v="big">{at(s.avgAlarmMinutes) ?? '–'}</Ltr></View><View style={{ flex: 1 }}><Txt v="small" color={c.dim}>{t.upAt}</Txt><Ltr start v="big" color={c.cyan}>{at(s.avgUpMinutes) ?? '–'}</Ltr></View></Row>
          <Txt v="small" color={c.dim}>{t.upNote}</Txt>
        </Card>
        <Row style={{ alignItems: 'stretch' }}><Stat label={t.onTime} value={s.onTimePct === null ? null : `${s.onTimePct}%`} /><Stat label={t.snoozes} value={s.alarms ? String(s.snoozes) : null} /></Row>
        <Row style={{ alignItems: 'stretch' }}><Stat label={t.trend} value={change === null ? null : Math.abs(change) < 3 ? t.same : change > 0 ? t.better(change) : t.worse(-change)} /><Stat label={t.consistencyNote} value={steady === null ? null : t.consistencyValue(steady)} /></Row>
        <Card><Txt v="heading">{t.delayChart}</Txt><Bars empty={t.noData} format={n => String(Math.round(n))} data={s.byDay.map(d => ({ label: days === 7 ? t.daysShort[d.date.getDay()] ?? '' : String(d.date.getDate()), name: d.date.toLocaleDateString(t.locale), value: d.delayMin }))} /></Card>
        <Card><Txt v="heading">{t.weekdayChart}</Txt><Bars empty={t.noData} format={n => `${n}%`} data={s.byWeekday.map(d => ({ label: t.daysShort[d.day] ?? '', name: t.days[d.day] ?? '', value: d.onTimePct }))} /><Txt v="small" color={c.dim}>{t.onTimeNote}</Txt></Card>
      </>}
      <Row style={{ alignItems: 'stretch' }}><Stat label={t.avgChallenge} value={s.avgChallengeMs === null ? null : duration(s.avgChallengeMs, t)} /><Stat label={t.success} value={s.successPct === null ? null : `${s.successPct}%`} /></Row>
      <Card><Row><Icon name="flame" color={c.warn} /><Txt v="heading" style={{ flex: 1 }}>{t.daysCount(st.current)}</Txt><Txt v="small" color={c.dim}>{t.bestStreak(st.best)}</Txt></Row><Txt v="small" color={c.dim}>{t.streakLabel}</Txt></Card>
      <Card><Row><Txt v="heading" style={{ flex: 1 }}>{t.level(lv.level)}</Txt><Txt v="small" color={c.dim}>{t.xpTotal(xp)}</Txt></Row><Progress value={lv.pct / 100} /></Card>
      {(rec.fastestMs !== null || rec.byKind.length > 0) && <Card testID="records"><Txt v="heading">{t.records}</Txt>
        {([[t.fastest, rec.fastestMs === null ? null : duration(rec.fastestMs, t)], [t.earliest, at(rec.earliestMinute)], [t.longest, t.daysCount(rec.bestStreak)], ...rec.byKind.slice(0, 5).map(([k, ms]) => [t.kinds[k], duration(ms, t)])] as [string, string | null][]).filter(x => x[1]).map(([k, v]) => <Row key={k}><Txt style={{ flex: 1 }} color={c.dim}>{k}</Txt><Txt v="strong">{v}</Txt></Row>)}</Card>}
      <Txt v="heading">{t.achievementsTitle}</Txt>
      <Card style={{ gap: space.l }}>{achievements(wakes, attempts).map(a => { const [title, hint] = t.achievements[a.id as keyof typeof t.achievements]; return (
        <Row key={a.id}><Icon name={a.done ? 'check' : 'spark'} color={a.done ? c.good : c.faint} /><View style={{ flex: 1, gap: 4 }}><Txt v="strong" color={a.done ? c.text : c.dim}>{title}</Txt><Txt v="small" color={c.dim}>{hint}</Txt>{!a.done && <Progress value={a.value / a.target} />}</View><Ltr v="small" color={c.dim}>{`${a.value}/${a.target}`}</Ltr></Row>); })}</Card>
      <Txt v="small" color={c.dim}>{t.measured}</Txt>
      <Txt v="small" color={c.faint}>{t.healthNote}</Txt>
    </Screen>
  );
}
