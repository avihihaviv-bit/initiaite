import { Camera } from 'expo-camera';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { COUNT_OPTIONS, DEFAULT_COUNT, HAS_DIFFICULTY } from '../domain/challenges';
import { CHALLENGE_KINDS, type ChallengeConfig, type ChallengeKind, type Difficulty } from '../domain/types';
import { Speech } from '../services/native';
import { useStore } from '../services/store';
import { Button, Chip, Field, Txt, Wrap } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

/** Asked when a challenge is chosen, so nobody meets a permission dialog half asleep. */
export async function preparePermissions(kind: ChallengeKind) {
  if (['pushups', 'squats', 'head', 'qr'].includes(kind)) await Camera.requestCameraPermissionsAsync().catch(() => {});
  if (kind === 'voice') await Speech?.requestPermission().catch(() => {});
}

export function ChallengePicker({ value, onChange }: { value: ChallengeConfig; onChange: (c: ChallengeConfig) => void }) {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore();
  const counts = COUNT_OPTIONS[value.kind];
  const kinds = CHALLENGE_KINDS.filter(k => k !== 'custom' || value.kind === 'custom' || prefs.challenge.kind === 'custom');
  const fav = (k: ChallengeKind) => (prefs.favourites.includes(k) ? 0 : 1);
  const ordered = [...kinds].sort((a, b) => fav(a) - fav(b));
  const choose = (kind: ChallengeKind) => {
    if (kind === value.kind) return;
    void preparePermissions(kind);
    onChange(kind === prefs.challenge.kind ? prefs.challenge : { kind, difficulty: value.difficulty, count: DEFAULT_COUNT[kind] });
  };
  return (
    <View style={{ gap: space.m }}>
      <Wrap>{ordered.map(k => <Chip key={k} testID={`kind-${k}`} icon={k} title={k === 'custom' && value.spec ? value.spec.title : t.kinds[k]} selected={value.kind === k} onPress={() => choose(k)} />)}</Wrap>
      <Txt v="small" color={c.dim}>{t.kindHints[value.kind]}</Txt>
      {HAS_DIFFICULTY.includes(value.kind) && <><Txt v="strong">{t.difficulty}</Txt><Wrap>{(['easy', 'medium', 'hard'] as Difficulty[]).map(d => <Chip key={d} title={t.difficulties[d]} selected={value.difficulty === d} onPress={() => onChange({ ...value, difficulty: d })} />)}</Wrap></>}
      {counts && <><Txt v="strong">{t.howMany}</Txt><Wrap>{counts.map(n => <Chip key={n} title={String(n)} selected={value.count === n} onPress={() => onChange({ ...value, count: n })} />)}</Wrap></>}
      {value.kind === 'voice' && <Field label={t.phrase} value={value.phrase ?? ''} placeholder={prefs.phrase || t.defaultPhrase} maxLength={120} onChangeText={phrase => onChange({ ...value, phrase })} />}
      {value.kind === 'qr' && <><Txt v="small" color={prefs['device.qr'] ? c.good : c.warn}>{prefs['device.qr'] ? t.qrSaved : t.qrMissing}</Txt><Button kind="soft" icon="qr" title={prefs['device.qr'] ? t.qrReplace : t.setupQr} onPress={() => router.push('/qr')} /></>}
    </View>
  );
}
