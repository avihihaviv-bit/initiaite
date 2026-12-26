import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { lacksTarget } from '../../domain/challenges';
import { KIND_GROUPS } from '../../features/ChallengePicker';
import type { ChallengeKind } from '../../domain/types';
import { createChallenge } from '../../services/assistant';
import { setPref, useStore } from '../../services/store';
import { Icon } from '../../ui/Icon';
import { Button, Card, Field, Row, Screen, Txt } from '../../ui/kit';
import { radius, space, useT, useTheme } from '../../ui/theme';

export default function Challenges() {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore();
  const [request, setRequest] = useState(''), [busy, setBusy] = useState(false), [made, setMade] = useState<'device' | 'cloud' | null>(null);
  const create = async () => {
    setBusy(true);
    try { const r = await createChallenge(request); await setPref('challenge', { kind: 'custom', difficulty: 'medium', count: 1, spec: r.spec }); setMade(r.source); setRequest(''); } finally { setBusy(false); }
  };
  const item = (k: ChallengeKind) => (
    <Card key={k} testID={`practice-${k}`} label={t.kinds[k]} onPress={() => router.push(lacksTarget({ kind: k, difficulty: 'easy', count: 1 }, prefs['device.photos'], prefs['device.codes'], prefs['device.qr']) ? (k === 'qr' ? '/qr' : '/save-photo') : `/play/${k}`)}>
      <Row><View style={{ width: 46, height: 46, borderRadius: radius.m, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}><Icon name={k} color={c.violet} /></View><View style={{ flex: 1 }}><Txt v="strong">{t.kinds[k]}</Txt><Txt v="small" color={c.dim}>{t.kindHints[k]}</Txt></View><Icon name="play" size={20} color={c.cyan} /></Row>
    </Card>
  );
  const custom = prefs.challenge.kind === 'custom' ? prefs.challenge.spec : undefined;
  return (
    <Screen title={t.tabs.challenges}>
      <Txt color={c.dim}>{t.practiceHint}</Txt>
      <Card>
        <Row><Icon name="spark" color={c.cyan} /><Txt v="heading">{t.askAi}</Txt></Row>
        <Field label={t.askAi} placeholder={t.askAiHint} value={request} onChangeText={setRequest} maxLength={300} testID="ai-request" />
        <Button title={busy ? t.creating : t.create} disabled={busy || !request.trim()} onPress={() => void create()} testID="ai-create" />
        {custom && <View style={{ gap: space.s, marginTop: space.s }}><Txt v="strong">{custom.title}</Txt><Txt v="small" color={c.dim}>{`${made === 'cloud' ? `${t.madeByAi} · ` : made === 'device' ? `${t.madeOnDevice} · ` : ''}${t.usedForNew}`}</Txt><Button kind="soft" icon="play" title={t.playNow} onPress={() => router.push('/play/custom')} testID="ai-play" /></View>}
      </Card>
      {KIND_GROUPS.map(([g, kinds]) => <View key={g} style={{ gap: space.m }}><Txt v="heading">{t[g]}</Txt>{kinds.map(item)}</View>)}
    </Screen>
  );
}
