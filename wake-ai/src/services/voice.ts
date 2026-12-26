import * as Tts from 'expo-speech';
import { strings } from '../i18n';
import { getState } from './store';

let token = 0;
/** Speaks on the device. A new sentence replaces the current one; resolves when it is over or was interrupted. */
export function say(text: string): Promise<void> {
  const { prefs } = getState();
  if (!prefs.speak || !text) return Promise.resolve();
  const mine = ++token;
  return new Promise(done => {
    // Some engines never report the end; do not leave the conversation hanging.
    const guard = setTimeout(done, 1500 + text.length * 120), end = () => { if (mine === token) { clearTimeout(guard); done(); } };
    void Tts.stop().catch(() => {});
    try { Tts.speak(text, { language: strings(prefs.language).speech, rate: 1, onDone: end, onStopped: end, onError: end }); } catch { end(); }
  });
}
export const hush = () => { token++; void Tts.stop().catch(() => {}); };
