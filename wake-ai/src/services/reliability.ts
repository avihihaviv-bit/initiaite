import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isAndroid, isWeb, Native } from './native';

export interface Check { id: string; ok: boolean; /** Without it the alarm may not ring at all. */ critical: boolean; settings: string }
export interface Reliability { checks: Check[]; ok: boolean; scheduled: number; engine: 'android' | 'alarmkit' | 'notifications' | 'web' }

export async function readReliability(): Promise<Reliability | null> {
  if (!Native) return null;
  const r = await Native.getReliability();
  const is = (k: string) => r[k] === true;
  let checks: Check[], engine: Reliability['engine'];
  if (isWeb) {
    engine = 'web';
    checks = [{ id: 'sound', ok: is('sound'), critical: true, settings: 'sound' }, { id: 'awake', ok: is('awake'), critical: false, settings: 'awake' }];
  } else if (isAndroid) {
    engine = 'android';
    checks = [
      { id: 'notifications', ok: is('notifications'), critical: true, settings: 'notifications' },
      { id: 'exactAlarms', ok: is('exactAlarms'), critical: true, settings: 'exactAlarms' },
      { id: 'volume', ok: (r.alarmVolume as number) >= 0.3, critical: true, settings: 'volume' },
      { id: 'fullScreen', ok: is('fullScreen'), critical: false, settings: 'fullScreen' },
      { id: 'battery', ok: is('batteryUnrestricted'), critical: false, settings: 'battery' },
    ];
  } else {
    engine = r.alarmKit === 'granted' ? 'alarmkit' : 'notifications';
    const needed = engine === 'notifications';
    checks = [
      ...(r.alarmKit === 'unsupported' ? [] : [{ id: 'alarmKit', ok: r.alarmKit === 'granted', critical: true, settings: 'app' }]),
      { id: 'notifications', ok: is('notifications'), critical: needed, settings: 'app' },
      { id: 'notificationSound', ok: is('notificationSound'), critical: needed, settings: 'app' },
      { id: 'timeSensitive', ok: is('timeSensitive'), critical: false, settings: 'app' },
    ];
  }
  return { checks, ok: checks.every(c => c.ok || !c.critical), scheduled: r.scheduled as number, engine };
}
export function useReliability() {
  const [value, setValue] = useState<Reliability | null>(null);
  const refresh = useCallback(() => { readReliability().then(setValue, () => setValue(null)); }, []);
  useEffect(() => {
    refresh();
    const s = AppState.addEventListener('change', a => { if (a === 'active') refresh(); });
    // In the browser any tap may be the one that allows sound.
    const tapped = () => setTimeout(refresh, 500);
    if (isWeb) document.addEventListener('pointerup', tapped);
    return () => { s.remove(); if (isWeb) document.removeEventListener('pointerup', tapped); };
  }, [refresh]);
  return { value, refresh };
}
