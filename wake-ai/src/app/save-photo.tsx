import { randomUUID } from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { MIN_DETAIL } from '../domain/photo';
import { Snapper } from '../features/challenges/photo';
import { analyse } from '../services/picture';
import { setPref, useStore } from '../services/store';
import { buzz, Button, Card, Field, IconButton, Row, Screen, Txt } from '../ui/kit';
import { radius, useT, useTheme } from '../ui/theme';

export default function SavePhoto() {
  const t = useT(), c = useTheme(), router = useRouter(), photos = useStore().prefs['device.photos'];
  const [shot, setShot] = useState<string | null>(null), [plain, setPlain] = useState(false), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const take = async (jpeg: string) => {
    setBusy(true); await new Promise(r => setTimeout(r, 40));
    try { const ok = analyse(jpeg).features.length >= MIN_DETAIL; setPlain(!ok); buzz(ok); if (ok) setShot(jpeg); } finally { setBusy(false); }
  };
  const save = async () => { await setPref('device.photos', [...photos, { id: randomUUID(), name: name.trim() || t.kinds.photo, jpeg: shot as string }]); router.back(); };
  const uri = (jpeg: string) => ({ uri: `data:image/jpeg;base64,${jpeg}` });
  return (
    <Screen back title={t.savePhotoTitle}>
      <Txt color={c.dim}>{t.savePhotoHint}</Txt>
      {plain && <Txt color={c.warn} testID="photo-plain">{t.photoPlain}</Txt>}
      {shot ? <Card><Image source={uri(shot)} style={{ width: '100%', height: 240, borderRadius: radius.m }} /><Txt color={c.good}>{t.photoGood}</Txt><Field label={t.photoName} placeholder={t.photoNameHint} value={name} maxLength={40} onChangeText={setName} testID="photo-name" /><Button title={t.save} testID="photo-save" onPress={() => void save()} /><Button kind="soft" title={t.retake} onPress={() => setShot(null)} /></Card>
        : <View style={{ minHeight: 420 }}><Snapper onShot={take} busy={busy} /></View>}
      <Txt v="small" color={c.dim}>{t.photoPrivacy}</Txt>
      {photos.map(x => <Card key={x.id}><Row><Image source={uri(x.jpeg)} style={{ width: 56, height: 56, borderRadius: radius.s }} /><Txt v="strong" style={{ flex: 1 }}>{x.name}</Txt><IconButton name="trash" color={c.bad} label={`${t.delete} ${x.name}`} onPress={() => void setPref('device.photos', photos.filter(y => y.id !== x.id))} /></Row></Card>)}
    </Screen>
  );
}
