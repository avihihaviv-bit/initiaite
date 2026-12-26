import { useState } from 'react';
import { View } from 'react-native';
import { setPref, useStore } from '../services/store';
import { Icon } from '../ui/Icon';
import { Button, Card, Chip, Field, Progress, Row, Setting, Txt, Wrap } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

/** A treat the user promises themselves. Nothing is taken away when a streak ends. */
export function RewardCard({ streak }: { streak: number }) {
  const t = useT(), c = useTheme(), r = useStore().prefs.reward, [editing, setEditing] = useState(false), [text, setText] = useState(r?.text ?? ''), [at, setAt] = useState(r?.streak ?? 7);
  if (editing) return (
    <Card><Txt v="heading">{t.reward}</Txt><Field label={t.reward} placeholder={t.rewardText} value={text} maxLength={60} onChangeText={setText} testID="reward-text" /><Wrap>{[3, 7, 14, 30].map(n => <Chip key={n} title={t.rewardAt(n)} selected={at === n} onPress={() => setAt(n)} />)}</Wrap>
      <Button title={t.save} testID="reward-save" onPress={() => { void setPref('reward', text.trim() ? { text: text.trim(), streak: at } : null); setEditing(false); }} /></Card>
  );
  if (!r) return <Card onPress={() => setEditing(true)} label={t.reward} testID="reward"><Setting title={t.reward} hint={t.rewardHint}><Icon name="cup" color={c.warn} /></Setting></Card>;
  const earned = streak >= r.streak;
  return <Card onPress={() => setEditing(true)} label={t.reward} testID="reward"><Row><Icon name="cup" color={c.warn} /><View style={{ flex: 1 }}><Txt v="strong">{r.text}</Txt><Txt v="small" color={earned ? c.good : c.dim}>{earned ? t.rewardEarned : t.rewardLeft(r.streak - streak)}</Txt></View></Row><Progress value={streak / r.streak} color={c.warn} /></Card>;
}
