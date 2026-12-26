import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import type { ChallengeConfig } from '../../domain/types';
import type { Dialog } from '../../domain/voice';
import { DraftCard } from '../../features/DraftCard';
import { useListen } from '../../features/useListen';
import { amount, describe, saveDraft } from '../../services/drafts';
import { hush, say } from '../../services/voice';
import type { Proposal } from '../../domain/assistant';
import { ask, cloudReady, createChallenge, proceed, talk } from '../../services/assistant';
import { getState, removeAlarm, saveAlarm, setPref, useStore } from '../../services/store';
import { Appear, Button, Card, Chip, Field, IconButton, Ltr, Row, Screen, Txt, Wrap } from '../../ui/kit';
import { clock, repeatText } from '../../ui/format';
import { radius, space, useT, useTheme } from '../../ui/theme';

interface Message { dialog?: Dialog | null; id: number; role: 'user' | 'assistant'; text: string; proposal?: Proposal | null; state?: 'open' | 'applied' | 'declined'; note?: string }

async function apply(p: Proposal) {
  if (p.type === 'create_alarm') return; // always goes through the draft card
  if (p.type === 'custom_challenge') { const { spec } = await createChallenge(p.request); return setPref('challenge', { kind: 'custom', difficulty: 'medium', count: 1, spec }); }
  if (p.type === 'harder') {
    const raise = (c: ChallengeConfig) => (c.kind === p.kind ? { ...c, difficulty: p.difficulty } : c), { prefs, alarms } = getState();
    if (prefs.challenge.kind === p.kind) await setPref('challenge', raise(prefs.challenge));
    for (const a of alarms) if ([a.challenge, ...a.options.more].some(c => c.kind === p.kind)) await saveAlarm({ ...a, challenge: raise(a.challenge), options: { ...a.options, more: a.options.more.map(raise) } });
    return;
  }
  const a = getState().alarms.find(x => x.id === p.alarmId);
  if (!a) return;
  if (p.type === 'delete_alarm') return removeAlarm(a.id);
  return saveAlarm({ ...a, hour: p.hour ?? a.hour, minute: p.minute ?? a.minute, days: p.days ?? a.days, enabled: p.enabled ?? a.enabled, challenge: p.challenge ?? a.challenge, ...(p.hour !== undefined ? { onceDate: null } : {}) });
}

function ProposalCard({ p, state, onAnswer }: { p: Proposal; state: Message['state']; onAnswer: (yes: boolean) => void }) {
  const t = useT(), c = useTheme(), router = useRouter(), { alarms, prefs } = useStore();
  if (p.type === 'custom_challenge') return <Button title={t.playNow} icon="play" onPress={() => { onAnswer(true); void apply(p).then(() => router.push('/play/custom')); }} />;
  if (p.type === 'create_alarm') return null;
  const a = p.type === 'harder' ? undefined : alarms.find(x => x.id === p.alarmId), change = p.type === 'update_alarm' ? p : undefined;
  const hour = change?.hour ?? a?.hour, minute = change?.minute ?? a?.minute, days = change?.days ?? a?.days, mission = change?.challenge ?? a?.challenge;
  return (
    <Card testID="proposal" style={{ borderWidth: 1, borderColor: c.line }}>
      <Txt v="strong">{p.type === 'delete_alarm' ? t.propose.delete : t.propose.update}</Txt>
      {hour !== undefined && minute !== undefined && <Ltr start v="big">{clock(hour, minute, prefs.clock24)}</Ltr>}
      <Txt v="small" color={c.dim}>{(p.type === 'harder' ? [p.kind && t.kinds[p.kind], t.difficulties[p.difficulty]] : [days && repeatText({ days, onceDate: a?.onceDate ?? null }, t), mission && amount(mission, t), change?.enabled !== undefined ? (change.enabled ? t.on : t.off) : null]).filter(Boolean).join(' · ')}</Txt>
      {state === 'open' ? <Row><Button kind="soft" title={t.notNow} style={{ flex: 1 }} onPress={() => onAnswer(false)} /><Button testID="proposal-confirm" kind={p.type === 'delete_alarm' ? 'danger' : 'primary'} title={p.type === 'delete_alarm' ? t.delete : t.confirm} style={{ flex: 1 }} onPress={() => onAnswer(true)} /></Row> : <Txt v="small" color={state === 'applied' ? c.good : c.dim}>{state === 'applied' ? t.applied : t.declined}</Txt>}
    </Card>
  );
}

