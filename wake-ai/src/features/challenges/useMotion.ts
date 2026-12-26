import { useEffect, useRef, useState } from 'react';
import { watchMotion, type Motion } from '../../services/motion';

/** True when nothing has been measured for two seconds: no sensor, or no permission yet. */
export function useMotion(cb: (m: Motion) => void): boolean {
  const [missing, setMissing] = useState(false), latest = useRef(cb);
  useEffect(() => { latest.current = cb; });
  useEffect(() => {
    let seen = false;
    const stop = watchMotion(m => { if (!seen) { seen = true; setMissing(false); } latest.current(m); }), id = setTimeout(() => setMissing(!seen), 2000);
    return () => { clearTimeout(id); stop(); };
  }, []);
  return missing;
}
