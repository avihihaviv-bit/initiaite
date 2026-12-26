import { Camera } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import { ACTIVE, clampCount, COUNT_OPTIONS, DEFAULT_COUNT, GAMES, HAS_DIFFICULTY, isBody, lacksTarget, NEEDS_CAMERA, NO_EFFORT } from '../domain/challenges';
import type { ChallengeConfig, ChallengeKind, Difficulty } from '../domain/types';
import { amount } from '../services/drafts';
import { askMotion } from '../services/motion';
import { Speech } from '../services/native';
import { useStore } from '../services/store';
import { Icon } from '../ui/Icon';
import { Button, Chip, Field, IconButton, Row, Touch, Txt, Wrap } from '../ui/kit';
import { radius, space, useT, useTheme } from '../ui/theme';

/** Asked when a challenge is chosen, so nobody meets a permission dialog half asleep. */
export async function preparePermissions(kind: ChallengeKind) {
  if (NEEDS_CAMERA.includes(kind)) await Camera.requestCameraPermissionsAsync().catch(() => {});
  if (kind === 'steps' || kind === 'shake') await askMotion();
  if (kind === 'voice') await Speech?.requestPermission().catch(() => {});
}
export const KIND_GROUPS: [key: 'groupMind' | 'groupGames' | 'groupBody' | 'groupHome', kinds: ChallengeKind[]][] = [
  ['groupMind', NO_EFFORT.filter(k => k !== 'none' && k !== 'custom')], ['groupGames', GAMES], ['groupBody', ACTIVE.filter(k => isBody(k) || k === 'shake')], ['groupHome', ['photo', 'qr', 'steps']],
];

export function ChallengePicker({ value, onChange, noNone }: { value: ChallengeConfig; onChange: (c: ChallengeConfig) => void; noNone?: boolean }) {
  const t = useT(), c = useTheme(), router = useRouter(), { prefs } = useStore();
  const counts = COUNT_OPTIONS[value.kind], unit = (n: number) => (value.kind === 'plank' ? t.seconds(n) : String(n));
  const choose = (kind: ChallengeKind) => {
    if (kind === value.kind) return;
    void preparePermissions(kind);
    onChange(kind === prefs.challenge.kind ? prefs.challenge : { kind, difficulty: value.difficulty, count: DEFAULT_COUNT[kind] });
  };
  const chip = (k: ChallengeKind) => <Chip key={k} testID={`kind-${k}`} icon={k} title={k === 'custom' ? (value.spec ?? prefs.challenge.spec)?.title ?? t.kinds.custom : t.kinds[k]} selected={value.kind === k} onPress={() => choose(k)} />;
  const custom = value.kind === 'custom' || prefs.challenge.kind === 'custom', saved = value.kind === 'photo' ? prefs['device.photos'] : value.kind === 'qr' ? prefs['device.codes'] : [];
  const step = value.kind === 'steps' || value.kind === 'shake' || value.kind === 'plank' ? 5 : 1, chosen = saved.find(x => x.id === value.ref) ?? saved[saved.length - 1];
  return (
    <View style={{ gap: space.m }}>
      {(!noNone || custom) && <Wrap>{!noNone && chip('none')}{custom && chip('custom')}</Wrap>}
      {KIND_GROUPS.map(([g, kinds]) => <View key={g} style={{ gap: space.s }}><Txt v="small" color={c.dim}>{t[g]}</Txt><Wrap>{kinds.map(chip)}</Wrap></View>)}
      <Txt v="small" color={c.cyan}>{t.kindHints[value.kind]}</Txt>
      {HAS_DIFFICULTY.includes(value.kind) && <><Txt v="strong">{t.difficulty}</Txt><Wrap>{(['easy', 'medium', 'hard'] as Difficulty[]).map(d => <Chip key={d} testID={`level-${d}`} title={t.difficulties[d]} selected={value.difficulty === d} onPress={() => onChange({ ...value, difficulty: d })} />)}</Wrap></>}
      {counts && <><Txt v="strong">{t.howMany}</Txt><Wrap>{counts.map(n => <Chip key={n} title={unit(n)} selected={value.count === n} onPress={() => onChange({ ...value, count: n })} />)}</Wrap>
        <Row><IconButton name="minus" label={t.less} onPress={() => onChange({ ...value, count: clampCount(value.kind, value.count - step) })} /><Txt v="heading" center style={{ minWidth: 72 }} testID="count">{unit(value.count)}</Txt><IconButton name="plus" label={t.moreWord} testID="count-more" onPress={() => onChange({ ...value, count: clampCount(value.kind, value.count + step) })} /></Row></>}
      {value.kind === 'voice' && <Field label={t.phrase} value={value.phrase ?? ''} placeholder={prefs.phrase || t.defaultPhrase} maxLength={120} onChangeText={phrase => onChange({ ...value, phrase })} />}
      {value.kind === 'typing' && <Field label={t.sentence} value={value.phrase ?? ''} placeholder={t.sentences[0]} maxLength={120} onChangeText={phrase => onChange({ ...value, phrase })} />}
      {(value.kind === 'qr' || value.kind === 'photo') && <>
        {value.kind === 'photo' ? <Wrap>{prefs['device.photos'].map(p => <Touch key={p.id} role="radio" selected={chosen?.id === p.id} label={p.name} onPress={() => onChange({ ...value, ref: p.id })} style={{ width: 96, gap: 4 }}><Image source={{ uri: `data:image/jpeg;base64,${p.jpeg}` }} style={{ width: 96, height: 96, borderRadius: radius.m, borderWidth: 3, borderColor: chosen?.id === p.id ? c.violet : 'transparent' }} /><Txt v="small" center numberOfLines={1}>{p.name}</Txt></Touch>)}</Wrap>
          : <Wrap>{prefs['device.codes'].map(p => <Chip key={p.id} icon="qr" title={p.name} selected={chosen?.id === p.id} onPress={() => onChange({ ...value, ref: p.id })} />)}</Wrap>}
        {lacksTarget(value, prefs['device.photos'], prefs['device.codes'], prefs['device.qr']) && <Txt v="small" color={c.warn}>{t.noSaved}</Txt>}
        <Button kind="soft" icon={value.kind === 'qr' ? 'qr' : 'camera'} testID="add-target" title={value.kind === 'qr' ? t.setupQr : t.savePhotoTitle} onPress={() => router.push(value.kind === 'qr' ? '/qr' : '/save-photo')} />
      </>}
    </View>
  );
}

