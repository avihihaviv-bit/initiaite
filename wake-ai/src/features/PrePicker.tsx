import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_PRE, isBundled } from '../domain/options';
import { preTimes, preVolume } from '../domain/schedule';
import type { PreAlarm } from '../domain/types';
import { isAndroid, isWeb, Native } from '../services/native';
import { useStore } from '../services/store';
import { clockAt } from '../ui/format';
import { Button, Chip, Setting, Toggle, Txt, Wrap } from '../ui/kit';
import { radius, space, useT, useTheme } from '../ui/theme';
import { SoundPicker } from './SoundPicker';

const TRY_MS = 20_000, LEVELS = [0.04, 0.08, 0.25];
/** Gentle music before the alarm. `main` is when the alarm itself will ring. */
export function PrePicker({ value, onChange, main }: { value: PreAlarm | null; onChange: (p: PreAlarm | null) => void; main: Date | null }) {
  const t = useT(), c = useTheme(), { sounds, prefs } = useStore();
  const [trying, setTrying] = useState(0), timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stop = () => { clearInterval(timer.current); setTrying(0); void Native?.stopPreview().catch(() => {}); };
  useEffect(() => () => { clearInterval(timer.current); void Native?.stopPreview().catch(() => {}); }, []);
  const p = value ?? DEFAULT_PRE, set = (x: Partial<PreAlarm>) => { stop(); onChange({ ...p, ...x }); };
  const listen = async () => {
    const from = Date.now(), own = sounds.find(s => s.id === p.soundId);
    await Native?.preview(isBundled(p.soundId) ? p.soundId : own?.uri ?? 'dawn').catch(() => {});
    const step = () => { const now = Date.now(); if (now - from > TRY_MS) return stop(); void Native?.previewLevel(preVolume(p.from, from, from + TRY_MS, now)).catch(() => {}); setTrying((now - from) / TRY_MS); };
    step(); timer.current = setInterval(step, 400);
  };
  const minutes = [5, 10, 15, 20], start = main && preTimes(p, main.getTime())[0];
  return (
    <View style={{ gap: space.m }}>
      <Setting title={t.pre} hint={t.preHint}><Toggle testID="pre-toggle" label={t.pre} value={!!value} onChange={on => { stop(); onChange(on ? DEFAULT_PRE : null); }} /></Setting>
      {value && <>
        <View accessible accessibilityLabel={start && main ? t.preTimeline(clockAt(start, prefs.clock24), clockAt(main, prefs.clock24)) : t.preHint} style={{ backgroundColor: c.raised, borderRadius: radius.m, padding: space.m, gap: space.s }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 56 }}>
            {Array.from({ length: 24 }, (_, i) => { const on = p.mode === 'ramp' || Math.floor(i / 24 * p.minutes / p.every) !== Math.floor((i - 1) / 24 * p.minutes / p.every); return <View key={i} style={{ flex: 1, borderRadius: 2, height: 4 + (on ? preVolume(p.from, 0, 23, i) * 56 : 0), backgroundColor: trying * 24 > i ? c.cyan : c.violet, opacity: trying && trying * 24 <= i ? 0.4 : 1 }} />; })}
            <View style={{ width: 6, height: 56, borderRadius: 3, backgroundColor: c.warn }} />
          </View>
          {start && main ? <Txt v="small" color={c.dim}>{t.preTimeline(clockAt(start, prefs.clock24), clockAt(main, prefs.clock24))}</Txt> : null}
        </View>
        <Button kind="soft" icon={trying ? 'stop' : 'play'} title={trying ? t.stopSound : t.preTry} testID="pre-try" onPress={() => (trying ? stop() : void listen())} />
        <Txt v="strong">{t.preStart}</Txt>
        <Wrap>{minutes.map(n => <Chip key={n} testID={`pre-${n}`} title={t.minutes(n)} selected={p.minutes === n} onPress={() => set({ minutes: n })} />)}
          <Chip role="button" title="−" onPress={() => set({ minutes: Math.max(1, p.minutes - 1) })} />{!minutes.includes(p.minutes) && <Chip title={t.minutes(p.minutes)} selected onPress={() => {}} />}<Chip role="button" title="+" onPress={() => set({ minutes: Math.min(60, p.minutes + 1) })} /></Wrap>
        <Txt v="strong">{t.preVolume}</Txt>
        <Wrap>{LEVELS.map((v, i) => <Chip key={v} title={t.volumes[i] as string} selected={p.from === v} onPress={() => set({ from: v })} />)}</Wrap>
        <Txt v="strong">{t.preMode}</Txt>
        <Wrap><Chip title={t.ramp} selected={p.mode === 'ramp'} onPress={() => set({ mode: 'ramp' })} /><Chip testID="pre-chimes" title={t.chimes} selected={p.mode === 'chimes'} onPress={() => set({ mode: 'chimes' })} /></Wrap>
        {p.mode === 'chimes' && <><Txt v="small" color={c.dim}>{t.smartNote}</Txt><Txt v="strong">{t.chimesEvery}</Txt><Wrap>{[2, 3, 5, 10].map(n => <Chip key={n} title={t.minutes(n)} selected={p.every === n} onPress={() => set({ every: n })} />)}</Wrap></>}
        <Txt v="strong">{t.sound}</Txt>
        <SoundPicker soft value={p.soundId} onChange={soundId => set({ soundId })} />
        <Txt v="small" color={c.dim}>{t.preSafe}</Txt>
        {!isAndroid && <Txt v="small" color={c.warn}>{isWeb ? t.preWeb : t.preIos}</Txt>}
      </>}
    </View>
  );
}
