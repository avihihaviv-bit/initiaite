import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Modal, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_WALLPAPER } from '../domain/options';
import type { ChallengeConfig, ClockFont, Wallpaper } from '../domain/types';
import { discard, importPicture } from '../services/files';
import { resized } from '../services/picture';
import { setPref, useStore } from '../services/store';
import { clock, dateText } from '../ui/format';
import { Button, Chip, Ltr, Setting, Toggle, Touch, Txt, Wrap } from '../ui/kit';
import { Slider } from '../ui/Slider';
import { radius, space, useT, useTheme } from '../ui/theme';
import { clockStyle, Paper, WALLPAPERS } from '../ui/wallpapers';
import { amount } from '../services/drafts';

/** What the ringing screen shows, also used for the preview so that they cannot drift apart. */
export function RingFace({ w, time, date, title, missions, small }: { w: Wallpaper | null; time: string; date: string; title: string; missions: ChallengeConfig[]; small?: boolean }) {
  const t = useT(), c = useTheme(), k = small ? 0.42 : 1, ink = w ? '#fff' : c.text, soft = w ? '#E4E8FF' : c.dim, style = clockStyle(w?.font ?? 'light', w?.size ?? 'l');
  const active = missions.filter(m => m.kind !== 'none');
  return (
    <View style={{ alignItems: 'center', gap: space.m * k }}>
      <Ltr v="hero" testID={small ? undefined : 'ring-clock'} color={ink} style={{ ...style, fontSize: style.fontSize * k * (time.length > 5 ? 0.72 : 1), lineHeight: style.lineHeight * k }}>{time}</Ltr>
      <Txt v={small ? 'small' : 'body'} color={soft}>{date}</Txt>
      <Txt v={small ? 'small' : 'title'} center color={ink}>{title}</Txt>
      {active.length > 0 && (w?.showChallenge ?? true) && <Txt v="small" center color={soft}>{`${active.length > 1 ? `${t.left(active.length)}: ` : ''}${active.map(m => amount(m, t)).join(' · ')}`}</Txt>}
    </View>
  );
}

export function WallpaperPicker({ value, onChange, hour, minute, label, missions }: { value: Wallpaper | null; onChange: (w: Wallpaper | null) => void; hour: number; minute: number; label: string; missions: ChallengeConfig[] }) {
  const t = useT(), c = useTheme(), inset = useSafeAreaInsets(), { prefs } = useStore(), [full, setFull] = useState(false), [failed, setFailed] = useState(false);
  const set = (p: Partial<Wallpaper>) => onChange({ ...(value ?? DEFAULT_WALLPAPER), ...p }), own = value?.image.startsWith('own:') ? prefs['device.wallpapers'].find(x => `own:${x.id}` === value.image) : undefined;
  const face = (small?: boolean) => <RingFace small={small} w={value} time={clock(hour, minute, prefs.clock24)} date={dateText(new Date(), t)} title={label || t.timeToWake} missions={missions} />;
  const add = async () => {
    try {
      const r = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 }), picked = r.assets?.[0];
      if (!picked) return;
      const kept = await importPicture(await resized(picked.uri, Math.min(1280, picked.width || 1280)));
      await setPref('device.wallpapers', [...prefs['device.wallpapers'], kept]);
      set({ image: `own:${kept.id}`, x: 0.5, y: 0.5, zoom: 1 }); setFailed(false);
    } catch { setFailed(true); }
  };
  const Thumb = ({ image, name }: { image: string | null; name: string }) => { const on = (value?.image ?? null) === image; return (
    <Touch role="radio" selected={on} label={name} testID={`paper-${image ?? 'none'}`} onPress={() => (image ? set({ image }) : onChange(null))} style={{ width: 74, gap: 4 }}>
      <View style={{ height: 112, borderRadius: radius.s, overflow: 'hidden', borderWidth: 3, borderColor: on ? c.violet : 'transparent', backgroundColor: c.raised }}>{image && <Paper thumb w={{ ...DEFAULT_WALLPAPER, image }} />}</View><Txt v="small" center numberOfLines={1} style={{ fontSize: 12 }} color={on ? c.text : c.dim}>{name}</Txt>
    </Touch>); };
  return (
    <View style={{ gap: space.m }}>
      <Wrap><Thumb image={null} name={t.noWallpaper} />{prefs['device.wallpapers'].map(x => <Thumb key={x.id} image={`own:${x.id}`} name={t.ownPhoto} />)}{WALLPAPERS.map(x => <Thumb key={x} image={x} name={t.wallpapers[x] ?? x} />)}</Wrap>
      <Button kind="soft" icon="photo" title={t.addPhoto} testID="add-wallpaper" onPress={() => void add()} />
      <Txt v="small" color={failed ? c.bad : c.dim}>{failed ? t.failed : t.photoStays}</Txt>
      {value && <>
        <View style={{ alignSelf: 'center', width: 170, height: 320, borderRadius: radius.l, overflow: 'hidden', justifyContent: 'center' }}><Paper w={value} />{face(true)}</View>
        {own && <><Slider label={t.zoom} value={value.zoom} min={1} max={3} onChange={zoom => set({ zoom })} />{value.zoom > 1.02 && <><Slider label={t.moveX} value={value.x} onChange={x => set({ x })} /><Slider label={t.moveY} value={value.y} onChange={y => set({ y })} /></>}<Slider label={t.blur} value={value.blur} onChange={blur => set({ blur })} /></>}
        <Slider label={t.dim} value={value.dim} max={0.8} onChange={dim => set({ dim })} testID="paper-dim" />
        <Txt v="strong">{t.clockFont}</Txt><Wrap>{(['light', 'bold', 'serif', 'mono'] as ClockFont[]).map(f => <Chip key={f} title={t.fonts[f] as string} selected={value.font === f} onPress={() => set({ font: f })} />)}</Wrap>
        <Txt v="strong">{t.clockSize}</Txt><Wrap>{(['m', 'l', 'xl'] as const).map(z => <Chip key={z} title={t.sizes[z] as string} selected={value.size === z} onPress={() => set({ size: z })} />)}</Wrap>
        <Setting title={t.showChallenge}><Toggle label={t.showChallenge} value={value.showChallenge} onChange={showChallenge => set({ showChallenge })} /></Setting>
        {own && <Button kind="danger" icon="trash" title={t.deletePhoto} onPress={() => { onChange(null); discard(own.uri); void setPref('device.wallpapers', prefs['device.wallpapers'].filter(x => x.id !== own.id)); }} />}
      </>}
      <Button kind="soft" icon="eye" title={t.previewRing} testID="preview-ring" onPress={() => setFull(true)} />
      <Modal visible={full} animationType="fade" onRequestClose={() => setFull(false)}>
        <View testID="ring-preview" style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl, paddingBottom: inset.bottom + space.xl, direction: t.rtl ? 'rtl' : 'ltr' }}>{value && <Paper w={value} />}<View style={{ flex: 1, justifyContent: 'center' }}>{face()}</View><Button title={t.closePreview} testID="close-preview" onPress={() => setFull(false)} /></View>
      </Modal>
    </View>
  );
}
