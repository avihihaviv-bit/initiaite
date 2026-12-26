import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { QrScanner } from '../features/challenges';
import { setPref, useStore } from '../services/store';
import { Icon } from '../ui/Icon';
import { buzz, Button, Card, Field, IconButton, Row, Screen, Txt } from '../ui/kit';
import { useT, useTheme } from '../ui/theme';

export default function SaveCode() {
  const t = useT(), c = useTheme(), router = useRouter(), codes = useStore().prefs['device.codes'];
  const [code, setCode] = useState<string | null>(null), [name, setName] = useState('');
  const save = async () => { await setPref('device.codes', [...codes.filter(x => x.code !== code), { id: randomUUID(), name: name.trim() || t.savedDefault, code: code as string }]); router.back(); };
  return (
    <Screen back title={t.setupQr}>
      <Txt color={c.dim}>{t.qrSetupHint}</Txt>
      {code === null ? <QrScanner message={t.setupQr} onCode={x => { buzz(true); setCode(old => old ?? x); }} />
        : <Card><Row><Icon name="check" color={c.good} /><Txt v="heading">{t.codeName}</Txt></Row><Field label={t.codeName} placeholder={t.codeNameHint} value={name} maxLength={40} onChangeText={setName} testID="code-name" /><Button title={t.save} testID="code-save" onPress={() => void save()} /><Button kind="soft" title={t.retake} onPress={() => setCode(null)} /></Card>}
      {codes.map(x => <Card key={x.id}><Row><Icon name="qr" color={c.violet} /><Txt v="strong" style={{ flex: 1 }}>{x.name}</Txt><IconButton name="trash" color={c.bad} label={`${t.delete} ${x.name}`} onPress={() => void setPref('device.codes', codes.filter(y => y.id !== x.id))} /></Row></Card>)}
    </Screen>
  );
}
