import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cubicBezier, FadeInDown, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './Icon';
import { radius, space, useT, useTheme } from './theme';

const SIZE = {
  hero: { fontSize: 84, lineHeight: 92, fontWeight: '200', letterSpacing: -2 }, big: { fontSize: 44, lineHeight: 50, fontWeight: '300', letterSpacing: -1 },
  title: { fontSize: 28, lineHeight: 35, fontWeight: '700' }, heading: { fontSize: 19, lineHeight: 25, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' }, strong: { fontSize: 16, lineHeight: 22, fontWeight: '600' }, small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
} as const satisfies Record<string, TextStyle>;

export function Txt({ v = 'body', color, center, style, children, ...rest }: { v?: keyof typeof SIZE; color?: string; center?: boolean; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number; testID?: string; accessibilityLiveRegion?: 'polite'; adjustsFontSizeToFit?: boolean }) {
  const c = useTheme(), t = useT();
  return <Text {...rest} maxFontSizeMultiplier={v === 'hero' || v === 'big' ? 1.1 : 1.6} style={[SIZE[v], { color: color ?? c.text, writingDirection: t.rtl ? 'rtl' : 'ltr', fontVariant: ['tabular-nums'] }, center && { textAlign: 'center' }, style]}>{children}</Text>;
}
/** Times and codes read left to right in every language. */
export const Ltr = ({ v, color, style, children, testID, start }: { /** Hug the reading-start edge of a card. */ start?: boolean; v?: keyof typeof SIZE; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; testID?: string }) => (
  <Txt v={v} color={color} testID={testID} style={[{ writingDirection: 'ltr' }, start && { alignSelf: 'flex-start' }, style]}>{children}</Txt>
);

export const tap = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); };
export const buzz = (ok: boolean) => { if (Platform.OS !== 'web') void Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {}); };

const EASE = cubicBezier(0.23, 1, 0.32, 1);
/** New content arriving: a step, a reply, a result. `pop` is for the rare moment worth celebrating. */
export function Appear({ children, pop, delay = 0, style }: { children: ReactNode; pop?: boolean; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const enter = pop ? ZoomIn.springify().duration(400).dampingRatio(0.8).withInitialValues({ transform: [{ scale: 0.9 }] }) : FadeInDown.duration(220).withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] });
  // On the web, entering animations take the element out of the layout and siblings overlap.
  if (Platform.OS === 'web') return <Animated.View style={[{ animationName: { from: { opacity: 0 }, to: { opacity: 1 } }, animationDuration: 200, animationDelay: delay, animationFillMode: 'backwards' }, style]}>{children}</Animated.View>;
  // With animations switched off in the phone's settings the card must simply be there: an entering animation left it invisible.
  if (reduced) return <View style={style}>{children}</View>;
  return <Animated.View entering={enter.delay(delay)} style={style}>{children}</Animated.View>;
}

