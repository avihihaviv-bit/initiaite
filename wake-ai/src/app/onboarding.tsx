import { useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_COUNT } from '../domain/challenges';
import type { ChallengeConfig, ChallengeKind } from '../domain/types';
import { preparePermissions } from '../features/ChallengePicker';
import { SoundPicker } from '../features/SoundPicker';
import { requestAlarmPermission, blankAlarm, saveAlarm, setPref, useStore } from '../services/store';
import { Icon, Logo } from '../ui/Icon';
import { Appear, Button, Card, Chip, Ltr, Row, Screen, Txt, Wrap } from '../ui/kit';
import { clock } from '../ui/format';
import { space, useT, useTheme } from '../ui/theme';
import { Wheel } from '../ui/Wheel';
import { ReliabilityList } from './reliability';

const CHOICES: ChallengeKind[] = ['math', 'memory', 'slide', 'reaction', 'pushups', 'situps', 'squats', 'pullups', 'jacks', 'plank', 'steps', 'shake', 'voice', 'typing', 'none'];
export default function Onboarding() {
  const t = useT(), c = useTheme(), { prefs } = useStore();
  const [step, setStep] = useState(0), [hour, setHour] = useState(7), [minute, setMinute] = useState(0), [kinds, setKinds] = useState<ChallengeKind[]>(['math']), [asked, setAsked] = useState(false), [busy, setBusy] = useState(false);
  const kind = kinds[0] ?? 'math';
  const challenge: ChallengeConfig = { kind, difficulty: 'easy', count: DEFAULT_COUNT[kind] };
  const finish = async (create: boolean) => {
    setBusy(true);
    await setPref('challenge', challenge); await setPref('favourites', kinds);
    if (create) { await preparePermissions(kind); await saveAlarm({ ...blankAlarm(), hour, minute, days: [0, 1, 2, 3, 4], challenge }); }
    await setPref('onboarded', true);
  };
  const next = () => setStep(s => s + 1);
  const Dots = <Row style={{ gap: 6, justifyContent: 'center', paddingBottom: space.m }}>{Array.from({ length: 7 }, (_, i) => <View key={i} style={{ width: i === step ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: i === step ? c.violet : c.line }} />)}</Row>;
  const pages = [
    { body: <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.l }}><Logo size={128} ring={c.violet} ink={c.text} /><Ltr v="strong" color={c.cyan} style={{ letterSpacing: 4 }}>WAKE AI</Ltr><Txt v="title" center>{t.welcome}</Txt><Txt color={c.dim} center>{t.welcomeBody}</Txt><Wrap><Chip title="English" selected={prefs.language === 'en'} onPress={() => void setPref('language', 'en')} testID="lang-en" /><Chip title="עברית" selected={prefs.language === 'he'} onPress={() => void setPref('language', 'he')} testID="lang-he" /></Wrap></View> },
    { body: <View style={{ flex: 1, justifyContent: 'center', gap: space.xl }}><Txt v="title">{t.how}</Txt>{t.howBody.map((x, i) => <Row key={x}><Icon name={(['alarm', 'bolt', 'chart'] as const)[i] ?? 'spark'} size={30} color={c.violet} /><Txt style={{ flex: 1 }}>{x}</Txt></Row>)}</View> },
    { body: <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xl }}><Txt v="title" center>{t.pickTime}</Txt><Row style={{ direction: 'ltr' }}><Wheel label={t.hour} count={24} value={hour} onChange={setHour} /><Ltr v="big">:</Ltr><Wheel label={t.minute} count={60} value={minute} onChange={setMinute} /></Row></View> },
    { body: <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}><Txt v="title">{t.pickChallenge}</Txt><Txt color={c.dim}>{t.pickChallengeHint}</Txt><Wrap>{CHOICES.map(k => <Chip key={k} role="checkbox" icon={k} title={t.kinds[k]} testID={`onboard-${k}`} selected={kinds.includes(k)} onPress={() => setKinds(ks => (ks.includes(k) ? ks.filter(x => x !== k) : [...ks, k]))} />)}</Wrap></View>, disabled: !kinds.length },
    { body: <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}><Txt v="title">{t.pickSound}</Txt><SoundPicker value={prefs.soundId} onChange={id => void setPref('soundId', id)} /></View> },
    { body: <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}><Txt v="title">{t.permissions}</Txt><Txt color={c.dim}>{t.permissionsBody}</Txt>{asked && <ReliabilityList />}</View>, action: asked ? undefined : { title: t.allow, run: async () => { await requestAlarmPermission().catch(() => {}); setAsked(true); } } },
    { body: <View style={{ flex: 1, justifyContent: 'center', gap: space.l }}><Txt v="title">{t.firstAlarm}</Txt><Card style={{ alignItems: 'center' }}><Ltr v="hero">{clock(hour, minute, prefs.clock24)}</Ltr><Txt color={c.dim}>{`${[0, 1, 2, 3, 4].map(d => t.daysMid[d]).join(', ')} · ${t.kinds[kind]}`}</Txt></Card><Txt color={c.dim} center>{t.firstAlarmBody}</Txt></View>, action: { title: t.createAlarm, run: () => finish(true) } },
  ];
  const page = pages[step] as { body: React.ReactNode; disabled?: boolean; action?: { title: string; run: () => Promise<void> } };
  return (
    <Screen glow footer={<View>{Dots}<Button testID="onboard-next" title={page.action?.title ?? t.next} disabled={page.disabled || busy} onPress={() => (page.action ? void page.action.run() : next())} />
      {step > 0 && <Row><Button kind="plain" title={t.back} style={{ flex: 1 }} onPress={() => setStep(step - 1)} />{step === 6 ? <Button kind="plain" title={t.skip} testID="onboard-skip" style={{ flex: 1 }} onPress={() => void finish(false)} /> : step === 5 && !asked ? <Button kind="plain" title={t.notNow} style={{ flex: 1 }} onPress={next} /> : null}</Row>}</View>}><Appear key={step} style={{ flex: 1 }}>{page.body}</Appear></Screen>
  );
}
