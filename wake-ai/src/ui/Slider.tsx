import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Row, Txt } from './kit';
import { space, useT, useTheme } from './theme';

/** 0 to 1 unless told otherwise. Drag, tap, or adjust with a screen reader. */
export function Slider({ label, value, onChange, min = 0, max = 1, testID }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; testID?: string }) {
  const c = useTheme(), t = useT(), [w, setW] = useState(1), start = useRef(0);
  const k = (value - min) / (max - min), set = (x: number) => onChange(min + Math.max(0, Math.min(1, x)) * (max - min));
  const at = (x: number) => set(t.rtl ? 1 - x / w : x / w);
  return (
    <View style={{ gap: 2 }}>
      <Row><Txt v="small" style={{ flex: 1 }}>{label}</Txt><Txt v="small" color={c.dim}>{`${Math.round(k * 100)}%`}</Txt></Row>
      <View testID={testID} accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(k * 100) }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={e => set(k + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1))}
        onLayout={e => setW(e.nativeEvent.layout.width || 1)} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={e => { start.current = e.nativeEvent.pageX - e.nativeEvent.locationX; at(e.nativeEvent.locationX); }} onResponderMove={e => at(e.nativeEvent.pageX - start.current)} style={{ height: 44, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: c.raised }}><View style={{ height: 6, borderRadius: 3, width: `${k * 100}%`, backgroundColor: c.violet }} /></View>
        <View pointerEvents="none" style={{ position: 'absolute', start: `${k * 100}%`, marginStart: -space.m, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: c.line }} />
      </View>
    </View>
  );
}