export function Touch({ onPress, children, style, label, disabled, testID, role = 'button', selected, expanded, onLongPress }: { expanded?: boolean; onPress?: () => void; onLongPress?: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; label?: string; disabled?: boolean; testID?: string; role?: 'button' | 'radio' | 'checkbox' | 'tab'; selected?: boolean }) {
  const [down, setDown] = useState(false), reduced = useReducedMotion();
  // `flex` belongs to the outer pressable; on the inner view it would collapse an explicit height.
  const { flex, ...inner } = StyleSheet.flatten(style) ?? {};
  return (
    <Pressable testID={testID} accessibilityRole={role} accessibilityLabel={label} accessibilityState={{ disabled: !!disabled, selected, expanded, checked: role === 'button' ? undefined : selected }} disabled={disabled}
      onPressIn={() => setDown(true)} onPressOut={() => setDown(false)} onLongPress={onLongPress} onPress={() => { tap(); onPress?.(); }} style={flex ? { flex } : undefined}>
      <Animated.View style={[inner, !!flex && { flexGrow: 1 }, { transform: [{ scale: down && !reduced ? 0.97 : 1 }], opacity: disabled ? 0.45 : down && reduced ? 0.8 : 1, transitionProperty: ['transform', 'opacity'], transitionDuration: 130, transitionTimingFunction: EASE }]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Screen({ title, back, right, children, scroll = true, glow, footer }: { title?: string; back?: boolean; right?: ReactNode; children: ReactNode; scroll?: boolean; glow?: boolean; footer?: ReactNode }) {
  const c = useTheme(), t = useT(), inset = useSafeAreaInsets(), router = useRouter();
  const body = <View style={{ paddingHorizontal: space.l, paddingBottom: space.xxl, gap: space.l, flexGrow: 1, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, direction: t.rtl ? 'rtl' : 'ltr' }}>
      {glow && <LinearGradient colors={[...c.glow]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 420 }} />}
      <View style={{ paddingTop: inset.top + space.s, paddingHorizontal: space.l, paddingBottom: space.s, minHeight: 56 + inset.top, flexDirection: 'row', alignItems: 'center', gap: space.s, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
        {back && <IconButton name={t.rtl ? 'forward' : 'backward'} label={t.back} testID="back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />}
        <View style={{ flex: 1 }}>{title ? <Txt v={back ? 'heading' : 'title'}>{title}</Txt> : null}</View>
        {right}
      </View>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {footer && <View style={{ paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(inset.bottom, space.l), borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{footer}</View>}
    </View>
  );
}

export function Card({ children, style, onPress, label, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string; testID?: string }) {
  const c = useTheme();
  const s: StyleProp<ViewStyle> = [{ backgroundColor: c.card, borderRadius: radius.l, padding: space.l, gap: space.s }, !c.isDark && { borderWidth: 1, borderColor: c.line }, style];
  return onPress ? <Touch onPress={onPress} style={s} label={label} testID={testID}>{children}</Touch> : <View style={s} testID={testID}>{children}</View>;
}
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.m }, style]}>{children}</View>;

export function Button({ title, onPress, kind = 'primary', icon, disabled, testID, style }: { title: string; onPress: () => void; kind?: 'primary' | 'soft' | 'danger' | 'plain'; icon?: IconName; disabled?: boolean; testID?: string; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const ink = kind === 'primary' ? c.onAccent : kind === 'danger' ? c.bad : kind === 'plain' ? c.dim : c.text;
  return (
    <Touch onPress={onPress} disabled={disabled} label={title} testID={testID} style={[{ minHeight: 54, borderRadius: radius.m, paddingHorizontal: space.l, paddingVertical: space.m, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, backgroundColor: kind === 'primary' ? c.button : kind === 'plain' ? 'transparent' : c.raised }, style]}>
      {icon && <Icon name={icon} size={20} color={ink} />}
      <Txt v="strong" color={ink} center style={{ flexShrink: 1 }}>{title}</Txt>
    </Touch>
  );
}
export function IconButton({ name, label, onPress, color, testID, filled }: { name: IconName; label: string; onPress: () => void; color?: string; testID?: string; filled?: boolean }) {
  const c = useTheme();
  return <Touch onPress={onPress} label={label} testID={testID} style={{ width: 46, height: 46, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? c.button : c.raised }}><Icon name={name} color={filled ? c.onAccent : color ?? c.text} size={21} /></Touch>;
}
export function Chip({ title, selected, onPress, icon, testID, role = 'radio' }: { title: string; selected?: boolean; onPress: () => void; icon?: IconName; testID?: string; role?: 'radio' | 'checkbox' | 'button' }) {
  const c = useTheme();
  return (
    <Touch onPress={onPress} role={role} selected={selected} label={title} testID={testID} style={{ minHeight: 44, borderRadius: radius.full, paddingHorizontal: space.l, flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: selected ? c.button : c.raised }}>
      {icon && <Icon name={icon} size={18} color={selected ? c.onAccent : c.dim} />}
      <Txt v="small" color={selected ? c.onAccent : c.text} style={{ fontWeight: '600' }}>{title}</Txt>
    </Touch>
  );
}
export const Wrap = ({ children }: { children: ReactNode }) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{children}</View>;
export function Toggle({ value, onChange, label, testID }: { value: boolean; onChange: (v: boolean) => void; label: string; testID?: string }) {
  const c = useTheme();
  // react-native-web's switch draws its thumb on the wrong side in right-to-left pages.
  if (Platform.OS === 'web') return (
    <Pressable testID={testID} accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} aria-checked={value} hitSlop={8} onPress={() => { tap(); onChange(!value); }} style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: value ? c.button : c.line, alignItems: value ? 'flex-end' : 'flex-start' }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} />
    </Pressable>
  );
  return <Switch testID={testID} accessibilityLabel={label} value={value} onValueChange={v => { tap(); onChange(v); }} trackColor={{ true: c.button, false: c.line }} thumbColor="#FFFFFF" ios_backgroundColor={c.line} />;
}
export function Setting({ title, hint, children, onPress, testID }: { title: string; hint?: string; children?: ReactNode; onPress?: () => void; testID?: string }) {
  const c = useTheme(), t = useT();
  const inner = (
    <Row style={{ minHeight: 48 }}>
      <View style={{ flex: 1 }}><Txt v="strong">{title}</Txt>{hint ? <Txt v="small" color={c.dim}>{hint}</Txt> : null}</View>
      {children ?? (onPress && <Icon name={t.rtl ? 'backward' : 'forward'} size={18} color={c.faint} />)}
    </Row>
  );
  return onPress ? <Touch onPress={onPress} label={title} testID={testID}>{inner}</Touch> : inner;
}
/** One line that says the current choice and opens to change it, so a long form stays short. */
export function Fold({ title, value, icon, children, testID, first }: { title: string; value: string; icon: IconName; children: ReactNode; testID: string; first?: boolean }) {
  const c = useTheme(), [open, setOpen] = useState(false);
  return (
    <View style={!first && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
      <Touch testID={testID} label={`${title}: ${value}`} expanded={open} onPress={() => setOpen(!open)}>
        <Row style={{ minHeight: 60 }}><Icon name={icon} size={20} color={open ? c.violet : c.dim} /><Txt v="strong">{title}</Txt><View style={{ flex: 1, alignItems: 'flex-end' }}><Txt v="small" color={c.dim} numberOfLines={1}>{value}</Txt></View>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}><Icon name="forward" size={16} color={c.faint} /></View></Row>
      </Touch>
      {open && <View style={{ gap: space.m, paddingBottom: space.l, paddingTop: space.s }}>{children}</View>}
    </View>
  );
}
export function Field({ label, style, ...p }: TextInputProps & { label: string }) {
  const c = useTheme(), t = useT();
  return <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={c.faint} {...p} style={[{ minHeight: 50, borderRadius: radius.m, paddingHorizontal: space.l, paddingVertical: space.m, backgroundColor: c.raised, color: c.text, fontSize: 16, textAlign: t.rtl ? 'right' : 'left', writingDirection: t.rtl ? 'rtl' : 'ltr' }, style]} />;
}
export function Progress({ value, color }: { value: number; color?: string }) {
  const c = useTheme();
  return <View style={{ height: 6, borderRadius: 3, backgroundColor: c.raised, overflow: 'hidden' }}><Animated.View style={{ position: 'absolute', start: 0, transitionProperty: 'width', transitionDuration: 200, transitionTimingFunction: EASE, height: 6, borderRadius: 3, width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color ?? c.violet }} /></View>;
}
export function Dialog({ visible, title, body, confirm, danger, onConfirm, onCancel }: { visible: boolean; title: string; body?: string; confirm: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const c = useTheme(), t = useT();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: '#000A', justifyContent: 'center', padding: space.xl, direction: t.rtl ? 'rtl' : 'ltr' }}>
        <View accessibilityViewIsModal style={{ backgroundColor: c.card, borderRadius: radius.l, padding: space.xl, gap: space.l, width: '100%', maxWidth: 420, alignSelf: 'center' }}>
          <Txt v="heading">{title}</Txt>
          {body ? <Txt color={c.dim}>{body}</Txt> : null}
          <Row><Button title={t.cancel} kind="soft" onPress={onCancel} style={{ flex: 1 }} /><Button testID="dialog-confirm" title={confirm} kind={danger ? 'danger' : 'primary'} onPress={onConfirm} style={{ flex: 1 }} /></Row>
        </View>
      </View>
    </Modal>
  );
}
export function Empty({ icon, title, body, children }: { icon: IconName; title: string; body: string; children?: ReactNode }) {
  const c = useTheme();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.m, paddingVertical: 48 }}><Icon name={icon} size={44} color={c.faint} /><Txt v="heading" center>{title}</Txt><Txt color={c.dim} center style={{ maxWidth: 320 }}>{body}</Txt>{children}</View>;
}
