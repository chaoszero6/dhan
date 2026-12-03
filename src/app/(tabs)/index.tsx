import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';

import { ASSET_CLASS_LABEL, HOLDING_LABEL } from '@/engine/allocation';
import { formatINR, formatINRShort, formatPct } from '@/engine/format';
import type { AssetClass } from '@/engine/types';
import { recordSnapshot } from '@/services/snapshots';
import { upcomingItems } from '@/services/upcoming';
import { live, useApp } from '@/store';
import { monthLabel, useAllocation, useFinancialState } from '@/store/derived';
import { Donut, Legend, Ring, Sparkline } from '@/ui/charts';
import { Screen, Section, StatTile, EmptyState } from '@/ui/layout';
import { AnimatedAmount, FadeUp, Meter } from '@/ui/motion';
import { Badge, Card, Pressy, Row, Segmented, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export default function Dashboard() {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const settings = useApp((s) => s.settings);
  const setSettings = useApp((s) => s.setSettings);
  const snapshots = useApp((s) => s.snapshots);
  const holdings = useApp((s) => s.holdings);
  const liabilities = useApp((s) => s.liabilities);
  const insurance = useApp((s) => s.insurance);
  const vaultItems = useApp((s) => s.vaultItems);
  const expenses = useApp((s) => s.expenses);
  const [excludeHome, setExcludeHome] = useState(false);
  const alloc = useAllocation(excludeHome);
  const { state, health, actions } = useFinancialState();
  const [sel, setSel] = useState<AssetClass | null>(null);
  const [view, setView] = useState<'actual' | 'target'>('actual');

  useEffect(() => {
    recordSnapshot(alloc.nw.assets, alloc.nw.liabilities).catch(() => {});
  }, [alloc.nw.assets, alloc.nw.liabilities]);

  const trend = useMemo(() => live(snapshots).sort((a, b) => a.month.localeCompare(b.month)).slice(-12), [snapshots]);
  const upcoming = useMemo(() => upcomingItems(live(holdings), live(liabilities), live(insurance), live(vaultItems)).slice(0, 8), [holdings, liabilities, insurance, vaultItems]);
  const pending = useMemo(() => live(expenses).filter((e) => e.status === 'pending').length, [expenses]);
  const hasPrimaryHome = live(holdings).some((h) => h.type === 'real_estate' && h.meta.isPrimaryResidence);

  const donutData = alloc.slices.map((s) => ({ key: s.cls, label: ASSET_CLASS_LABEL[s.cls], value: s.value, color: t.series[s.cls] }));
  const selected = alloc.slices.find((s) => s.cls === sel);
  const short = settings.shortAmounts;
  const fmt = (v: number) => (short ? formatINRShort(v) : formatINR(v));

  const completeness = useMemo(() => {
    const checks = [profile.monthlyTakeHome > 0, live(holdings).length > 0, live(insurance).length > 0 || state.healthCover > 0, state.goals.length > 0, Object.keys(profile.fixedCosts).length > 0, profile.riskScore !== 50 || profile.riskProfile !== 'moderate'];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [profile, holdings, insurance, state]);

  const emColor = state.emergencyMonths >= 6 ? t.good : state.emergencyMonths >= 3 ? t.warning : t.critical;
  const healthColor = health.total >= 65 ? t.good : health.total >= 45 ? t.warning : t.critical;
  const dti = state.monthlyIncome > 0 ? (state.monthlyEmi / state.monthlyIncome) * 100 : 0;

  return (
    <Screen
      title={`${greeting()}${profile.name ? `, ${profile.name.split(' ')[0]}` : ''}`}
      subtitle="Here’s your money at a glance"
      right={
        <Row gap={8}>
          <Pressy onPress={() => router.push('/vault')} accessibilityLabel="Document vault" accessibilityRole="button">
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: 18 }}>🔐</Txt>
            </View>
          </Pressy>
          <Pressy onPress={() => router.push('/settings')} accessibilityLabel="Settings" accessibilityRole="button">
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
              <Txt style={{ fontSize: 18 }}>⚙️</Txt>
            </View>
          </Pressy>
        </Row>
      }
    >
      {/* Hero: net worth */}
      <FadeUp index={0}>
        <Pressable onPress={() => setSettings({ shortAmounts: !short })} accessibilityHint="Toggles short amounts">
          <LinearGradient colors={[t.heroFrom, t.heroTo]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: radius.xl, padding: space.xl }}>
            <Row justify="space-between" align="flex-start">
              <View style={{ flex: 1 }}>
                <Txt variant="small" color="rgba(255,255,255,0.8)">Net worth</Txt>
                <AnimatedAmount value={alloc.nw.netWorth} short={short} style={{ color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginTop: 4 }} />
              </View>
              {trend.length >= 2 ? <Sparkline values={trend.map((x) => x.netWorth)} color="#fff" width={96} height={36} /> : null}
            </Row>
            <Row gap={24} style={{ marginTop: space.lg }}>
              <View>
                <Txt variant="tiny" color="rgba(255,255,255,0.7)">ASSETS</Txt>
                <Txt variant="h3" color="#fff">{fmt(alloc.nw.assets)}</Txt>
              </View>
              <View>
                <Txt variant="tiny" color="rgba(255,255,255,0.7)">LOANS</Txt>
                <Txt variant="h3" color="#fff">{fmt(alloc.nw.liabilities)}</Txt>
              </View>
              {trend.length >= 2 ? (
                <View>
                  <Txt variant="tiny" color="rgba(255,255,255,0.7)">SINCE {monthLabel(trend[0].month).toUpperCase()}</Txt>
                  <Txt variant="h3" color="#fff">
                    {trend[trend.length - 1].netWorth >= trend[0].netWorth ? '▲ ' : '▼ '}
                    {formatINRShort(Math.abs(trend[trend.length - 1].netWorth - trend[0].netWorth))}
                  </Txt>
                </View>
              ) : null}
            </Row>
          </LinearGradient>
        </Pressable>
      </FadeUp>

      {completeness < 100 ? (
        <FadeUp index={1}>
          <Card style={{ marginTop: space.lg }} onPress={() => router.push('/onboarding?resume=1')}>
            <Row justify="space-between">
              <Txt variant="h3">Complete your profile</Txt>
              <Txt variant="h3" color={t.primary}>{completeness}%</Txt>
            </Row>
            <View style={{ marginTop: 10 }}>
              <Meter pct={completeness} color={t.primary} track={t.primarySoft} />
            </View>
            <Txt variant="small" dim style={{ marginTop: 8 }}>Better advice needs a fuller picture — takes 2 minutes.</Txt>
          </Card>
        </FadeUp>
      ) : null}

      {pending > 0 ? (
        <FadeUp index={2}>
          <Card style={{ marginTop: space.md, backgroundColor: t.primarySoft }} onPress={() => router.push('/spend/review')}>
            <Row>
              <Txt style={{ fontSize: 22 }}>📥</Txt>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{pending} new spend{pending > 1 ? 's' : ''} detected</Txt>
                <Txt variant="small" dim>Tap to confirm or fix categories</Txt>
              </View>
              <Txt variant="h2" color={t.primary}>›</Txt>
            </Row>
          </Card>
        </FadeUp>
      ) : null}

      {/* Asset allocation */}
      <Section title="Asset allocation" style={{ marginTop: space.xl }} action={{ label: '+ Add', onPress: () => router.push('/holding/new') }}>
        {alloc.total === 0 ? (
          <Card>
            <EmptyState icon="🧺" title="No assets yet" detail="Add your bank balance, SIPs, gold, chits, PF and more to see your allocation." action={{ label: 'Add an asset', onPress: () => router.push('/holding/new') }} />
          </Card>
        ) : (
          <FadeUp index={3}>
            <Card>
              <Segmented options={[{ value: 'actual', label: 'Your mix' }, { value: 'target', label: 'vs Target' }]} value={view} onChange={setView} />
              {view === 'actual' ? (
                <Animated.View entering={FadeIn.duration(150)} key="actual">
                  <View style={{ marginTop: space.lg }}>
                    <Donut
                      data={donutData}
                      size={220}
                      selected={sel}
                      onSelect={(k) => setSel(k as AssetClass | null)}
                      center={
                        selected ? (
                          <Animated.View entering={FadeIn.duration(180)} key={selected.cls} style={{ alignItems: 'center' }}>
                            <Txt variant="small" dim style={{ textAlign: 'center' }}>{ASSET_CLASS_LABEL[selected.cls]}</Txt>
                            <Txt variant="h1">{formatPct(selected.pct)}</Txt>
                            <Txt variant="small" dim>{formatINRShort(selected.value)}</Txt>
                          </Animated.View>
                        ) : (
                          <View style={{ alignItems: 'center' }}>
                            <Txt variant="small" dim>Total assets</Txt>
                            <Txt variant="h2">{formatINRShort(alloc.total)}</Txt>
                            <Txt variant="tiny" faint>tap a slice</Txt>
                          </View>
                        )
                      }
                    />
                  </View>
                  {/* Legend doubles as the table view */}
                  <View style={{ marginTop: space.lg }}>
                    {alloc.slices.map((s) => (
                      <Pressable key={s.cls} onPress={() => setSel(sel === s.cls ? null : s.cls)} accessibilityRole="button" accessibilityLabel={`${ASSET_CLASS_LABEL[s.cls]} ${formatPct(s.pct)}`}>
                        <Animated.View layout={LinearTransition.duration(150)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, opacity: sel && sel !== s.cls ? 0.45 : 1 }}>
                          <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: t.series[s.cls] }} />
                          <Txt style={{ flex: 1 }}>{ASSET_CLASS_LABEL[s.cls]}</Txt>
                          <Txt dim style={{ fontVariant: ['tabular-nums'] }}>{formatINRShort(s.value)}</Txt>
                          <Txt variant="h3" style={{ width: 58, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{formatPct(s.pct)}</Txt>
                        </Animated.View>
                      </Pressable>
                    ))}
                  </View>
                  {selected ? (
                    <Animated.View entering={FadeInDown.duration(180)} style={{ marginTop: space.md, padding: space.md, backgroundColor: t.surfaceAlt, borderRadius: radius.md, gap: 8 }}>
                      <Txt variant="small" dim style={{ fontWeight: '700' }}>INSIDE {ASSET_CLASS_LABEL[selected.cls].toUpperCase()}</Txt>
                      {selected.holdings.map((h) => (
                        <Pressable key={`${h.id}${h.name}`} onPress={() => router.push(`/holding/${h.id}`)}>
                          <Row>
                            <View style={{ flex: 1 }}>
                              <Txt numberOfLines={1}>{h.name}</Txt>
                              <Txt variant="tiny" faint>{HOLDING_LABEL[h.type]}</Txt>
                            </View>
                            <Txt dim style={{ fontVariant: ['tabular-nums'] }}>{formatINRShort(h.value)}</Txt>
                            <Txt style={{ width: 52, textAlign: 'right', fontWeight: '700' }}>{formatPct(h.pctOfClass, 0)}</Txt>
                          </Row>
                        </Pressable>
                      ))}
                    </Animated.View>
                  ) : null}
                  {hasPrimaryHome ? (
                    <Pressable onPress={() => setExcludeHome(!excludeHome)} style={{ marginTop: space.md }}>
                      <Txt variant="small" color={t.primary} style={{ fontWeight: '600' }}>{excludeHome ? '✓ ' : ''}Exclude the home I live in</Txt>
                    </Pressable>
                  ) : null}
                </Animated.View>
              ) : (
                <Animated.View entering={FadeIn.duration(150)} key="target" style={{ marginTop: space.lg, gap: 14 }}>
                  <Txt variant="small" dim>Financial assets only (excludes property, chits & lending). Target is set from your age and risk profile.</Txt>
                  {state.drift.map((d) => (
                    <View key={d.cls} style={{ gap: 6 }}>
                      <Row justify="space-between">
                        <Row gap={8}>
                          <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: t.series[d.cls] }} />
                          <Txt>{ASSET_CLASS_LABEL[d.cls]}</Txt>
                        </Row>
                        <Txt variant="small" dim style={{ fontVariant: ['tabular-nums'] }}>
                          {formatPct(d.actual, 0)} <Txt variant="small" faint>/ {d.target}%</Txt>
                        </Txt>
                      </Row>
                      <View>
                        <Meter pct={d.actual} color={t.series[d.cls]} />
                        <View style={{ position: 'absolute', left: `${d.target}%`, top: -3, width: 2, height: 14, backgroundColor: t.text, borderRadius: 1 }} />
                      </View>
                      {Math.abs(d.drift) >= 5 ? (
                        <Txt variant="tiny" color={t.textDim}>{d.drift > 0 ? `▲ ${Math.round(d.drift)}% over target — slow new money here` : `▼ ${Math.round(-d.drift)}% under target — direct new money here`}</Txt>
                      ) : null}
                    </View>
                  ))}
                  <Legend items={[{ label: 'Your allocation', color: t.textFaint }, { label: '| target marker', color: t.text }]} />
                </Animated.View>
              )}
            </Card>
          </FadeUp>
        )}
      </Section>

      {/* Key ratios */}
      <Section title="Money health">
        <FadeUp index={4}>
          <Row gap={space.md} align="stretch">
            <Card style={{ flex: 1, alignItems: 'center' }} onPress={() => router.push('/advisor')}>
              <Ring pct={health.total} color={healthColor} size={92}>
                <Txt variant="h2">{health.total}</Txt>
              </Ring>
              <Txt variant="h3" style={{ marginTop: 8 }}>Health score</Txt>
              <Badge label={health.grade} tone={health.total >= 65 ? 'good' : health.total >= 45 ? 'warning' : 'critical'} />
            </Card>
            <Card style={{ flex: 1, alignItems: 'center' }} onPress={() => router.push('/tools/emergency')}>
              <Ring pct={(state.emergencyMonths / Math.max(1, profile.emergencyMonthsTarget)) * 100} color={emColor} size={92}>
                <Txt variant="h2">{state.emergencyMonths.toFixed(1)}</Txt>
                <Txt variant="tiny" faint>months</Txt>
              </Ring>
              <Txt variant="h3" style={{ marginTop: 8 }}>Emergency fund</Txt>
              <Txt variant="small" dim>target {profile.emergencyMonthsTarget} months</Txt>
            </Card>
          </Row>
        </FadeUp>
        <FadeUp index={5}>
          <Row gap={space.md} style={{ marginTop: space.md }}>
            <StatTile label="Savings rate" value={formatPct(state.savingsRatePct, 0)} sub={state.savingsRatePct >= 20 ? 'On track' : 'Aim for 20%+'} tone={state.savingsRatePct >= 20 ? 'good' : state.savingsRatePct >= 10 ? 'warning' : 'critical'} />
            <StatTile label="EMI burden" value={formatPct(dti, 0)} sub={dti <= 30 ? 'Healthy' : dti <= 40 ? 'Borderline' : 'Too high'} tone={dti <= 30 ? 'good' : dti <= 40 ? 'warning' : 'critical'} />
          </Row>
        </FadeUp>
      </Section>

      {upcoming.length ? (
        <Section title="Coming up">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 20 }}>
            {upcoming.map((u, i) => (
              <Animated.View key={u.id} entering={FadeInDown.duration(180).delay(Math.min(i, 4) * 20)}>
                <View style={{ width: 150, backgroundColor: t.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 1, borderColor: t.border }}>
                  <Txt style={{ fontSize: 20 }}>{u.icon}</Txt>
                  <Txt variant="tiny" dim style={{ marginTop: 6 }}>{u.date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Txt>
                  <Txt variant="h3" numberOfLines={1}>{u.title}</Txt>
                  {u.amount ? <Txt variant="small" dim>{formatINR(u.amount)}</Txt> : null}
                </View>
              </Animated.View>
            ))}
          </ScrollView>
        </Section>
      ) : null}

      <Section title="Your next steps" action={{ label: 'Advisor', onPress: () => router.push('/advisor') }}>
        {actions.slice(0, 3).map((a, i) => (
          <FadeUp key={a.id} index={6 + i}>
            <Card style={{ marginBottom: space.sm }} onPress={a.route ? () => router.push(a.route as never) : undefined}>
              <Row align="flex-start">
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="small" color={t.primary} style={{ fontWeight: '800' }}>{i + 1}</Txt>
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="h3">{a.title}</Txt>
                  <Txt variant="small" dim>{a.detail}</Txt>
                </View>
              </Row>
            </Card>
          </FadeUp>
        ))}
      </Section>
    </Screen>
  );
}
