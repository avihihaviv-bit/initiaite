import { getDocumentAsync } from 'expo-document-picker';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SOUND_GROUPS } from '../domain/sounds';
import { discard, importSound } from '../services/files';
import { isIos, Native } from '../services/native';
import { addSound, deleteSound, useStore } from '../services/store';
import { Button, Chip, IconButton, Row, Txt, Wrap } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

/** Choosing a sound plays it. `soft` lists only what suits a gentle wake-up. */
export function SoundPicker({ value, onChange, soft }: { value: string; onChange: (id: string) => void; soft?: boolean }) {
  const t = useT(), c = useTheme(), { sounds } = useStore();
  const [error, setError] = useState(false), [playing, setPlaying] = useState(false);
  const stop = () => { setPlaying(false); void Native?.stopPreview().catch(() => {}); };
  useEffect(() => () => { void Native?.stopPreview().catch(() => {}); }, []);
  useEffect(() => { if (!playing) return; const id = setTimeout(stop, 20_000); return () => clearTimeout(id); }, [playing, value]);
  const choose = (id: string, uri: string) => { onChange(id); if (playing && id === value) return stop(); Native?.preview(uri).then(() => { setError(false); setPlaying(true); }, () => setError(true)); };
  const add = async () => {
    const r = await getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true, base64: false });
    const picked = r.assets?.[0];
    if (!picked) return;
    try {
      await Native?.preview(picked.uri); // refuse files this phone cannot decode
      const s = await importSound(picked.uri, picked.name);
      await addSound({ ...s, name: picked.name.replace(/\.[a-z0-9]+$/i, '') });
      onChange(s.id); setError(false); setPlaying(true);
    } catch { setError(true); }
  };
  const own = sounds.find(s => s.id === value);
  return (
    <View style={{ gap: space.m }}>
      {(Object.keys(SOUND_GROUPS) as (keyof typeof SOUND_GROUPS)[]).filter(g => !soft || g === 'gentle' || g === 'nature').map(g => (
        <View key={g} style={{ gap: space.s }}><Txt v="small" color={c.dim}>{t.soundGroups[g]}</Txt><Wrap>{SOUND_GROUPS[g].map(s => <Chip key={s} testID={`sound-${s}`} icon={value === s && playing ? 'stop' : undefined} title={t.sounds[s] ?? s} selected={value === s} onPress={() => choose(s, s)} />)}</Wrap></View>
      ))}
      {sounds.length > 0 && <View style={{ gap: space.s }}><Txt v="small" color={c.dim}>{t.ownSounds}</Txt><Wrap>{sounds.map(s => <Chip key={s.id} icon={value === s.id && playing ? 'stop' : undefined} title={s.name} selected={value === s.id} onPress={() => choose(s.id, s.uri)} />)}</Wrap></View>}
      {own && <Row><Txt v="small" color={c.dim} style={{ flex: 1 }}>{isIos && !own.notificationName ? t.soundLongIos : own.name}</Txt><IconButton name="trash" label={t.removeSound} color={c.bad} onPress={() => { stop(); onChange(soft ? 'dawn' : 'aurora'); discard(own.uri); void deleteSound(own.id); }} /></Row>}
      {error && <Txt v="small" color={c.bad}>{t.soundFailed}</Txt>}
      <Button kind="soft" icon="plus" title={t.addSound} onPress={() => void add()} testID="add-sound" />
      <Txt v="small" color={c.faint}>{t.streaming}</Txt>
    </View>
  );
}
