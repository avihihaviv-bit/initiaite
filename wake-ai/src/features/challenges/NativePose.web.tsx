import { useEffect, useRef } from 'react';
import type { PoseProps } from './NativePose';

type Point = { x: number; y: number; visibility?: number };
type Landmarker = { detectForVideo(v: HTMLVideoElement, t: number): { landmarks: Point[][] }; close(): void };
// Loaded from this site when first needed: it is large, and the bundler must not touch it.
const load = new Function('u', 'return import(u)') as (u: string) => Promise<{ FilesetResolver: { forVisionTasks(base: string): Promise<unknown> }; PoseLandmarker: { createFromOptions(files: unknown, o: object): Promise<Landmarker> } }>;
let model: Promise<Landmarker> | null = null;
async function create(): Promise<Landmarker> {
  const { FilesetResolver, PoseLandmarker } = await load('/mediapipe/vision_bundle.mjs'), files = await FilesetResolver.forVisionTasks('/mediapipe');
  const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: '/mediapipe/pose_landmarker_lite.task', delegate }, runningMode: 'VIDEO', numPoses: 1 });
  try { return await make('GPU'); } catch { return make('CPU'); }
}

/** The same events as the native view. The picture is analysed in the page and goes nowhere. */
export function NativePose({ facing, onPose, onFailure }: PoseProps) {
  const video = useRef<HTMLVideoElement>(null), cb = useRef({ onPose, onFailure });
  useEffect(() => { cb.current = { onPose, onFailure }; });
  useEffect(() => {
    let alive = true, stream: MediaStream | null = null, timer: ReturnType<typeof setTimeout>, last = 0;
    const el = video.current as HTMLVideoElement;
    const run = async () => {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing === 'front' ? 'user' : 'environment', width: { ideal: 640 }, height: { ideal: 480 } } });
      if (!alive) return stream.getTracks().forEach(t => t.stop());
      el.srcObject = stream; await el.play();
      const pose = await (model ??= create().catch(e => { model = null; throw e; }));
      const step = () => {
        if (!alive) return;
        const t = Math.max(last + 1, Math.round(performance.now())); last = t;
        if (el.videoWidth) {
          const lm = pose.detectForVideo(el, t).landmarks[0] ?? [];
          cb.current.onPose({ nativeEvent: { points: lm.flatMap(p => [p.x, p.y, p.visibility ?? 1]), aspect: el.videoWidth / el.videoHeight, t } });
        }
        timer = setTimeout(step, Math.max(8, 55 - (performance.now() - t)));
      };
      step();
    };
    run().catch(e => { if (alive) cb.current.onFailure({ nativeEvent: { message: String(e) } }); });
    return () => { alive = false; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [facing]);
  return <video ref={video} playsInline muted style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: facing === 'front' ? 'scaleX(-1)' : undefined }} />;
}
