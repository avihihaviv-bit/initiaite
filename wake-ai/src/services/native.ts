import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type Sub = { remove(): void };
export interface AlarmNative {
  addListener(event: 'onChange', cb: () => void): Sub;
  requestPermission(): Promise<unknown>;
  openSettings(which: string): Promise<void>;
  getReliability(): Promise<Record<string, unknown>>;
  preview(sound: string): Promise<void>;
  stopPreview(): Promise<void>;
  setLevel(level: number): Promise<void>;
  /** Volume of the preview, for trying out the gentle rise. */
  previewLevel(level: number): Promise<void>;
  stopPre(): Promise<void>;
  // Android
  getPre(): string | null;
  setBedtime(json: string | null): Promise<void>;
  setAlarms(json: string): Promise<string>;
  getRinging(): string | null;
  getSnoozed(): string | null;
  finishRinging(): Promise<boolean>;
  snooze(): Promise<boolean>;
  cancelSnooze(): Promise<void>;
  getEvents(): Promise<string>;
  acknowledgeEvents(ids: string[]): Promise<void>;
  // iOS
  schedule(json: string): Promise<'alarmkit' | 'notifications'>;
  startRinging(sound: string, gentle: boolean): Promise<void>;
  stopRinging(): Promise<void>;
  /** Gentle sound rising between two moments; `every` minutes for chimes, 0 for continuous. */
  startPre(sound: string, from: number, start: number, main: number, every: number): Promise<void>;
  installSound(uri: string, name: string): Promise<boolean>;
}
export interface SpeechNative {
  addListener(event: 'onResult', cb: (e: { text: string; final: boolean }) => void): Sub;
  addListener(event: 'onEnd', cb: (e: { error: 'no_match' | 'permission' | 'language' | 'failed' | null }) => void): Sub;
  isAvailable(): boolean;
  requestPermission(): Promise<{ granted: boolean }>;
  start(locale: string, allowNetwork: boolean): Promise<boolean>;
  stop(): Promise<void>;
}

export interface FocusNative {
  status(): Promise<{ usage: boolean; overlay: boolean; active: boolean }>;
  openSettings(which: 'usage' | 'overlay'): Promise<void>;
  listApps(): Promise<{ id: string; name: string; icon: string | null }[]>;
  setRules(json: string): Promise<void>;
}
/** The browser version replaces this file with native.web.ts. */
export const Native = requireOptionalNativeModule<AlarmNative>('WakeAlarm');
export const Speech = requireOptionalNativeModule<SpeechNative>('WakeSpeech');
/** Android only: iOS allows blocking apps only with an entitlement that Apple grants per developer. */
export const Blocker = requireOptionalNativeModule<FocusNative>('WakeFocus');
export const isAndroid = Platform.OS === 'android';
export const isIos = Platform.OS === 'ios';
export const isWeb = false;
/** Browser only: keeps the page running through the night. */
export const keepAwake = async (_on: boolean): Promise<boolean> => false;
/** The user agreed, until the app is closed, that speech may be recognised by the platform's online service. */
export const speechOverNetwork = { allowed: false };
