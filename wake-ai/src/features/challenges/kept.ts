import { createContext, useCallback, useContext, useState } from 'react';

/**
 * Challenge progress lives outside the components. Android may rebuild the window at any moment
 * (font size, display or theme change), and nobody should have to start over because of that.
 */
export type Bag = Record<string, unknown>;
export const Kept = createContext<Bag>({});

let current: { id: string; bag: Bag } = { id: '', bag: {} };
/** The same bag for the same ring; a new ring starts clean. */
export function bagFor(id: string): Bag {
  if (current.id !== id) current = { id, bag: {} };
  return current.bag;
}

export function useKept<T>(key: string, initial: () => T): [T, (v: T) => void] {
  const bag = useContext(Kept);
  const [value, setValue] = useState<T>(() => { if (!(key in bag)) bag[key] = initial(); return bag[key] as T; });
  const set = useCallback((v: T) => { bag[key] = v; setValue(v); }, [bag, key]);
  return [value, set];
}
