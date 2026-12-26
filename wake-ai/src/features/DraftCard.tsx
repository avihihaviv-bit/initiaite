import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { nextOccurrence } from '../domain/schedule';
import type { AlarmDraft } from '../domain/voice';
import { describe, draftNotes, draftToAlarm } from '../services/drafts';
import { leaveDraft, useStore } from '../services/store';
import { clock, countdown } from '../ui/format';
import { Button, Card, Ltr, Row, Txt } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

/** Exactly what will be saved, with the way out and the way to correct it. */
export function DraftCard({ draft, state, onAnswer }: { draft: AlarmDraft; state?: 'open' | 'applied' | 'declined'; onAnswer: (yes: boolean) => void }) {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore(), a = draftToAlarm(draft), at = nextOccurrence(a, new Date()), d = describe(draft, t, prefs.clock24);
  return (
    <Card testID="draft" style={{ borderWidth: 1, borderColor: c.violet, gap: space.m }}>
      <Txt v="strong">{t.propose.create}</Txt>
      <View><Ltr start v="hero" testID="draft-time" style={{ fontSize: 60, lineHeight: 68 }}>{clock(a.hour, a.minute, prefs.clock24)}</Ltr><Txt color={c.cyan}>{`${d.when}${at ? ` · ${countdown(at.getTime() - Date.now(), t)}` : ''}`}</Txt></View>
      <View style={{ gap: 4 }} testID="draft-lines">{d.lines.map(l => <Txt key={l}>{l}</Txt>)}</View>
      {draftNotes(draft, t).map(n => <Txt key={n} v="small" color={c.warn}>{n}</Txt>)}
      {(state ?? 'open') === 'open' ? <>
        <Button testID="draft-save" title={t.yesSave} onPress={() => onAnswer(true)} />
        <Row><Button kind="soft" testID="draft-edit" title={t.editDraft} style={{ flex: 1 }} onPress={() => { leaveDraft(a); router.push('/alarm/new?draft=1'); }} /><Button kind="soft" testID="draft-cancel" title={t.cancel} style={{ flex: 1 }} onPress={() => onAnswer(false)} /></Row>
      </> : <Txt v="small" color={state === 'applied' ? c.good : c.dim}>{state === 'applied' ? t.applied : t.declined}</Txt>}
    </Card>
  );
}
