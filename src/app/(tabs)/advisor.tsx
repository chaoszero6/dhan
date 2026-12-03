import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

import { adviseAmount, type AdviceKind, type AdviceResult } from '@/engine/advisor';
import { formatINR, formatINRShort } from '@/engine/format';
import { ARTICLES } from '@/features/learn';
import { useApp } from '@/store';
import { useFinancialState } from '@/store/derived';
import { Legend, Ring } from '@/ui/charts';
import { haptic } from '@/ui/haptics';
import { AmountField } from '@/ui/inputs';
import { Screen, Section } from '@/ui/layout';
import { FadeUp, Meter } from '@/ui/motion';
import { Badge, Button, Card, Chip, Pressy, Row, Segmented, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

const KIND_ICON: Record<AdviceKind, string> = { debt: '💳', emergency: '🛟', insurance: '🛡️', short_goal: '🎯', equity: '📈', debt_fund: '🏛️', gold: '🪙', tax: '🧾', retirement: '👴', liquid: '💧' };

export default function Advisor() {
  const t = useTheme();
  const rates = useApp((s) => s.rates);
  const { state, health, actions } = useFinancialState();
  const [amount, setAmount] = useState(10000);
  const [freq, setFreq] = useState<'once' | 'monthly'>('once');
  const [horizon, setHorizon] = useState<'soon' | 'mid' | 'long'>('long');
  const [result, setResult] = useState<AdviceResult | null>(null);

  const ask = () => {
    if (amount <= 0) return;
    haptic.light();
    setResult(adviseAmount(amount, state, { rates, isMonthly: freq === 'monthly', horizonYears: horizon === 'soon' ? 0.5 : horizon === 'mid' ? 2 : undefined }));
  };

  const colorFor = (i: number) => t.seriesList[i % 6];

  return (
    <Screen title="Advisor" subtitle="Personal guidance from your own numbers">
      <FadeUp>
        <Card>
          <Txt variant="h2">I have…</Txt>
          <View style={{ marginTop: space.md, gap: space.md }}>
            <AmountField value={amount} onChange={(v) => { setAmount(v); setResult(null); }} large />
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              {[5000, 10000, 25000, 100000, 500000].map((v) => (
                <Chip key={v} label={formatINRShort(v)} selected={amount === v} onPress={() => { setAmount(v); setResult(null); }} />
              ))}
            </Row>
            <Segmented options={[{ value: 'once', label: 'One-time' }, { value: 'monthly', label: 'Every month' }]} value={freq} onChange={(v) => { setFreq(v); setResult(null); }} />
            <Txt variant="small" dim style={{ fontWeight: '600' }}>When might you need this money?</Txt>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              <Chip label="Within a year" selected={horizon === 'soon'} onPress={() => { setHorizon('soon'); setResult(null); }} />
              <Chip label="1–3 years" selected={horizon === 'mid'} onPress={() => { setHorizon('mid'); setResult(null); }} />
              <Chip label="Not soon" selected={horizon === 'long'} onPress={() => { setHorizon('long'); setResult(null); }} />
            </Row>
            <Button title="What should I do?" icon="✨" onPress={ask} />
          </View>
        </Card>
      </FadeUp>

      {result ? (
        <Animated.View entering={FadeInDown.duration(180)} layout={LinearTransition.duration(150)}>
          <Section title={`Plan for ${formatINR(result.amount)}${result.isMonthly ? '/month' : ''}`} style={{ marginTop: space.xl }}>
            {/* stacked overview */}
            <View style={{ flexDirection: 'row', height: 14, gap: 2, borderRadius: 4, overflow: 'hidden', marginBottom: 6 }}>
              {result.items.map((it, i) => (
                <Animated.View key={i} entering={FadeIn.duration(150).delay(Math.min(i, 4) * 20)} style={{ flex: it.amount, backgroundColor: colorFor(i) }} />
              ))}
            </View>
            <Legend items={result.items.map((it, i) => ({ label: it.title, color: colorFor(i), value: `${Math.round((it.amount / result.amount) * 100)}%` }))} />
            <View style={{ height: space.md }} />
            {result.items.map((it, i) => (
              <Animated.View key={i} entering={FadeInDown.duration(180).delay(Math.min(i, 4) * 20)}>
                <Card style={{ marginBottom: space.sm }}>
                  <Row align="flex-start">
                    <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colorFor(i) }} />
                    <Txt style={{ fontSize: 22 }}>{KIND_ICON[it.kind]}</Txt>
                    <View style={{ flex: 1 }}>
                      <Row justify="space-between" align="flex-start">
                        <Txt variant="h3" style={{ flex: 1 }}>{it.title}</Txt>
                        <Txt variant="h3" style={{ fontVariant: ['tabular-nums'] }}>{formatINR(it.amount)}</Txt>
                      </Row>
                      <Txt variant="small" color={t.primary} style={{ fontWeight: '600', marginTop: 2 }}>{it.instrument}</Txt>
                      <Txt variant="small" dim style={{ marginTop: 4 }}>{it.why}</Txt>
                    </View>
                  </Row>
                </Card>
              </Animated.View>
            ))}
            {result.warnings.map((w) => (
              <Card key={w} style={{ marginBottom: space.sm, backgroundColor: 'rgba(251,179,21,0.12)' }}>
                <Txt>⚠ {w}</Txt>
              </Card>
            ))}
            <View style={{ marginTop: space.sm, gap: 4 }}>
              {result.assumptions.map((a) => (
                <Txt key={a} variant="tiny" faint>• {a}</Txt>
              ))}
            </View>
          </Section>
        </Animated.View>
      ) : null}

      <Section title="Your health score" style={{ marginTop: space.xl }}>
        <Card>
          <Row gap={space.lg}>
            <Ring pct={health.total} size={100} color={health.total >= 65 ? t.good : health.total >= 45 ? t.warning : t.critical}>
              <Txt variant="h1">{health.total}</Txt>
            </Ring>
            <View style={{ flex: 1 }}>
              <Txt variant="h2">{health.grade}</Txt>
              <Txt variant="small" dim>Weighted from savings, safety net, debt, insurance, diversification and goals.</Txt>
            </View>
          </Row>
          <View style={{ marginTop: space.lg, gap: 14 }}>
            {health.components.map((c) => (
              <View key={c.key} style={{ gap: 5 }}>
                <Row justify="space-between">
                  <Txt style={{ fontWeight: '600' }}>{c.status === 'good' ? '✓' : c.status === 'ok' ? '!' : '⚠'} {c.label}</Txt>
                  <Txt variant="small" dim>{Math.round(c.score)}/100 · weight {c.weight}%</Txt>
                </Row>
                <Meter pct={c.score} color={c.status === 'good' ? t.good : c.status === 'ok' ? t.warning : t.critical} height={6} />
                <Txt variant="tiny" faint>{c.detail}</Txt>
              </View>
            ))}
          </View>
        </Card>
      </Section>

      <Section title="Next best actions">
        {actions.map((a, i) => (
          <FadeUp key={a.id} index={i}>
            <Card style={{ marginBottom: space.sm }} onPress={a.route ? () => router.push(a.route as never) : undefined}>
              <Row align="flex-start">
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: t.primary, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="tiny" color={t.primary} style={{ fontWeight: '800' }}>{i + 1}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="h3">{a.title}</Txt>
                  <Txt variant="small" dim>{a.detail}</Txt>
                </View>
                {a.route ? <Txt variant="h2" faint>›</Txt> : null}
              </Row>
            </Card>
          </FadeUp>
        ))}
      </Section>

      <Section title="Learn" action={{ label: 'Goals', onPress: () => router.push('/goals') }}>
        {ARTICLES.map((a, i) => (
          <FadeUp key={a.id} index={i}>
            <Pressy onPress={() => router.push(`/learn/${a.id}`)} accessibilityRole="button">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: space.md, backgroundColor: t.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: t.border, marginBottom: space.sm }}>
                <Txt style={{ fontSize: 26 }}>{a.icon}</Txt>
                <View style={{ flex: 1 }}>
                  <Txt variant="h3">{a.title}</Txt>
                  <Txt variant="tiny" faint>{a.minutes} min read</Txt>
                </View>
                <Txt variant="h2" faint>›</Txt>
              </View>
            </Pressy>
          </FadeUp>
        ))}
        <Badge label="Educational guidance — not SEBI-registered investment advice" />
      </Section>
    </Screen>
  );
}