/** The ordered list of challenges of one alarm: the first plus any number of further ones. */
export function MissionList({ first, more, onChange }: { first: ChallengeConfig; more: ChallengeConfig[]; onChange: (first: ChallengeConfig, more: ChallengeConfig[]) => void }) {
  const t = useT(), c = useTheme(), [open, setOpen] = useState(-1), all = [first, ...more];
  const put = (list: ChallengeConfig[]) => { const [a, ...rest] = list; onChange(a ?? { kind: 'none', difficulty: 'easy', count: 0 }, rest); };
  return (
    <View style={{ gap: space.m }}>
      {all.map((m, i) => (
        <View key={i} style={{ gap: space.m, borderRadius: radius.m, backgroundColor: open === i ? 'transparent' : c.raised, padding: open === i ? 0 : space.m }}>
          <Touch expanded={open === i} label={`${t.mission(i + 1)}: ${amount(m, t)}`} testID={`mission-${i}`} onPress={() => setOpen(open === i ? -1 : i)}><Row><Icon name={m.kind} color={c.violet} /><Txt v="strong" style={{ flex: 1 }}>{amount(m, t)}</Txt><View style={{ transform: [{ rotate: open === i ? '-90deg' : '90deg' }] }}><Icon name="forward" size={16} color={c.faint} /></View>{all.length > 1 && <IconButton name="trash" color={c.bad} label={t.removeMission} onPress={() => { put(all.filter((_, k) => k !== i)); setOpen(0); }} />}</Row></Touch>
          {open === i && <ChallengePicker noNone={all.length > 1} value={m} onChange={x => put(all.map((y, k) => (k === i ? x : y)))} />}
        </View>
      ))}
      {all.length < 5 && first.kind !== 'none' && <Button kind="soft" icon="plus" testID="add-mission" title={t.addMission} onPress={() => { put([...all, { kind: all.some(m => m.kind === 'math') ? 'memory' : 'math', difficulty: 'easy', count: 2 }]); setOpen(all.length); }} />}
      {all.length > 1 && <Txt v="small" color={c.dim}>{t.missionsHint}</Txt>}
    </View>
  );
}
