import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

type Sub = { remove(): void };
interface AlarmNative {
  addListener(event: 'onChange', cb: () => void): Sub;
  requestPermission(): Promise<unknown>;
  openSettings(which: string): Promise<void>;
  getReliability(): Promise<Record<string, unknown>>;
  preview(sound: string): Promise<void>;
  stopPreview(): Promise<void>;
  setLevel(level: number): Promise<void>;
  // Android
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
  installSound(uri: string, name: string): Promise<boolean>;
}
interface SpeechNative {
  addListener(event: 'onResult', cb: (e: { text: string; final: boolean }) => void): Sub;
  addListener(event: 'onEnd', cb: (e: { error: 'no_match' | 'permission' | 'language' | 'failed' | null }) => void): Sub;
  isAvailable(): boolean;
  requestPermission(): Promise<{ granted: boolean }>;
  start(locale: string, allowNetwork: boolean): Promise<boolean>;
  stop(): Promise<void>;
}

/** Null on web, which is a development preview only and never rings. */
export const Native = requireOptionalNativeModule<AlarmNative>('WakeAlarm');
export const Speech = requireOptionalNativeModule<SpeechNative>('WakeSpeech');
export const isAndroid = Platform.OS === 'android';
export const isIos = Platform.OS === 'ios';
