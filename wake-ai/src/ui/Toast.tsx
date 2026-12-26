import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Appear, Touch, Txt } from './kit';
import { radius, space, useT, useTheme } from './theme';

type Note = { text: string; action?: { title: string; run: () => void } };
let show: ((n: Note) => void) | null = null;
/** A short confirmation at the bottom of the screen. Never the only place where something important is said. */
export const toast = (text: string, action?: Note['action']) => show?.({ text, action });

export function ToastHost() {
  const [note, setNote] = useState<Note | null>(null), c = useTheme(), t = useT(), inset = useSafeAreaInsets();
  useEffect(() => { show = setNote; return () => { show = null; }; }, []);
  useEffect(() => { if (!note) return; const id = setTimeout(() => setNote(null), note.action ? 6000 : 3500); return () => clearTimeout(id); }, [note]);
  if (!note) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: space.l, right: space.l, bottom: inset.bottom + 76, alignItems: 'center', direction: t.rtl ? 'rtl' : 'ltr' }}>
      <Appear key={note.text} style={{ width: '100%', maxWidth: 480 }}>
        <View testID="toast" accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ minHeight: 52, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Txt v="small" style={{ flex: 1, paddingVertical: space.m }}>{note.text}</Txt>
          {note.action && <Touch testID="toast-action" label={note.action.title} onPress={() => { note.action?.run(); setNote(null); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: space.s }}><Txt v="strong" color={c.violet}>{note.action.title}</Txt></Touch>}
        </View>
      </Appear>
    </View>
  );
}
