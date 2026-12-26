import { useCallback, useEffect, useRef, useState } from 'react';
import { hush } from '../services/voice';
import { Speech, speechOverNetwork } from '../services/native';
import { useT } from '../ui/theme';

export type ListenError = 'permission' | 'language' | 'missing' | null;
/** Microphone to text. Starting to listen silences the app's own voice, so the user can cut in. */
export function useListen(onSentence: (text: string) => void) {
  const t = useT(), [listening, setListening] = useState(false), [heard, setHeard] = useState(''), [error, setError] = useState<ListenError>(null);
  const cb = useRef(onSentence), last = useRef(''), on = useRef(false);
  useEffect(() => { cb.current = onSentence; });
  const finish = useCallback((e: { error: string | null }) => {
    if (!on.current) return;
    on.current = false; setListening(false); setHeard('');
    const said = last.current.trim(); last.current = '';
    if (said) cb.current(said); else if (e.error === 'permission' || e.error === 'language') setError(e.error);
  }, []);
  useEffect(() => {
    if (!Speech) return;
    const a = Speech.addListener('onResult', e => { if (!on.current) return; last.current = e.text; setHeard(e.text); });
    const b = Speech.addListener('onEnd', finish);
    return () => { on.current = false; a.remove(); b.remove(); void Speech?.stop().catch(() => {}); };
  }, [finish]);
  const start = useCallback(async (network = speechOverNetwork.allowed) => {
    speechOverNetwork.allowed = network; hush(); setError(null);
    if (!Speech?.isAvailable()) return setError('missing');
    if (!(await Speech.requestPermission().catch(() => null))?.granted) return setError('permission');
    last.current = ''; on.current = true; setHeard(''); setListening(true);
    try { await Speech.start(t.speech, network); } catch { on.current = false; setListening(false); setError('language'); }
  }, [t.speech]);
  /** Not every platform reports an end after a manual stop, so what was heard is used either way. */
  const stop = useCallback(() => { void Speech?.stop().catch(() => {}); setTimeout(() => finish({ error: null }), 500); }, [finish]);
  return { listening, heard, error, start, stop };
}
