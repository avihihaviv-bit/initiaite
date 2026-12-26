import { Accelerometer } from 'expo-sensors';

export type Motion = { x: number; y: number; z: number };
/** Acceleration in g, 50 times a second. */
export function watchMotion(cb: (m: Motion) => void): () => void { Accelerometer.setUpdateInterval(20); const s = Accelerometer.addListener(cb); return () => s.remove(); }
/** The phone needs no permission for this. */
export const askMotion = async () => {};
