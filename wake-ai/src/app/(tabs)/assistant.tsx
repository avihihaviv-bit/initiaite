import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { DEFAULT_COUNT } from '../../domain/challenges';
import type { Proposal } from '../../domain/assistant';
import { ask, cloudReady, createChallenge } from '../../services/assistant';
import { Speech } from '../../services/native';
import { blankAlarm, getState, removeAlarm, saveAlarm, setPref, useStore } from '../../services/store';
import { Appear, Button, Card, Chip, Field, IconButton, Ltr, Row, Screen, Txt, Wrap } from '../../ui/kit';
import { clock, repeatText } from '../../ui/format';
import { radius, space, useT, useTheme } from '../../ui/theme';

interface Message { id: number; role: 'user' | 'assistant'; text: string; proposal?: Proposal | null; state?: 'open' | 'applied' | 'declined'; note?: string }

async function apply(p: Proposal) {
  const kind = (k: Exclude<Proposal, { type: 'delete_alarm' | 'custom_challenge' }>['challenge']) => (k ? { challenge: { kind: k, difficulty: 'easy' as const, count: DEFAULT_COUNT[k] } } : {});
  if (p.type === 'create_alarm') return saveAlarm({ ...blankAlarm(), hour: p.hour, minute: p.minute, days: p.days, onceDate: p.date, label: p.label, ...kind(p.challenge) });
  if (p.type === 'custom_challenge') { const { spec } = await createChallenge(p.request); return setPref('challenge', { kind: 'custom', difficulty: 'medium', count: 1, spec }); }
  const a = getState().alarms.find(x => x.id === p.alarmId);
  if (!a) return;
  if (p.type === 'delete_alarm') return removeAlarm(a.id);
  return saveAlarm({ ...a, hour: p.hour ?? a.hour, minute: p.minute ?? a.minute, days: p.days ?? a.days, enabled: p.enabled ?? a.enabled, ...kind(p.challenge), ...(p.hour !== undefined ? { onceDate: null } : {}) });
}

function ProposalCard({ p, state, onAnswer }: { p: Proposal; state: Message['state']; onAnswer: (yes: boolean) => void }) {
  const t = useT(), c = useTheme(), router = useRouter(), { alarms, prefs } = useStore();
  if (p.type === 'custom_challenge') return <Button title={t.playNow} icon="play" onPress={() => { onAnswer(true); void apply(p).then(() => router.push('/play/custom')); }} />;
  const a = p.type === 'create_alarm' ? null : alarms.find(x => x.id === p.alarmId);
  const hour = p.type === 'delete_alarm' ? a?.hour : p.hour ?? a?.hour, minute = p.type === 'delete_alarm' ? a?.minute : p.minute ?? a?.minute;
  const days = p.type === 'delete_alarm' ? a?.days : p.days ?? a?.days, k = p.type === 'delete_alarm' ? a?.challenge.kind : p.challenge ?? a?.challenge.kind ?? prefs.challenge.kind;
  return (
    <Card testID="proposal" style={{ borderWidth: 1, borderColor: c.line }}>
      <Txt v="strong">{p.type === 'create_alarm' ? t.propose.create : p.type === 'update_alarm' ? t.propose.update : t.propose.delete}</Txt>
      {hour !== undefined && minute !== undefined && <Ltr start v="big">{clock(hour, minute, prefs.clock24)}</Ltr>}
      <Txt v="small" color={c.dim}>{[days && repeatText({ days, onceDate: p.type === 'create_alarm' ? p.date : a?.onceDate ?? null }, t), k && t.kinds[k], p.type === 'update_alarm' && p.enabled !== undefined ? (p.enabled ? t.on : t.off) : null].filter(Boolean).join(' · ')}</Txt>
      {state === 'open' ? <Row><Button kind="soft" title={t.notNow} style={{ flex: 1 }} onPress={() => onAnswer(false)} /><Button testID="proposal-confirm" kind={p.type === 'delete_alarm' ? 'danger' : 'primary'} title={p.type === 'delete_alarm' ? t.delete : t.confirm} style={{ flex: 1 }} onPress={() => onAnswer(true)} /></Row> : <Txt v="small" color={state === 'applied' ? c.good : c.dim}>{state === 'applied' ? t.applied : t.declined}</Txt>}
    </Card>
  );
}

export default function Assistant() {
  const t = useT(), c = useTheme();
  const [log, setLog] = useState<Message[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [listening, setListening] = useState(false);
  const list = useRef<ScrollViewInstance>(null), n = useRef(0);
  const add = (m: Omit<Message, 'id'>) => setLog(l => [...l, { ...m, id: ++n.current }]);
  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    setText(''); setBusy(true); add({ role: 'user', text: message });
    try {
      const r = await ask(message, log.map(({ role, text }) => ({ role, text })));
      add({ role: 'assistant', text: r.text, proposal: r.proposal, state: 'open', note: r.fellBack ? t.aiFailed : undefined });
    } finally { setBusy(false); }
  };
  const answer = async (m: Message, yes: boolean) => {
    if (yes && m.proposal && m.proposal.type !== 'custom_challenge') await apply(m.proposal);
    setLog(l => l.map(x => (x.id === m.id ? { ...x, state: yes ? 'applied' : 'declined' } : x)));
  };
  useEffect(() => {
    if (!listening || !Speech) return;
    const a = Speech.addListener('onResult', e => setText(e.text)), b = Speech.addListener('onEnd', () => setListening(false));
    return () => { a.remove(); b.remove(); void Speech?.stop(); };
  }, [listening]);
  const listen = async () => {
    if (!(await Speech?.requestPermission())?.granted) return;
    setListening(true);
    try { await Speech?.start(t.speech, false); } catch { setListening(false); add({ role: 'assistant', text: t.speechNetwork }); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen title={t.tabs.assistant} scroll={false} right={<Txt v="small" color={c.dim}>{cloudReady() ? t.modeCloud : t.modeDevice}</Txt>}>
        <ScrollView ref={list} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ gap: space.m, flexGrow: 1 }}>
          {!log.length && <View style={{ gap: space.l, paddingTop: space.xl }}><Txt v="title">{t.assistantHello}</Txt><Wrap>{t.assistantExamples.map(e => <Chip key={e} role="button" title={e} onPress={() => void send(e)} />)}</Wrap></View>}
          {log.map(m => (
            <Appear key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'stretch', maxWidth: m.role === 'user' ? '85%' : '100%', gap: space.s }}>
              {m.note && <Txt v="small" color={c.warn}>{m.note}</Txt>}
              {m.text ? <View style={m.role === 'user' ? { backgroundColor: c.button, borderRadius: radius.m, padding: space.m } : undefined}><Txt color={m.role === 'user' ? c.onAccent : c.text}>{m.text}</Txt></View> : null}
              {m.proposal && <ProposalCard p={m.proposal} state={m.state} onAnswer={yes => void answer(m, yes)} />}
            </Appear>
          ))}
          {busy && <Txt color={c.dim}>{t.thinking}</Txt>}
        </ScrollView>
        <Row style={{ gap: space.s }}>
          <View style={{ flex: 1 }}><Field testID="chat-input" label={t.messageHint} placeholder={listening ? t.listening : t.messageHint} value={text} onChangeText={setText} maxLength={1000} onSubmitEditing={() => void send(text)} returnKeyType="send" /></View>
          {Speech && <IconButton name="mic" label={t.speak} color={listening ? c.cyan : undefined} onPress={() => (listening ? setListening(false) : void listen())} />}
          <IconButton filled name="send" label={t.send} testID="chat-send" onPress={() => void send(text)} />
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}
