import { CameraView } from 'expo-camera';
import { useMemo, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { matchFeatures, NEEDED } from '../../domain/photo';
import { discard } from '../../services/files';
import { analyse, shrink } from '../../services/picture';
import { useStore } from '../../services/store';
import { buzz, Button, Row, Txt } from '../../ui/kit';
import { radius, space, useT, useTheme } from '../../ui/theme';
import { CameraGate } from './PoseCamera';
import type { ChallengeProps } from './props';

const pause = () => new Promise(r => setTimeout(r, 40));
/** Takes one picture and hands over a small copy; the original is deleted at once. */
export function Snapper({ onShot, busy, children }: { onShot: (jpeg: string) => Promise<void>; busy: boolean; children?: React.ReactNode }) {
  const t = useT(), c = useTheme(), camera = useRef<CameraView>(null), [ready, setReady] = useState(false), [failed, setFailed] = useState(false);
  const shoot = async () => {
    try {
      const p = await camera.current?.takePictureAsync({ quality: 0.6, shutterSound: false });
      if (!p) return;
      const small = await shrink(p.uri);
      discard(p.uri); setFailed(false);
      await onShot(small);
    } catch { setFailed(true); }
  };
  return (
    <CameraGate>
      <View style={{ flex: 1, gap: space.m }}>
        <View style={{ flex: 1, minHeight: 300, borderRadius: radius.l, overflow: 'hidden', backgroundColor: '#000' }}><CameraView ref={camera} style={{ flex: 1 }} facing="back" onCameraReady={() => setReady(true)} onMountError={() => setFailed(true)} />{children}</View>
        {failed && <Txt v="small" color={c.bad} center>{t.cameraFailed}</Txt>}
        <Button icon="camera" testID="take-photo" title={busy ? t.comparing : t.takePhoto} disabled={busy || !ready} onPress={() => void shoot()} />
      </View>
    </CameraGate>
  );
}

export function PhotoChallenge({ config, onDone, active }: ChallengeProps) {
  const t = useT(), c = useTheme(), { prefs } = useStore(), all = prefs['device.photos'], saved = all.find(p => p.id === config.ref) ?? all[all.length - 1];
  const ref = useMemo(() => (saved ? analyse(saved.jpeg).features : []), [saved]);
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), mistakes = useRef(0), done = useRef(false);
  if (!saved) return null; // the runner has already switched to maths
  const compare = async (jpeg: string) => {
    if (done.current) return;
    setBusy(true); active(); await pause(); // let "comparing" appear before the work starts
    try {
      const shot = analyse(jpeg), m = matchFeatures(ref, shot.features);
      if (m.ok) { done.current = true; buzz(true); return onDone(mistakes.current); }
      mistakes.current++; buzz(false); setNote(shot.light < 28 ? t.photoDark : m.inliers >= NEEDED * 0.55 ? t.photoNear : t.photoNo);
    } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, gap: space.m }}>
      <Row><Image accessibilityLabel={t.refPicture} source={{ uri: `data:image/jpeg;base64,${saved.jpeg}` }} style={{ width: 84, height: 84, borderRadius: radius.m }} /><View style={{ flex: 1 }}><Txt v="heading">{t.photoFind(saved.name)}</Txt><Txt v="small" color={note ? c.warn : c.dim} accessibilityLiveRegion="polite" testID="photo-note">{note || t.photoPrivacy}</Txt></View></Row>
      <Snapper onShot={compare} busy={busy} />
    </View>
  );
}
