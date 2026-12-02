import { router } from 'expo-router';
import { View } from 'react-native';

import { formatINR, formatINRShort } from '@/engine/format';
import { requiredSip } from '@/engine/sip';
import { GOAL_KINDS } from '@/features/goals';
import { useApp } from '@/store';
import { useFinancialState } from '@/store/derived';
import { Ring } from '@/ui/charts';
import { EmptyState, Screen } from '@/ui/layout';
import { FadeUp } from '@/ui/motion';
import { Badge, Button, Card, Row, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

export default function Goals() {
  const t = useTheme();
  const rates = useApp((s) => s.rates);
  const { state } = useFinancialState();
  return (
    <Screen title="Goals" subtitle="Give every rupee a job" back>
      {state.goals.length === 0 ? (
        <EmptyState icon="🎯" title="No goals yet" detail="Add what you’re saving for — Dhan works out the inflation-adjusted cost and the SIP you need." action={{ label: 'Add a goal', onPress: () => router.push('/goals/new') }} />
      ) : (
        state.goals
          .sort((a, b) => a.yearsLeft - b.yearsLeft)
          .map((g, i) => {
            const k = GOAL_KINDS.find((x) => x.value === g.goal.kind);
            const rate = g.yearsLeft <= 3 ? rates.fd : g.yearsLeft <= 7 ? 9 : rates.equityFlexi;
            const sip = requiredSip(g.targetFuture, rate, Math.max(1, g.yearsLeft), g.yearsLeft > 3 ? 10 : 0, g.saved);
            return (
              <FadeUp key={g.goal.id} index={i}>
                <Card style={{ marginBottom: space.md }} onPress={() => router.push(`/goals/${g.goal.id}`)}>
                  <Row gap={space.lg}>
                    <Ring pct={g.progressPct} size={72} thickness={7} color={g.progressPct >= 100 ? t.good : t.primary}>
                      <Txt style={{ fontSize: 22 }}>{k?.icon}</Txt>
                    </Ring>
                    <View style={{ flex: 1 }}>
                      <Txt variant="h3">{g.goal.name}</Txt>
                      <Txt variant="small" dim>{g.goal.targetYear} · {formatINRShort(g.targetFuture)} needed (today {formatINRShort(g.goal.targetToday)})</Txt>
                      <Txt variant="small" style={{ marginTop: 4 }}>Saved {formatINRShort(g.saved)} · {Math.round(g.progressPct)}%</Txt>
                      {g.progressPct < 100 ? <Txt variant="small" color={t.primary} style={{ fontWeight: '700', marginTop: 2 }}>SIP {formatINR(sip)}/mo{g.yearsLeft > 3 ? ' (10% step-up)' : ''}</Txt> : <Badge label="Funded 🎉" tone="good" />}
                    </View>
                  </Row>
                </Card>
              </FadeUp>
            );
          })
      )}
      {state.goals.length ? <Button title="Add goal" kind="secondary" onPress={() => router.push('/goals/new')} /> : null}
    </Screen>
  );
}
