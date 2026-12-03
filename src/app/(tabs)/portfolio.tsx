import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

import { ASSET_CLASS_LABEL, HOLDING_LABEL, classOfHolding } from '@/engine/allocation';
import { formatINR, formatINRShort } from '@/engine/format';
import { stepUpSip } from '@/engine/sip';
import { HOLDING_GROUPS, HOLDING_ICON } from '@/features/holdingFields';
import { INSURANCE_KINDS } from '@/features/InsuranceForm';
import { LIABILITY_TYPES } from '@/features/LiabilityForm';
import { useLive } from '@/store';
import { useFinancialState } from '@/store/derived';
import { EmptyState, ListRow, Screen, Section } from '@/ui/layout';
import { FadeUp, Meter } from '@/ui/motion';
import { Badge, Button, Card, Row, Segmented, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

type Tab = 'assets' | 'loans' | 'cover';

export default function Portfolio() {
  const t = useTheme();
  const holdings = useLive('holdings');
  const liabilities = useLive('liabilities');
  const insurance = useLive('insurance');
  const { state } = useFinancialState();
  const [tab, setTab] = useState<Tab>('assets');

  const groups = useMemo(
    () =>
      HOLDING_GROUPS.map((g) => {
        const items = holdings.filter((h) => g.types.includes(h.type)).sort((a, b) => b.currentValue - a.currentValue);
        return { ...g, items, total: items.reduce((s, h) => s + h.currentValue, 0) };
      }).filter((g) => g.items.length),
    [holdings],
  );
  const sips = holdings.filter((h) => h.type === 'sip' && h.meta.monthlyAmount);
  const sipMonthly = sips.reduce((s, h) => s + (h.meta.monthlyAmount ?? 0), 0);
  const sip10 = sips.reduce((s, h) => s + stepUpSip(h.meta.monthlyAmount ?? 0, h.meta.expectedReturnPct ?? 12, 10, { kind: 'pct', value: h.meta.stepUpPct ?? 0 }, h.currentValue).value, 0);
  const totalAssets = holdings.reduce((s, h) => s + h.currentValue, 0);
  const totalInvested = holdings.reduce((s, h) => s + h.investedAmount, 0);
  const gain = totalAssets - totalInvested;

  return (
    <Screen title="Wealth" subtitle="Everything you own, owe and are protected by">
      <Segmented
        options={[
          { value: 'assets', label: `Assets (${holdings.length})` },
          { value: 'loans', label: `Loans (${liabilities.length})` },
          { value: 'cover', label: `Insurance (${insurance.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      <View style={{ height: space.lg }} />

      {tab === 'assets' ? (
        <Animated.View entering={FadeIn.duration(180)} key="a">
          {holdings.length === 0 ? (
            <EmptyState icon="💼" title="Track what you own" detail="Bank balance, SIPs, stocks, gold schemes, chits, PF, PPF, property — all in one place." action={{ label: 'Add first asset', onPress: () => router.push('/holding/new') }} />
          ) : (
            <>
              <FadeUp>
                <Row gap={space.md}>
                  <Card style={{ flex: 1 }}>
                    <Txt variant="small" dim>Total value</Txt>
                    <Txt variant="h2">{formatINRShort(totalAssets)}</Txt>
                    {totalInvested > 0 ? <Txt variant="small" color={gain >= 0 ? t.goodText : t.criticalText}>{gain >= 0 ? '▲' : '▼'} {formatINRShort(Math.abs(gain))} overall</Txt> : null}
                  </Card>
                  {sipMonthly > 0 ? (
                    <Card style={{ flex: 1 }} onPress={() => router.push('/tools/stepup')}>
                      <Txt variant="small" dim>{sips.length} SIPs · {formatINRShort(sipMonthly)}/mo</Txt>
                      <Txt variant="h2">{formatINRShort(sip10)}</Txt>
                      <Txt variant="small" dim>in 10 years with step-ups</Txt>
                    </Card>
                  ) : null}
                </Row>
              </FadeUp>
              {groups.map((g, gi) => (
                <Section key={g.title} title={g.title} style={{ marginTop: space.xl, marginBottom: 0 }}>
                  <Card padded={false} style={{ paddingHorizontal: space.lg }}>
                    {g.items.map((h, i) => (
                      <Animated.View key={h.id} entering={FadeInDown.duration(180).delay(Math.min(gi + i, 4) * 20)} layout={LinearTransition.duration(150)}>
                        <ListRow
                          icon={HOLDING_ICON[h.type]}
                          color={t.surfaceAlt}
                          title={h.name}
                          subtitle={`${HOLDING_LABEL[h.type]}${h.meta.monthlyAmount ? ` · ${formatINR(h.meta.monthlyAmount)}/mo` : ''}${h.isEmergency ? ' · Emergency' : ''}`}
                          onPress={() => router.push(`/holding/${h.id}`)}
                          right={
                            <View style={{ alignItems: 'flex-end' }}>
                              <Txt variant="h3" style={{ fontVariant: ['tabular-nums'] }}>{formatINRShort(h.currentValue)}</Txt>
                              <Row gap={4}>
                                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: t.series[classOfHolding(h)] }} />
                                <Txt variant="tiny" faint>{ASSET_CLASS_LABEL[classOfHolding(h)]}</Txt>
                              </Row>
                            </View>
                          }
                        />
                      </Animated.View>
                    ))}
                  </Card>
                </Section>
              ))}
              <Button title="Add asset" icon="＋" kind="secondary" style={{ marginTop: space.xl }} onPress={() => router.push('/holding/new')} />
            </>
          )}
        </Animated.View>
      ) : null}

      {tab === 'loans' ? (
        <Animated.View entering={FadeIn.duration(180)} key="l">
          {liabilities.length === 0 ? (
            <EmptyState icon="🎉" title="No loans recorded" detail="Add home, car, personal loans or card dues to see total interest and prepayment savings." action={{ label: 'Add a loan', onPress: () => router.push('/liability/new') }} />
          ) : (
            <>
              <Card>
                <Row justify="space-between">
                  <View>
                    <Txt variant="small" dim>Total outstanding</Txt>
                    <Txt variant="h2">{formatINRShort(state.liabilities)}</Txt>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Txt variant="small" dim>Monthly EMIs</Txt>
                    <Txt variant="h2">{formatINRShort(state.monthlyEmi)}</Txt>
                  </View>
                </Row>
                {state.monthlyIncome > 0 ? (
                  <View style={{ marginTop: 12, gap: 6 }}>
                    <Meter pct={(state.monthlyEmi / state.monthlyIncome) * 100} color={state.monthlyEmi / state.monthlyIncome > 0.4 ? t.critical : state.monthlyEmi / state.monthlyIncome > 0.3 ? t.warning : t.good} />
                    <Txt variant="small" dim>{Math.round((state.monthlyEmi / state.monthlyIncome) * 100)}% of income goes to EMIs (keep under 30–40%)</Txt>
                  </View>
                ) : null}
              </Card>
              <View style={{ height: space.md }} />
              {liabilities
                .sort((a, b) => b.ratePct - a.ratePct)
                .map((l, i) => {
                  const meta = LIABILITY_TYPES.find((x) => x.value === l.type);
                  const paidPct = l.principal > 0 ? (1 - l.outstanding / l.principal) * 100 : 0;
                  return (
                    <FadeUp key={l.id} index={i}>
                      <Card style={{ marginBottom: space.sm }} onPress={() => router.push(`/liability/${l.id}`)}>
                        <Row>
                          <Txt style={{ fontSize: 24 }}>{meta?.icon}</Txt>
                          <View style={{ flex: 1 }}>
                            <Txt variant="h3">{l.name}</Txt>
                            <Txt variant="small" dim>{l.ratePct}% · {l.type === 'credit_card' ? 'revolving' : `${l.monthsLeft} months left`}</Txt>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Txt variant="h3">{formatINRShort(l.outstanding)}</Txt>
                            {l.emi ? <Txt variant="small" dim>{formatINR(l.emi)}/mo</Txt> : null}
                          </View>
                        </Row>
                        {l.ratePct >= 12 ? <View style={{ marginTop: 8 }}><Badge label="High interest — prepay first" tone="critical" /></View> : null}
                        {l.principal > l.outstanding ? <View style={{ marginTop: 10 }}><Meter pct={paidPct} color={t.good} height={6} /></View> : null}
                      </Card>
                    </FadeUp>
                  );
                })}
              <Row gap={space.sm} style={{ marginTop: space.md }}>
                <View style={{ flex: 1 }}><Button title="Add loan" kind="secondary" onPress={() => router.push('/liability/new')} /></View>
                <View style={{ flex: 1 }}><Button title="Prepay planner" kind="ghost" onPress={() => router.push('/tools/loan')} /></View>
              </Row>
            </>
          )}
        </Animated.View>
      ) : null}

      {tab === 'cover' ? (
        <Animated.View entering={FadeIn.duration(180)} key="c">
          <Card style={{ marginBottom: space.md }}>
            <Txt variant="h3">Protection check</Txt>
            <View style={{ marginTop: 10, gap: 10 }}>
              <View style={{ gap: 4 }}>
                <Row justify="space-between">
                  <Txt variant="small">Term cover</Txt>
                  <Txt variant="small" dim>{formatINRShort(state.termCover)} / {formatINRShort(state.annualIncome * 10)} needed</Txt>
                </Row>
                <Meter pct={state.dependents ? (state.termCover / Math.max(1, state.annualIncome * 10)) * 100 : 100} color={t.primary} />
              </View>
              <View style={{ gap: 4 }}>
                <Row justify="space-between">
                  <Txt variant="small">Health cover</Txt>
                  <Txt variant="small" dim>{formatINRShort(state.healthCover)} / {formatINRShort(state.dependents > 1 ? 1000000 : 500000)}+</Txt>
                </Row>
                <Meter pct={(state.healthCover / (state.dependents > 1 ? 1000000 : 500000)) * 100} color={t.primary} />
              </View>
            </View>
          </Card>
          {insurance.map((p, i) => {
            const k = INSURANCE_KINDS.find((x) => x.value === p.kind);
            return (
              <FadeUp key={p.id} index={i}>
                <Card style={{ marginBottom: space.sm }} onPress={() => router.push(`/insurance/${p.id}`)}>
                  <ListRow icon={k?.icon} title={`${k?.label}${p.insurer ? ` · ${p.insurer}` : ''}`} subtitle={`Premium ${formatINR(p.premium)} ${p.premiumFrequency}${p.renewalDate ? ` · renews ${p.renewalDate}` : ''}`} right={<Txt variant="h3">{formatINRShort(p.cover)}</Txt>} />
                </Card>
              </FadeUp>
            );
          })}
          <Button title="Add policy" kind="secondary" style={{ marginTop: space.md }} onPress={() => router.push('/insurance/new')} />
        </Animated.View>
      ) : null}
    </Screen>
  );
}
