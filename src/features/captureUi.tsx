import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { spendCapture } from '@/native/spendCapture';
import { backfillSms, type CaptureStats } from '@/services/capture';
import { haptic } from '@/ui/haptics';
import { useToast } from '@/ui/layout';
import { AnimatedNumber } from '@/ui/motion';
import { Badge, Button, Card, Chip, Row, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

/** Shared by Settings and the onboarding wizard. */
export function useCapturePermissions() {
  const native = spendCapture();
  const [sms, setSms] = useState(false);
  const [notif, setNotif] = useState(false);
  const refresh = useCallback(async () => {
    if (!native) return;
    setSms(await native.hasSmsPermission());
    setNotif(await native.isNotificationAccessGranted());
  }, [native]);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearTimeout(first);
      sub.remove();
    };
  }, [refresh]);
  return { native, sms, notif, refresh };
}

export function BackfillPanel({ onDone }: { onDone?: (s: CaptureStats) => void }) {
  const t = useTheme();
  const toast = useToast();
  const [months, setMonths] = useState(3);
  const [running, setRunning] = useState(false);
  const [stats, setStats] = useState<CaptureStats | null>(null);
  return (
    <View style={{ gap: space.md }}>
      <Row gap={8}>
        {[1, 3, 6].map((m) => (
          <Chip key={m} label={`${m} month${m > 1 ? 's' : ''}`} selected={months === m} onPress={() => setMonths(m)} />
        ))}
      </Row>
      <Button
        title={running ? 'Reading messages…' : stats ? 'Scan again' : `Find spends from last ${months} months`}
        loading={running}
        onPress={async () => {
          setRunning(true);
          try {
            const s = await backfillSms(months);
            if (s) {
              setStats(s);
              haptic.success();
              onDone?.(s);
            }
          } catch (e) {
            toast((e as Error).message);
          } finally {
            setRunning(false);
          }
        }}
      />
      {stats ? (
        <Animated.View entering={FadeInDown.duration(180)}>
          <Card style={{ backgroundColor: t.primarySoft, borderColor: 'transparent' }}>
            <Row gap={space.lg}>
              <View>
                <AnimatedNumber value={stats.added} format={(n) => String(Math.round(n))} style={{ fontSize: 30, fontWeight: '800', color: t.text }} />
                <Txt variant="small" dim>spends found</Txt>
              </View>
              <View>
                <AnimatedNumber value={stats.accounts.length} format={(n) => String(Math.round(n))} style={{ fontSize: 30, fontWeight: '800', color: t.text }} />
                <Txt variant="small" dim>accounts / cards</Txt>
              </View>
            </Row>
            <Txt variant="small" dim style={{ marginTop: 8 }}>
              Read {stats.read} bank messages · {stats.duplicates} duplicates merged · {stats.skipped} OTP/promo skipped
            </Txt>
            {stats.accounts.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {stats.accounts.map((a) => (
                  <Badge key={a} label={a} />
                ))}
              </View>
            ) : null}
          </Card>
        </Animated.View>
      ) : null}
    </View>
  );
}

