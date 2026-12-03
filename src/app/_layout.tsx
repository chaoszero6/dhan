import '@/crypto/polyfill';

import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useApp } from '@/store';
import { runRecurring } from '@/services/recurring';
import { drainCaptureQueue } from '@/services/capture';
import { rescheduleReminders } from '@/services/notifications';
import { syncNow } from '@/sync/engine';
import { ToastHost } from '@/ui/layout';
import { useTheme } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const load = useApp((s) => s.load);
  const loaded = useApp((s) => s.loaded);
  const onboarded = useApp((s) => s.settings.onboarded);
  const appLock = useApp((s) => s.settings.appLock);
  const locked = useApp((s) => s.locked);
  const setLocked = useApp((s) => s.setLocked);
  const segments = useSegments();
  const t = useTheme();

  useEffect(() => {
    load().finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, [load]);

  // Route gate: onboarding first, then lock screen
  useEffect(() => {
    if (!loaded) return;
    const first = segments[0] as string | undefined;
    if (!onboarded && first !== 'onboarding' && first !== 'backup') router.replace('/onboarding');
    else if (onboarded && locked && first !== 'lock') router.replace('/lock');
  }, [loaded, onboarded, locked, segments]);

  // Lock when app goes to background; process captured spends + recurring entries when it returns
  useEffect(() => {
    if (!loaded) return;
    runRecurring().catch(() => {});
    drainCaptureQueue().catch(() => {});
    rescheduleReminders().catch(() => {});
    // background sync on open (silent; errors surface in Settings → Sync)
    if (useApp.getState().settings.syncProvider !== 'none') syncNow().catch(() => {});
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background' && appLock) setLocked(true);
      if (st === 'active') drainCaptureQueue().catch(() => {});
    });
    return () => sub.remove();
  }, [loaded, appLock, setLocked]);

  return (
    <SafeAreaProvider>
      <ToastHost>
        <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
        <View style={{ flex: 1, backgroundColor: t.bg }}>
          {loaded ? (
            <Stack screenOptions={{ headerShown: false, animation: 'fade', animationDuration: 200, contentStyle: { backgroundColor: t.bg } }}>
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="lock" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="expense/[id]" options={{ presentation: 'modal', animation: 'fade_from_bottom', animationDuration: 200 }} />
            </Stack>
          ) : null}
        </View>
      </ToastHost>
    </SafeAreaProvider>
  );
}
