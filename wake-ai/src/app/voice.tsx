import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { advance, type Dialog } from '../domain/voice';
import { DraftCard } from '../features/DraftCard';
import { useListen } from '../features/useListen';
import { talk } from '../services/assistant';
import { describe, saveDraft } from '../services/drafts';
import { useStore } from '../services/store';
import { hush, say } from '../services/voice';
import { Icon } from '../ui/Icon';
import { Appear, Button, Card, Chip, Field, IconButton, Row, Screen, Touch, Txt, Wrap } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

const pulse = { from: { transform: [{ scale: 1 }], opacity: 0.45 }, to: { transform: [{ scale: 1.55 }], opacity: 0 } };
/** Say it, hear it back, confirm it. */
export default function Voice() {
  const t = useT(), c = useTheme(), router = useRouter(), reduced = useReducedMotion(), { prefs } = useStore();
  const [dialog, setDialog] = useState<Dialog | null>(null), [said, setSaid] = useState(''), [text, setText] = useState(''), [saved, setSaved] = useState<'save' | 'cancel' | null>(null), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; hush(); }; }, []);
  const finish = async (d: Dialog, yes: boolean) => {
    const path = yes ? await saveDraft(d.draft) : null;
    setDialog(null); setSaid(''); setSaved(yes ? 'save' : 'cancel');
    void say(yes ? t.alarmSaved : t.alarmDropped);
    if (path) router.replace(path as '/focus'); else if (yes) setTimeout(() => { if (alive.current) router.replace('/alarms'); }, 1400);
  };
  const take = (sentence: string) => {
    const next = advance(dialog, sentence, new Date());
    setSaid(sentence); setText(''); setSaved(null);
    if (next.done) return void finish(next, next.done === 'save');
    setDialog(next);
    const question = talk(next).text;
    // After asking for something, listen for the answer. Tapping the microphone cuts the question short.
    void say(next.ask === 'confirm' ? `${describe(next.draft, t, prefs.clock24).spoken} ${question}` : question).then(() => { if (alive.current && prefs.speak && spoken.current && !busy.current) void mic.start(); });
  };
  const mic = useListen(s => take(s)), busy = useRef(false), spoken = useRef(false);
  useEffect(() => { busy.current = mic.listening; }, [mic.listening]);
  const question = saved ? (saved === 'save' ? t.alarmSaved : t.alarmDropped) : dialog ? talk(dialog).text : t.voiceTap;
  return (
    <Screen back glow title={t.voiceTitle}>
      <View style={{ alignItems: 'center', gap: space.l, paddingTop: space.l }}>
        <View style={{ width: 148, height: 148, alignItems: 'center', justifyContent: 'center' }}>
          {mic.listening && !reduced && <Animated.View style={{ position: 'absolute', width: 116, height: 116, borderRadius: 58, backgroundColor: c.cyan, animationName: pulse, animationDuration: 1400, animationIterationCount: 'infinite', animationTimingFunction: 'ease-out' }} />}
          <Touch testID="voice-mic" label={mic.listening ? t.stop : t.tapToSpeak} onPress={() => { spoken.current = true; if (mic.listening) mic.stop(); else void mic.start(); }} style={{ width: 116, height: 116, borderRadius: 58, backgroundColor: mic.listening ? c.cyan : c.button, alignItems: 'center', justifyContent: 'center' }}><Icon name={mic.listening ? 'stop' : 'mic'} size={50} color={mic.listening ? '#07222A' : c.onAccent} /></Touch>
        </View>
        <Txt v="title" center testID="voice-question" accessibilityLiveRegion="polite">{mic.listening ? t.listening : question}</Txt>
        {(mic.heard || said) ? <Txt center color={c.dim} testID="voice-heard">{`“${mic.heard || said}”`}</Txt> : null}
        {mic.error && <Txt center color={c.warn}>{mic.error === 'language' ? t.speechNetwork : mic.error === 'permission' ? t.micDenied : t.micMissing}</Txt>}
        {mic.error === 'language' && <Button kind="soft" title={t.speechUseNetwork} onPress={() => void mic.start(true)} />}
      </View>
      {dialog?.ask === 'confirm' && <Appear><DraftCard draft={dialog.draft} onAnswer={yes => void finish(dialog, yes)} /></Appear>}
      {dialog?.ask === 'challenge' && <Wrap>{(['math', 'pushups', 'squats', 'memory', 'steps'] as const).map(k => <Chip key={k} role="button" icon={k} title={t.kinds[k]} testID={`voice-kind-${k}`} onPress={() => { hush(); take(t.kinds[k]); }} />)}<Chip role="button" title={t.kinds.none} testID="voice-kind-none" onPress={() => { hush(); setSaid(''); setDialog({ draft: { ...dialog.draft, challenges: [] }, ask: 'confirm' }); }} /></Wrap>}
      <Row style={{ gap: space.s }}><View style={{ flex: 1 }}><Field label={t.orType} testID="voice-text" value={text} maxLength={300} onChangeText={v => { hush(); setText(v); }} onSubmitEditing={() => text.trim() && take(text.trim())} returnKeyType="done" /></View><IconButton filled name="send" label={t.send} testID="voice-send" onPress={() => { if (text.trim()) { spoken.current = false; take(text.trim()); } }} /></Row>
      {!dialog && !saved && <Card><Txt v="small" color={c.dim}>{t.voiceExample}</Txt>{t.voiceExamples.map((e, i) => <Touch key={e} label={e} testID={`voice-example-${i}`} onPress={() => { spoken.current = false; take(e); }} style={{ minHeight: 44, justifyContent: 'center' }}><Txt>{`“${e}”`}</Txt></Touch>)}</Card>}
    </Screen>
  );
}
