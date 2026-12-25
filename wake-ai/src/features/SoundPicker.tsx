import { getDocumentAsync } from 'expo-document-picker';
import { randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isIos, Native } from '../services/native';
import { addSound, BUNDLED_SOUNDS, deleteSound, useStore } from '../services/store';
import { Button, Chip, IconButton, Row, Txt, Wrap } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

export function SoundPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useT(), c = useTheme(), { sounds } = useStore();
  const [error, setError] = useState(false);
  useEffect(() => () => { void Native?.stopPreview().catch(() => {}); }, []);
  const choose = (id: string, uri: string) => { onChange(id); Native?.preview(uri).then(() => setError(false), () => setError(true)); };
  const add = async () => {
    const r = await getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    const picked = r.assets?.[0];
    if (!picked) return;
    try {
      await Native?.preview(picked.uri); // refuse files this phone cannot decode
      const id = randomUUID(), ext = /\.[a-z0-9]+$/i.exec(picked.name)?.[0] ?? '';
      const dir = new Directory(Paths.document, 'sounds');
      if (!dir.exists) dir.create();
      const target = new File(dir, id + ext);
      await new File(picked.uri).copy(target);
      const installed = isIos ? await Native?.installSound(target.uri, id + ext) : false;
      await addSound({ id, name: picked.name.replace(/\.[a-z0-9]+$/i, ''), uri: target.uri, notificationName: installed ? id + ext : null });
      onChange(id); setError(false);
    } catch { setError(true); }
  };
  const own = sounds.find(s => s.id === value);
  return (
    <View style={{ gap: space.m }}>
      <Wrap>
        {BUNDLED_SOUNDS.map(s => <Chip key={s} title={t.sounds[s] ?? s} selected={value === s} onPress={() => choose(s, s)} />)}
        {sounds.map(s => <Chip key={s.id} title={s.name} selected={value === s.id} onPress={() => choose(s.id, s.uri)} />)}
      </Wrap>
      {own && <Row><Txt v="small" color={c.dim} style={{ flex: 1 }}>{isIos && !own.notificationName ? t.soundLongIos : own.name}</Txt><IconButton name="trash" label={t.removeSound} color={c.bad} onPress={() => { onChange('aurora'); void deleteSound(own.id); }} /></Row>}
      {error && <Txt v="small" color={c.bad}>{t.soundFailed}</Txt>}
      <Button kind="soft" icon="plus" title={t.addSound} onPress={() => void add()} />
    </View>
  );
}
