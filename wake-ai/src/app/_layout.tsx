import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AwakeScreen, RingScreen } from '../features/RingScreen';
import type { Ring } from '../domain/ring';
import { startCloud } from '../services/cloud';
import { boot, clearUnlocked, useStore } from '../services/store';
import { Button, Empty, Txt } from '../ui/kit';
import { space, useT, useTheme } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  const { ready, error, ring, prefs, snoozed } = useStore(), c = useTheme(), t = useT();
  const [awake, setAwake] = useState<Ring | null>(null), last = useRef<Ring | null>(null);
  useEffect(() => { void boot().then(startCloud).catch(() => {}); }, []);
  useEffect(() => { if (ready || error || ring) void SplashScreen.hideAsync(); }, [ready, error, ring]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.bg); }, [c.bg]);
  useEffect(() => {
    if (last.current && !ring && !snoozed) setAwake(last.current);
    last.current = ring;
  }, [ring, snoozed]);
  return (
    <SafeAreaProvider>
      <StatusBar style={c.isDark ? 'light' : 'dark'} />
      {error ? <View style={{ flex: 1, backgroundColor: c.bg, padding: space.xl }}><Empty icon="warning" title={t.startupFailed} body={error}><Button title={t.retry} onPress={() => void boot()} /></Empty></View>
        : ring ? <RingScreen key={`${ring.alarmId}${ring.scheduledAt}${ring.snoozes}`} ring={ring} />
          : awake ? <AwakeScreen ring={awake} onClose={() => { setAwake(null); clearUnlocked(); }} />
            : ready ? <>
              {Platform.OS === 'web' && <View style={{ backgroundColor: c.raised, padding: space.s }}><Txt v="small" color={c.warn} center>{t.webPreview}</Txt></View>}
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
                <Stack.Protected guard={!prefs.onboarded}><Stack.Screen name="onboarding" options={{ animation: 'fade' }} /></Stack.Protected>
                <Stack.Protected guard={prefs.onboarded}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="alarm/[id]" options={{ presentation: 'modal' }} />
                  {['play/[kind]', 'history', 'settings', 'reliability', 'qr'].map(n => <Stack.Screen key={n} name={n} />)}
                </Stack.Protected>
              </Stack>
            </> : <View style={{ flex: 1, backgroundColor: c.bg }} />}
    </SafeAreaProvider>
  );
}
