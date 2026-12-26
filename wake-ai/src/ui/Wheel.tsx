import { useEffect, useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { tap, Ltr } from './kit';
import { useTheme } from './theme';

const ITEM = 58;
/** Snapping number picker. Adjustable by screen readers. */
export function Wheel({ count, value, onChange, label, format = n => String(n).padStart(2, '0'), testID }: { count: number; value: number; onChange: (n: number) => void; label: string; format?: (n: number) => string; testID?: string }) {
  const c = useTheme(), ref = useRef<ScrollViewInstance>(null), last = useRef(value), settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  // While it turns by itself it passes other numbers; those are not a choice.
  const own = useRef(0);
  useEffect(() => { if (last.current !== value) { last.current = value; own.current = Date.now() + 900; clearTimeout(settle.current); ref.current?.scrollTo({ y: value * ITEM, animated: true }); } }, [value]);
  useEffect(() => () => clearTimeout(settle.current), []);
  const read = (y: number) => {
    if (Date.now() < own.current) return;
    const n = Math.max(0, Math.min(count - 1, Math.round(y / ITEM)));
    if (n !== last.current) { last.current = n; tap(); onChange(n); }
  };
  const step = (d: number) => onChange((value + d + count) % count);
  return (
    <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: count - 1, now: value, text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)} style={{ height: ITEM * 3, width: 104 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: ITEM, left: 0, right: 0, height: ITEM, borderRadius: 16, backgroundColor: c.raised }} />
      <ScrollView ref={ref} nestedScrollEnabled showsVerticalScrollIndicator={false} snapToInterval={ITEM} decelerationRate="fast" scrollEventThrottle={32}
        contentOffset={{ x: 0, y: value * ITEM }} contentContainerStyle={{ paddingVertical: ITEM }} onLayout={() => ref.current?.scrollTo({ y: last.current * ITEM, animated: false })}
        onScroll={e => { const y = e.nativeEvent.contentOffset.y; clearTimeout(settle.current); settle.current = setTimeout(() => read(y), 90); }}
        onScrollBeginDrag={() => { own.current = 0; }} onTouchStart={() => { own.current = 0; }}
        onMomentumScrollEnd={e => read(e.nativeEvent.contentOffset.y)}>
        {Array.from({ length: count }, (_, n) => (
          <View key={n} style={{ height: ITEM, alignItems: 'center', justifyContent: 'center' }}><Ltr v="big" color={n === value ? c.text : c.faint} style={{ fontSize: 40, lineHeight: 48 }}>{format(n)}</Ltr></View>
        ))}
      </ScrollView>
    </View>
  );
}
