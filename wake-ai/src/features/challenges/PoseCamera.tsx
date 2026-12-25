import { useCameraPermissions } from 'expo-camera';
import { requireNativeView } from 'expo';
import { useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { Linking, Platform, View, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { MIN_CONFIDENCE, type Landmark } from '../../domain/pose';
import { Button, Empty, IconButton } from '../../ui/kit';
import { radius, space, useT, useTheme } from '../../ui/theme';

interface PoseEvent { points: number[]; aspect: number; t: number }
type NativeProps = ViewProps & { facing: 'front' | 'back'; onPose: (e: NativeSyntheticEvent<PoseEvent>) => void; onFailure: (e: NativeSyntheticEvent<{ message: string }>) => void };
const NativePose: ComponentType<NativeProps> | null = Platform.OS === 'web' ? null : requireNativeView<NativeProps>('WakePose');

const BONES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
export const toLandmarks = (p: number[]): Landmark[] | null =>
  p.length < 99 ? null : Array.from({ length: 33 }, (_, i) => ({ x: p[i * 3] as number, y: p[i * 3 + 1] as number, v: p[i * 3 + 2] as number }));

export function CameraGate({ children, onUnavailable }: { children: ReactNode; onUnavailable?: ReactNode }) {
  const t = useT();
  const [permission, request] = useCameraPermissions();
  if (!permission) return null;
  if (permission.granted) return children;
  return (
    <Empty icon="camera" title={t.cameraNeeded} body={t.cameraPrivacy}>
      <Button title={t.allowCamera} testID="allow-camera" onPress={() => void (permission.canAskAgain ? request() : Linking.openSettings())} />
      {onUnavailable}
    </Empty>
  );
}

/** Live camera with a skeleton overlay. Mirrors only what is drawn; the landmarks stay unmirrored. */
export function PoseCamera({ onFrame, children }: { onFrame: (lm: Landmark[] | null, t: number, aspect: number) => void; children?: ReactNode }) {
  const c = useTheme(), t = useT();
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [size, setSize] = useState({ w: 1, h: 1 });
  const [frame, setFrame] = useState<{ lm: Landmark[]; aspect: number } | null>(null);
  const [failed, setFailed] = useState(!NativePose);
  const map = useMemo(() => {
    if (!frame) return null;
    // Same "cover" crop as the preview.
    const scale = Math.max(size.w / frame.aspect, size.h);
    const w = scale * frame.aspect, dx = (size.w - w) / 2, dy = (size.h - scale) / 2;
    return (p: Landmark) => ({ x: dx + (facing === 'front' ? 1 - p.x : p.x) * w, y: dy + p.y * scale });
  }, [frame, size, facing]);
  if (failed || !NativePose) return <View testID="pose-failed"><Empty icon="camera" title={t.cameraFailed} body={t.cantDoHint} /></View>;
  const seen = (i: number) => { const p = frame?.lm[i]; return p && p.v >= MIN_CONFIDENCE && map ? map(p) : null; };
  return (
    <View style={{ flex: 1, minHeight: 320, borderRadius: radius.l, overflow: 'hidden', backgroundColor: '#000' }} onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <NativePose style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} facing={facing} onFailure={() => setFailed(true)}
        onPose={({ nativeEvent: e }) => { const lm = toLandmarks(e.points); setFrame(lm ? { lm, aspect: e.aspect } : null); onFrame(lm, e.t, e.aspect); }} />
      <Svg pointerEvents="none" style={{ position: 'absolute' }} width={size.w} height={size.h}>
        {BONES.map(([a, b]) => { const p = seen(a), q = seen(b); return p && q ? <Line key={`${a}-${b}`} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={c.cyan} strokeWidth={5} strokeLinecap="round" /> : null; })}
        {[0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map(i => { const p = seen(i); return p ? <Circle key={i} cx={p.x} cy={p.y} r={6} fill="#fff" /> : null; })}
      </Svg>
      <View style={{ position: 'absolute', top: space.m, end: space.m }}><IconButton name="camera" label={t.switchCamera} onPress={() => setFacing(f => (f === 'front' ? 'back' : 'front'))} /></View>
      {children}
    </View>
  );
}
