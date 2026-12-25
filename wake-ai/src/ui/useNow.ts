import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let id: ReturnType<typeof setTimeout>;
    // Line up with the wall clock so a minute change shows on time.
    const tick = () => { setNow(new Date()); id = setTimeout(tick, everyMs - (Date.now() % everyMs)); };
    tick();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') { clearTimeout(id); tick(); } });
    return () => { clearTimeout(id); sub.remove(); };
  }, [everyMs]);
  return now;
}
