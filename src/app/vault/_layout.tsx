import { Stack } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { lockVault } from '@/services/vault';

function NoCapture() {
  usePreventScreenCapture('vault');
  return null;
}

/** All vault screens: screenshots blocked (Android FLAG_SECURE), vault locks when the app leaves the foreground. */
export default function VaultLayout() {
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') lockVault();
    });
    return () => sub.remove();
  }, []);
  return (
    <>
      {Platform.OS !== 'web' ? <NoCapture /> : null}
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }} />
    </>
  );
}
