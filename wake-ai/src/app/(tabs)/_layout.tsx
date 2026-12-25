import { Tabs } from 'expo-router';
import { Icon, type IconName } from '../../ui/Icon';
import { useT, useTheme } from '../../ui/theme';

const TABS: [string, 'home' | 'alarms' | 'challenges' | 'analytics' | 'assistant', IconName][] = [['index', 'home', 'home'], ['alarms', 'alarms', 'alarm'], ['challenges', 'challenges', 'bolt'], ['analytics', 'analytics', 'chart'], ['assistant', 'assistant', 'spark']];
export default function TabLayout() {
  const c = useTheme(), t = useT();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: c.violet, tabBarInactiveTintColor: c.dim, tabBarHideOnKeyboard: true, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' }, tabBarStyle: { backgroundColor: c.card, borderTopColor: c.line, direction: t.rtl ? 'rtl' : 'ltr' }, sceneStyle: { backgroundColor: c.bg } }}>
      {TABS.map(([name, key, icon]) => <Tabs.Screen key={name} name={name} options={{ title: t.tabs[key], tabBarButtonTestID: `tab-${key}`, tabBarIcon: ({ color }) => <Icon name={icon} color={color as string} size={23} /> }} />)}
    </Tabs>
  );
}
