import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_COUNT } from '../../domain/challenges';
import { CHALLENGE_KINDS, type ChallengeConfig, type ChallengeKind } from '../../domain/types';
import { ChallengeRunner } from '../../features/challenges';
import { Kept } from '../../features/challenges/kept';
import { hush } from '../../services/voice';
import { recordAttempt, setPref, useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, Ltr, Screen, Txt } from '../../ui/kit';
import { space, useT, useTheme } from '../../ui/theme';

const idle = () => {};
export default function Play() {
  const { kind: raw } = useLocalSearchParams<{ kind: string }>();
  const kind: ChallengeKind = CHALLENGE_KINDS.includes(raw as ChallengeKind) ? (raw as ChallengeKind) : 'math';
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore();
  const [config] = useState<ChallengeConfig>(() => (prefs.challenge.kind === kind ? prefs.challenge : { kind, difficulty: 'easy', count: DEFAULT_COUNT[kind] }));
  const [bag] = useState({});
  const start = useRef(Date.now()), [result, setResult] = useState<{ seconds: number; mistakes: number } | null>(null);
  const settled = useRef(false), last = useRef(kind);
  useEffect(() => hush, []);
  // Leaving after a real try counts as not passed, so the success rate means something.
  useEffect(() => { const from = start.current; return () => { if (!settled.current && Date.now() - from > 5000) void recordAttempt(last.current, from, 0, false); }; }, []);
  return (
    <Screen back title={config.spec?.title ?? t.kinds[kind]}>
      {result ? (
        <View style={{ flex: 1, justifyContent: 'center', gap: space.l }} testID="practice-done">
          <View style={{ alignItems: 'center', gap: space.m }}><Icon name="check" size={80} color={c.good} /><Txt v="title">{t.passed}</Txt><Txt color={c.dim}>{t.passedHint(result.seconds, result.mistakes)}</Txt><Ltr v="heading" color={c.cyan}>{t.xpGained(10)}</Ltr></View>
          <Button title={t.done} onPress={() => router.back()} testID="practice-close" /><Button kind="soft" title={t.useForNew} onPress={() => { void setPref('challenge', config); router.back(); }} />
        </View>
      ) : <Kept value={bag}><ChallengeRunner config={config} active={idle} onGiveUp={k => { void recordAttempt(k, start.current, 0, false); start.current = Date.now(); last.current = 'math'; }} onDone={r => { settled.current = true; setResult({ seconds: Math.round((Date.now() - start.current) / 1000), mistakes: r.mistakes }); void recordAttempt(r.kind, start.current, r.mistakes, true); }} /></Kept>}
    </Screen>
  );
}
