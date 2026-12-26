import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { decode } from 'jpeg-js';
import { brightness, features, toGray, type Feature } from '../domain/photo';

const bytes = (base64: string) => Uint8Array.from(atob(base64), c => c.charCodeAt(0));
/** A small copy; the full picture is not kept. */
export async function shrink(uri: string, width = 320): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const { base64 } = await image.saveAsync({ base64: true, compress: 0.8, format: SaveFormat.JPEG });
  if (!base64) throw new Error('no image data');
  return base64.replace(/^data:[^,]*,/, '');
}
export async function resized(uri: string, width: number): Promise<string> { return (await (await ImageManipulator.manipulate(uri).resize({ width }).renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG })).uri; }
export function analyse(jpeg: string): { features: Feature[]; light: number } {
  const { data, width, height } = decode(bytes(jpeg), { useTArray: true }), gray = toGray(data, width, height);
  return { features: features(gray), light: brightness(gray) };
}
