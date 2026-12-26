import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AwakeScreen, RingScreen } from '../features/RingScreen';
import { NightBar } from '../features/NightBar';
import { syncRules } from '../services/focus';
import { startCloud } from '../services/cloud';
import { boot, clearFinished, useStore } from '../services/store';
import { Button, Empty } from '../ui/kit';
import { ToastHost } from '../ui/Toast';
import { space, useT, useTheme } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  const { ready, error, ring, prefs, finished } = useStore(), c = useTheme(), t = useT();
  useEffect(() => { void boot().then(() => Promise.all([startCloud(), syncRules()])).catch(() => {}); }, []);
  useEffect(() => { if (ready || error || ring) void SplashScreen.hideAsync(); }, [ready, error, ring]);
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.bg); }, [c.bg]);
  return (
    <SafeAreaProvider>
      <StatusBar style={c.isDark ? 'light' : 'dark'} />
      {error ? <View style={{ flex: 1, backgroundColor: c.bg, padding: space.xl }}><Empty icon="warning" title={t.startupFailed} body={error}><Button title={t.retry} onPress={() => void boot()} /></Empty></View>
        : ring ? <RingScreen key={`${ring.alarmId}${ring.scheduledAt}${ring.snoozes}`} ring={ring} />
          : finished ? <AwakeScreen ring={finished} onClose={clearFinished} />
            : ready ? <>
              <NightBar />
              <View style={{ flex: 1, minHeight: 0 }}>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
                <Stack.Protected guard={!prefs.onboarded}><Stack.Screen name="onboarding" options={{ animation: 'fade' }} /></Stack.Protected>
                <Stack.Protected guard={prefs.onboarded}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="alarm/[id]" options={{ presentation: 'modal' }} />
                  {['play/[kind]', 'history', 'settings', 'reliability', 'qr', 'save-photo', 'voice', 'focus', 'clock', 'sounds', 'wallpapers'].map(n => <Stack.Screen key={n} name={n} />)}
                </Stack.Protected>
              </Stack>
              <ToastHost />
              </View>
            </> : <View style={{ flex: 1, backgroundColor: c.bg }} />}
    </SafeAreaProvider>
  );
}
