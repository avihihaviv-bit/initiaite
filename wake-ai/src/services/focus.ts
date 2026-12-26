import { randomUUID } from 'expo-crypto';
import type { FocusRule } from '../domain/focus';
import { Blocker } from './native';
import { getState, setPref } from './store';

export const canBlock = !!Blocker;
export async function saveRules(rules: FocusRule[]) {
  // Sessions that are over have nothing left to do.
  const now = Date.now(), keep = rules.filter(r => r.end === null || r.end > now);
  await setPref('device.focus', keep);
  await Blocker?.setRules(JSON.stringify(keep));
}
export const newRule = (p: Partial<FocusRule>): FocusRule => ({ id: randomUUID(), name: '', apps: [], enabled: true, days: [], from: 0, to: 0, start: null, end: null, ...p });
export const addRule = (r: FocusRule) => saveRules([...getState().prefs['device.focus'].filter(x => x.id !== r.id), r]);
export const removeRule = (id: string) => saveRules(getState().prefs['device.focus'].filter(x => x.id !== id));
/** After start-up, so a restored or erased phone and the blocker always agree. */
export const syncRules = () => saveRules(getState().prefs['device.focus']);
