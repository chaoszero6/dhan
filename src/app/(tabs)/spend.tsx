import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';

import { CATEGORY_MAP, categoryLabel, countable, detectLeaks, monthKey, noSpendStreak, safeToSpendToday, shiftMonth } from '@/engine/budget';
import { formatINR, formatINRShort, formatPct } from '@/engine/format';
import { stepUpSip } from '@/engine/sip';
import { useApp, useLive } from '@/store';
import { monthLabel, useMonthIncome, useMonthReports } from '@/store/derived';
import { BarList, ColumnChart, SegmentBar } from '@/ui/charts';
import { haptic } from '@/ui/haptics';
import { EmptyState, Screen, Section, useToast } from '@/ui/layout';
import { FadeUp, Meter } from '@/ui/motion';
import { Badge, Button, Card, Pressy, Row, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

export default function Spend() {
  const t = useTheme();
  const toast = useToast();
  const expenses = useLive('expenses');
  const budgets = useLive('budgets');
  const profile = useApp((s) => s.profile);
  const remove = useApp((s) => s.remove);
  const upsert = useApp((s) => s.upsert);
  const [month, setMonth] = useState(monthKey(new Date()));
  const income = useMonthIncome(month);
  const reports = useMonthReports(6);
  const isCurrent = month === monthKey(new Date());

  const report = useMemo(() => reports.find((r) => r.month === month) ?? reports[reports.length - 1], [reports, month]);
  const monthItems = useMemo(() => expenses.filter((e) => monthKey(e.date) === month && e.status !== 'ignored').sort((a, b) => b.date.localeCompare(a.date)), [expenses, month]);
  const pending = expenses.filter((e) => e.status === 'pending').length;
  const split = profile.budgetSplit;
  const leaks = useMemo(() => detectLeaks(expenses, budgets, month, income, split), [expenses, budgets, month, income, split]);
  const spent = report.byBucket.need + report.byBucket.want;
  const fixedRemaining = isCurrent ? Object.entries(profile.fixedCosts).reduce((s, [k, v]) => s + (report.byCategory.some((c) => c.key === k) ? 0 : v), 0) : 0;
  const safe = safeToSpendToday({ income, savePct: split.save, spentSoFar: spent, fixedRemaining });
  const streak = noSpendStreak(expenses);
  const potential = leaks.reduce((s, l) => s + l.potentialMonthly, 0);

  return (
    <Screen
      title="Spending"
      subtitle="See where it goes — then redirect it"
      right={
        <Pressy onPress={() => router.push('/spend/budgets')} accessibilityRole="button" accessibilityLabel="Budgets">
          <View style={{ paddingHorizontal: 12, height: 36, borderRadius: 18, backgroundColor: t.surfaceAlt, justifyContent: 'center' }}>
            <Txt variant="small" style={{ fontWeight: '700' }}>Budgets</Txt>
          </View>
        </Pressy>
      }
    >
      {/* Month switcher */}
      <Row justify="space-between" style={{ marginBottom: space.md }}>
        <Pressy onPress={() => setMonth(shiftMonth(month, -1))} accessibilityLabel="Previous month">
          <Txt variant="h2" style={{ paddingHorizontal: 12 }}>‹</Txt>
        </Pressy>
        <Animated.View key={month} entering={FadeIn.duration(180)}>
          <Txt variant="h3">{monthLabel(month)}</Txt>
        </Animated.View>
        <Pressy onPress={() => !isCurrent && setMonth(shiftMonth(month, 1))} disabled={isCurrent} accessibilityLabel="Next month">
          <Txt variant="h2" style={{ paddingHorizontal: 12 }}>›</Txt>
        </Pressy>
      </Row>

      {pending > 0 ? (
        <FadeUp>
          <Card style={{ backgroundColor: t.primarySoft, marginBottom: space.md }} onPress={() => router.push('/spend/review')}>
            <Row>
              <Txt style={{ fontSize: 22 }}>📥</Txt>
              <Txt variant="h3" style={{ flex: 1 }}>{pending} auto-detected spend{pending > 1 ? 's' : ''} to review</Txt>
              <Txt variant="h2" color={t.primary}>›</Txt>
            </Row>
          </Card>
        </FadeUp>
      ) : null}

      <FadeUp index={1}>
        <Card>
          <Row justify="space-between" align="flex-start">
            <View>
              <Txt variant="small" dim>Spent this month</Txt>
              <Txt variant="hero" style={{ fontVariant: ['tabular-nums'] }}>{formatINRShort(spent)}</Txt>
              <Txt variant="small" dim>of {formatINRShort(income)} income</Txt>
            </View>
            {isCurrent ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Txt variant="small" dim>Safe to spend today</Txt>
                <Txt variant="h2" color={safe.perDay > 0 ? t.goodText : t.criticalText}>{formatINR(safe.perDay)}</Txt>
                <Txt variant="tiny" faint>{safe.daysLeft} days left · keeps {split.save}% saved</Txt>
              </View>
            ) : null}
          </Row>
          <View style={{ marginTop: space.lg }}>
            <SegmentBar
              parts={[
                { label: 'Needs', value: report.byBucket.need, color: t.seriesList[0] },
                { label: 'Wants', value: report.byBucket.want, color: t.seriesList[1] },
                { label: 'Saved', value: Math.max(0, income - spent), color: t.seriesList[5] },
              ]}
            />
            <Txt variant="small" dim style={{ marginTop: 8 }}>
              Your target: needs {split.need}% · wants {split.want}% · save {split.save}%. {report.total > 0 ? `You’re saving ${formatPct(Math.max(0, report.savingsRatePct), 0)}.` : 'Log or auto-track spends to see your split.'}
            </Txt>
          </View>
          {streak > 0 && isCurrent ? (
            <Row style={{ marginTop: space.md }}>
              <Badge label={`🔥 ${streak}-day no-wants streak`} tone="good" />
            </Row>
          ) : null}
        </Card>
      </FadeUp>

      {/* Insights */}
      {leaks.length ? (
        <Section title="Where you can save" style={{ marginTop: space.xl }}>
          {potential > 0 ? (
            <FadeUp>
              <Card style={{ marginBottom: space.md, backgroundColor: t.primarySoft }}>
                <Txt variant="h3">Plug these and invest {formatINR(Math.round(potential / 500) * 500)}/month</Txt>
                <Txt dim style={{ marginTop: 4 }}>At 12% for 10 years that grows to {formatINRShort(stepUpSip(Math.round(potential / 500) * 500, 12, 10).value)}.</Txt>
                <Button
                  title="Start this SIP"
                  small
                  style={{ marginTop: 12, alignSelf: 'flex-start' }}
                  onPress={() => router.push(`/holding/new?type=sip&monthly=${Math.max(500, Math.round(potential / 500) * 500)}`)}
                />
              </Card>
            </FadeUp>
          ) : null}
          {leaks.map((l, i) => (
            <FadeUp key={`${l.kind}${l.category ?? ''}`} index={i}>
              <Card style={{ marginBottom: space.sm }}>
                <Row align="flex-start">
                  <Txt style={{ fontSize: 22 }}>{l.kind === 'good' ? '✅' : l.category ? CATEGORY_MAP[l.category]?.icon : l.kind === 'small_upi' ? '🪙' : '⚠️'}</Txt>
                  <View style={{ flex: 1 }}>
                    <Txt variant="h3">{l.title}</Txt>
                    <Txt variant="small" dim>{l.detail}</Txt>
                  </View>
                  {l.potentialMonthly > 0 ? <Badge label={`save ${formatINRShort(l.potentialMonthly)}`} tone="warning" /> : null}
                </Row>
              </Card>
            </FadeUp>
          ))}
        </Section>
      ) : null}

      <Section title="Last 6 months">
        <Card>
          <ColumnChart values={reports.map((r) => r.byBucket.need + r.byBucket.want)} labels={reports.map((r) => monthLabel(r.month).split(' ')[0])} color={t.seriesList[0]} target={income * (1 - split.save / 100)} />
          <Txt variant="tiny" faint style={{ marginTop: 6 }}>Line = spending limit that keeps your savings target. Tap a column for its value.</Txt>
        </Card>
      </Section>

      {report.byCategory.length ? (
        <Section title="By category">
          <Card>
            <BarList
              color={t.seriesList[0]}
              items={report.byCategory.slice(0, 10).map((c) => {
                const b = budgets.find((x) => x.category === c.key);
                return { key: c.key, label: categoryLabel(c.key), icon: CATEGORY_MAP[c.key]?.icon, value: c.amount, sub: b ? `${Math.round((c.amount / b.monthlyLimit) * 100)}% of ${formatINRShort(b.monthlyLimit)} budget` : `${c.count} transaction${c.count > 1 ? 's' : ''}` };
              })}
            />
          </Card>
        </Section>
      ) : null}

      {report.topMerchants.length ? (
        <Section title="Top merchants">
          <Card>
            {report.topMerchants.slice(0, 5).map((m) => (
              <Row key={m.merchant} justify="space-between" style={{ paddingVertical: 6 }}>
                <Txt style={{ flex: 1 }} numberOfLines={1}>{m.merchant}</Txt>
                <Txt dim>{m.count}×</Txt>
                <Txt style={{ width: 90, textAlign: 'right', fontWeight: '700' }}>{formatINRShort(m.amount)}</Txt>
              </Row>
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title="Transactions" action={{ label: 'Import CSV', onPress: () => router.push('/spend/import') }}>
        {monthItems.length === 0 ? (
          <EmptyState icon="🧾" title="Nothing logged yet" detail="Tap + to add a spend, turn on auto-tracking in Settings, or import a bank statement." action={{ label: 'Add a spend', onPress: () => router.push('/expense/new') }} />
        ) : (
          <Card padded={false} style={{ paddingHorizontal: space.lg }}>
            {monthItems.slice(0, 60).map((e, i) => (
              <Animated.View key={e.id} entering={FadeInDown.duration(180).delay(Math.min(i, 4) * 20)} exiting={FadeOut.duration(120)} layout={LinearTransition.duration(150)}>
                <Pressable
                  onPress={() => router.push(`/expense/${e.id}`)}
                  onLongPress={async () => {
                    haptic.warn();
                    await remove('expenses', e.id);
                    toast('Transaction deleted', { label: 'Undo', onPress: () => upsert('expenses', { ...e, deletedAt: null }) });
                  }}
                  accessibilityHint="Long press to delete"
                >
                  <Row style={{ paddingVertical: 11 }} gap={12}>
                    <View style={{ width: 38, height: 38, borderRadius: radius.md, backgroundColor: t.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                      <Txt style={{ fontSize: 17 }}>{CATEGORY_MAP[e.category]?.icon ?? '•'}</Txt>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt numberOfLines={1} style={{ fontWeight: '600' }}>{e.merchant || categoryLabel(e.category)}</Txt>
                      <Txt variant="tiny" faint>
                        {new Date(e.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {categoryLabel(e.category)}
                        {e.source === 'sms' || e.source === 'notification' ? ' · auto' : ''}
                        {e.status === 'pending' ? ' · needs review' : ''}
                      </Txt>
                    </View>
                    <Txt style={{ fontWeight: '700', fontVariant: ['tabular-nums'], opacity: countable(e) ? 1 : 0.5 }}>{formatINR(e.amount)}</Txt>
                  </Row>
                </Pressable>
              </Animated.View>
            ))}
          </Card>
        )}
      </Section>
      {budgets.length ? (
        <Section title="Budgets">
          {budgets.map((b) => {
            const s = report.byCategory.find((c) => c.key === b.category)?.amount ?? 0;
            const pct = (s / b.monthlyLimit) * 100;
            return (
              <View key={b.id} style={{ marginBottom: 12, gap: 6 }}>
                <Row justify="space-between">
                  <Txt>{CATEGORY_MAP[b.category]?.icon} {categoryLabel(b.category)}</Txt>
                  <Txt variant="small" dim>{formatINRShort(s)} / {formatINRShort(b.monthlyLimit)}</Txt>
                </Row>
                <Meter pct={pct} color={pct > 100 ? t.critical : pct > 80 ? t.warning : t.good} />
              </View>
            );
          })}
        </Section>
      ) : null}
    </Screen>
  );
}
