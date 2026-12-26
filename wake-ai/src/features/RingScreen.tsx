import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { xpForWake } from '../domain/gamify';
import type { ChallengeConfig } from '../domain/types';
import { wakeId, type Ring } from '../domain/ring';
import { Native } from '../services/native';
import { cancelFollowUps, finishRing, recordAttempt, snoozeRing, useStore } from '../services/store';
import { Icon } from '../ui/Icon';
import { Appear, buzz, Button, Ltr, Txt } from '../ui/kit';
import { clockAt, dateText } from '../ui/format';
import { space, useT, useTheme } from '../ui/theme';
import { useNow } from '../ui/useNow';
import { hush, say } from '../services/voice';
import { Paper } from '../ui/wallpapers';
import { MissionRunner } from './challenges';
import { RingFace } from './WallpaperPicker';
import { bagFor, Kept } from './challenges/kept';

/** Shown instead of the whole app while an alarm rings, so there is nothing to navigate away to. */
export function RingScreen({ ring }: { ring: Ring }) {
  const t = useT(), c = useTheme(), inset = useSafeAreaInsets(), now = useNow(1000), { alarms, prefs } = useStore();
  const alarm = alarms.find(a => a.id === ring.alarmId);
  const missions = [alarm?.challenge, ...(alarm?.options.more ?? [])].filter((m): m is ChallengeConfig => !!m && m.kind !== 'none'), paper = alarm?.options.wallpaper ?? null;
  const [bag] = useState(() => bagFor(`${wakeId(ring.alarmId, ring.scheduledAt)}#${ring.snoozes}`) as { playing?: boolean });
  const [playing, setPlaying] = useState(!!bag.playing);
  const sent = useRef(0), busy = useRef(false);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);
    const app = AppState.addEventListener('change', s => { if (s !== 'active') { sent.current = 0; void Native?.setLevel(1).catch(() => {}); } });
    return () => { back.remove(); app.remove(); };
  }, []);
  const active = useCallback((level = 0.12) => {
    const at = Date.now();
    if (level > 0 && level < 1 && at - sent.current < 4000) return;
    sent.current = level === 1 ? 0 : at;
    void Native?.setLevel(level).catch(() => {});
  }, []);
  const finish = async (r: Parameters<typeof finishRing>[0]) => { if (busy.current) return; busy.current = true; hush(); try { await finishRing(r); buzz(true); } finally { busy.current = false; } };
  const left = ring.snoozeMax - ring.snoozes;
  return (
    <View testID="ring-screen" style={{ flex: 1, backgroundColor: c.bg, direction: t.rtl ? 'rtl' : 'ltr' }}>
      <LinearGradient colors={[...c.glow]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {paper && !playing && <Paper w={paper} />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: inset.top + space.l, paddingBottom: inset.bottom + space.l, paddingHorizontal: space.xl, gap: space.l, maxWidth: 620, width: '100%', alignSelf: 'center' }}>
        {playing ? <>
          <Ltr v="heading" color={c.dim} style={{ textAlign: 'center' }}>{clockAt(now, prefs.clock24)}</Ltr>
          <Kept value={bag}><MissionRunner missions={missions} active={active} onGiveUp={(k, from) => void recordAttempt(k, from, 0, false)} onDone={r => void finish(r)} /></Kept>
        </> : <>
          <View style={{ flex: 1, justifyContent: 'center' }}><RingFace w={paper} time={clockAt(now, prefs.clock24)} date={dateText(now, t)} title={ring.label || (alarm?.options.temp === 'timer' ? t.timerDone : t.timeToWake)} missions={missions} /></View>
          {!missions.length ? <Button testID="ring-stop" title={t.stopAlarm} onPress={() => void finish([])} />
            : <Button testID="ring-start" title={t.startChallenge} onPress={() => { active(); bag.playing = true; setPlaying(true); }} />}
          {left > 0 && <Button testID="ring-snooze" kind="soft" title={t.snoozeFor(alarm?.snoozeMinutes ?? 5, left)} onPress={() => void snoozeRing()} />}
        </>}
      </ScrollView>
    </View>
  );
}

export function AwakeScreen({ ring, onClose }: { ring: Ring; onClose: () => void }) {
  const t = useT(), c = useTheme(), { wakes, unlocked, alarms, prefs } = useStore(), checks = alarms.filter(a => a.options.temp === 'follow').sort((a, b) => (a.options.exactAt ?? 0) - (b.options.exactAt ?? 0));
  // Said once: the time and the day, which is what a sleepy head asks first.
  useEffect(() => { const d = new Date(); void say(`${t.awake} ${t.nowIs(clockAt(d, prefs.clock24), dateText(d, t))}`); return hush; }, []);
  const w = wakes.find(x => x.id === wakeId(ring.alarmId, ring.scheduledAt));
  return (
    <View testID="awake-screen" style={{ flex: 1, backgroundColor: c.bg, padding: space.xl, justifyContent: 'center', gap: space.l, direction: t.rtl ? 'rtl' : 'ltr' }}>
      <LinearGradient colors={[...c.glow]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ alignItems: 'center', gap: space.m }}>
        <Appear pop><Icon name="check" size={88} color={c.good} /></Appear>
        <Txt v="title" center>{t.awake}</Txt>
        {w?.dismissedAt ? <Txt color={c.dim} center>{t.upAfter(Math.floor((w.dismissedAt - w.scheduledAt) / 60_000))}</Txt> : null}
        {w ? <Appear delay={120}><Ltr v="heading" color={c.cyan}>{t.xpGained(xpForWake(w))}</Ltr></Appear> : null}
        {unlocked.map(id => <Txt key={id} v="strong" color={c.warn} center>{`${t.unlocked}: ${t.achievements[id as keyof typeof t.achievements]?.[0] ?? id}`}</Txt>)}
      </View>
      {checks[0] && <View style={{ gap: space.s }}><Txt center color={c.dim}>{t.checksComing(checks.length, clockAt(checks[0].options.exactAt ?? 0, prefs.clock24))}</Txt><Button kind="soft" title={t.imUp} testID="cancel-checks" onPress={() => void cancelFollowUps()} /></View>}
      <Button title={t.done} onPress={onClose} testID="awake-close" />
    </View>
  );
}
