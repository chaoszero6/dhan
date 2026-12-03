import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { biometricUnlock, verifyAppPin } from '@/services/appLock';
import { useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { PinPad } from '@/ui/PinPad';
import { Txt } from '@/ui/primitives';
import { useTheme } from '@/ui/theme';

export default function Lock() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const setLocked = useApp((s) => s.setLocked);
  const biometric = useApp((s) => s.settings.biometric);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = () => {
    haptic.success();
    setLocked(false);
    router.replace('/');
  };
  const bio = async () => {
    if (await biometricUnlock()) done();
  };
  useEffect(() => {
    if (biometric) bio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, paddingTop: insets.top + 60, alignItems: 'center' }}>
      <Animated.View entering={FadeIn.duration(150)} style={{ alignItems: 'center', marginBottom: 30 }}>
        <Txt style={{ fontSize: 44 }}>🪷</Txt>
        <Txt variant="h1">Dhan</Txt>
      </Animated.View>
      <PinPad
        title="Enter your PIN"
        busy={busy}
        error={error}
        extraKey={biometric ? { label: '👆', onPress: bio } : undefined}
        onComplete={async (pin) => {
          setBusy(true);
          setError(null);
          const ok = await verifyAppPin(pin);
          setBusy(false);
          if (ok) done();
          else setError('Wrong PIN');
        }}
      />
    </View>
  );
}
