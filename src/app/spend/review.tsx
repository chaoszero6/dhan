import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOutLeft, LinearTransition } from 'react-native-reanimated';

import { CATEGORY_MAP, categoryLabel } from '@/engine/budget';
import { formatINR } from '@/engine/format';
import { useApp, useLive } from '@/store';
import { haptic } from '@/ui/haptics';
import { EmptyState, Screen } from '@/ui/layout';
import { Badge, Button, Card, Pressy, Row, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

export default function ReviewInbox() {
  const t = useTheme();
  const expenses = useLive('expenses');
  const upsert = useApp((s) => s.upsert);
  const upsertMany = useApp((s) => s.upsertMany);
  const pending = useMemo(() => expenses.filter((e) => e.status === 'pending').sort((a, b) => b.date.localeCompare(a.date)), [expenses]);

  return (
    <Screen title="Review spends" subtitle="Found in your bank SMS & payment notifications" back>
      {pending.length === 0 ? (
        <EmptyState icon="✨" title="All caught up" detail="New spends detected on your phone will show up here for a quick check." action={{ label: 'Back', onPress: () => router.back() }} />
      ) : (
        <>
          <Button
            title={`Confirm all ${pending.length}`}
            icon="✓"
            onPress={async () => {
              haptic.success();
              await upsertMany('expenses', pending.map((e) => ({ ...e, status: 'confirmed' as const })));
            }}
            style={{ marginBottom: space.lg }}
          />
          {pending.map((e, i) => (
            <Animated.View key={e.id} entering={FadeInDown.duration(180).delay(Math.min(i, 4) * 20)} exiting={FadeOutLeft.duration(150)} layout={LinearTransition.duration(150)}>
              <Card style={{ marginBottom: space.sm }}>
                <Row align="flex-start">
                  <View style={{ width: 42, height: 42, borderRadius: radius.md, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt style={{ fontSize: 20 }}>{CATEGORY_MAP[e.category]?.icon ?? '•'}</Txt>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3" numberOfLines={1}>{e.merchant ?? 'Unknown payee'}</Txt>
                    <Txt variant="small" dim>
                      {new Date(e.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      {e.account ? ` · A/c ••${e.account}` : ''} · {e.source === 'sms' ? 'SMS' : 'Notification'}
                    </Txt>
                    <Row gap={6} style={{ marginTop: 6 }}>
                      <Badge label={categoryLabel(e.category)} tone="primary" />
                      {e.linkedHoldingId || e.linkedLiabilityId ? <Badge label="Matched to your SIP/EMI" tone="good" /> : null}
                      {(e.confidence ?? 0) < 0.6 ? <Badge label="Unsure" tone="warning" /> : null}
                    </Row>
                  </View>
                  <Txt variant="h3" style={{ fontVariant: ['tabular-nums'] }}>{formatINR(e.amount)}</Txt>
                </Row>
                <Row gap={8} style={{ marginTop: space.md }}>
                  <Pressy style={{ flex: 1 }} onPress={async () => { haptic.success(); await upsert('expenses', { ...e, status: 'confirmed' }); }} accessibilityLabel="Confirm">
                    <View style={{ backgroundColor: t.primary, borderRadius: radius.pill, paddingVertical: 10, alignItems: 'center' }}>
                      <Txt color={t.primaryText} style={{ fontWeight: '700' }}>✓ Looks right</Txt>
                    </View>
                  </Pressy>
                  <Pressy style={{ flex: 1 }} onPress={() => router.push(`/expense/${e.id}`)} accessibilityLabel="Edit">
                    <View style={{ backgroundColor: t.surfaceAlt, borderRadius: radius.pill, paddingVertical: 10, alignItems: 'center' }}>
                      <Txt style={{ fontWeight: '700' }}>Edit</Txt>
                    </View>
                  </Pressy>
                  <Pressy onPress={async () => { haptic.tap(); await upsert('expenses', { ...e, status: 'ignored' }); }} accessibilityLabel="Ignore">
                    <View style={{ backgroundColor: t.surfaceAlt, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' }}>
                      <Txt dim style={{ fontWeight: '700' }}>Ignore</Txt>
                    </View>
                  </Pressy>
                </Row>
              </Card>
            </Animated.View>
          ))}
        </>
      )}
    </Screen>
  );
}