export default function Assistant() {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore();
  const [log, setLog] = useState<Message[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const list = useRef<ScrollViewInstance>(null), n = useRef(0), dialog = useRef<Dialog | null>(null);
  const add = (m: Omit<Message, 'id'>) => setLog(l => [...l, { ...m, id: ++n.current }]);
  const reply = (m: { text: string; dialog?: Dialog | null; proposal?: Proposal | null; note?: string }) => {
    dialog.current = m.dialog ?? null;
    add({ role: 'assistant', state: 'open', ...m });
    void say(m.dialog?.ask === 'confirm' ? `${describe(m.dialog.draft, t, prefs.clock24).spoken} ${m.text}` : m.text);
  };
  const settle = async (d: Dialog, yes: boolean) => {
    const path = yes ? await saveDraft(d.draft) : null;
    setLog(l => l.map(x => (x.dialog?.ask === 'confirm' && x.state === 'open' ? { ...x, state: yes ? 'applied' : 'declined' } : x)));
    reply({ text: yes ? t.alarmSaved : t.alarmDropped });
    if (path) router.push(path as '/focus');
  };
  const send = async (raw: string) => {
    const message = raw.trim();
    if (!message || busy) return;
    hush(); setText(''); setBusy(true); add({ role: 'user', text: message });
    try {
      const open = dialog.current, next = open && proceed(open, message);
      if (next?.done) return await settle(next, next.done === 'save');
      if (next) { setLog(l => l.map(x => (x.dialog?.ask === 'confirm' && x.state === 'open' ? { ...x, dialog: null } : x))); return reply(talk(next)); }
      const r = await ask(message, log.map(({ role, text }) => ({ role, text })));
      reply({ text: r.text, proposal: r.proposal, dialog: r.dialog, note: r.fellBack ? t.aiFailed : undefined });
    } finally { setBusy(false); }
  };
  const answer = async (m: Message, yes: boolean) => {
    if (yes && m.proposal && m.proposal.type !== 'custom_challenge') await apply(m.proposal);
    setLog(l => l.map(x => (x.id === m.id ? { ...x, state: yes ? 'applied' : 'declined' } : x)));
  };
  const mic = useListen(s => void send(s));
  useEffect(() => hush, []);
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen title={t.tabs.assistant} scroll={false} right={<Row style={{ gap: space.s }}><Txt v="small" color={c.dim}>{cloudReady() ? t.modeCloud : t.modeDevice}</Txt><IconButton name="speaker" label={`${t.speakReplies}: ${prefs.speak ? t.on : t.off}`} color={prefs.speak ? c.cyan : c.faint} testID="toggle-speak" onPress={() => { hush(); void setPref('speak', !prefs.speak); }} /></Row>}>
        <ScrollView ref={list} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ gap: space.m, flexGrow: 1 }}>
          {!log.length && <View style={{ gap: space.l, paddingTop: space.xl }}><Txt v="title">{t.assistantHello}</Txt><Wrap>{[...t.assistantExamples, ...t.moreExamples].map(e => <Chip key={e} role="button" title={e} onPress={() => void send(e)} />)}</Wrap></View>}
          {log.map(m => (
            <Appear key={m.id} style={{ alignSelf: m.role === 'user' ? 'flex-end' : 'stretch', maxWidth: m.role === 'user' ? '85%' : '100%', gap: space.s }}>
              {m.note && <Txt v="small" color={c.warn}>{m.note}</Txt>}
              {m.text ? <View style={m.role === 'user' ? { backgroundColor: c.button, borderRadius: radius.m, padding: space.m } : undefined}><Txt color={m.role === 'user' ? c.onAccent : c.text}>{m.text}</Txt></View> : null}
              {m.dialog?.ask === 'confirm' && <DraftCard draft={m.dialog.draft} state={m.state} onAnswer={yes => void settle(m.dialog as Dialog, yes)} />}
              {m.proposal && <ProposalCard p={m.proposal} state={m.state} onAnswer={yes => void answer(m, yes)} />}
            </Appear>
          ))}
          {busy && <Txt color={c.dim}>{t.thinking}</Txt>}
        </ScrollView>
        {mic.error && <Txt v="small" color={c.warn}>{mic.error === 'language' ? t.speechNetwork : mic.error === 'permission' ? t.micDenied : t.micMissing}</Txt>}
        {mic.error === 'language' && <Button kind="soft" title={t.speechUseNetwork} onPress={() => void mic.start(true)} />}
        <Row style={{ gap: space.s }}>
          <View style={{ flex: 1 }}><Field testID="chat-input" label={t.messageHint} placeholder={mic.listening ? t.listening : t.messageHint} value={mic.listening ? mic.heard : text} onChangeText={v => { hush(); setText(v); }} maxLength={1000} onSubmitEditing={() => void send(text)} returnKeyType="send" /></View>
          <IconButton name={mic.listening ? 'stop' : 'mic'} label={t.speak} testID="chat-mic" color={mic.listening ? c.cyan : undefined} onPress={() => (mic.listening ? mic.stop() : void mic.start())} />
          <IconButton filled name="send" label={t.send} testID="chat-send" onPress={() => void send(text)} />
        </Row>
      </Screen>
    </KeyboardAvoidingView>
  );
}
