import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { CATEGORIES, monthKey, shiftMonth, tierSplit } from '@/engine/budget';
import { formatINR } from '@/engine/format';
import { SegmentBar } from '@/ui/charts';
import { useApp, useLive } from '@/store';
import { monthLabel, useMonthReports } from '@/store/derived';
import { haptic } from '@/ui/haptics';
import { AmountField, Slider } from '@/ui/inputs';
import { Screen, Section, useToast } from '@/ui/layout';
import { Button, Card, Row, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

export default function Budgets() {
  const t = useTheme();
  const toast = useToast();
  const budgets = useLive('budgets');
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const reports = useMonthReports(4);
  const avg = useMemo(() => {
    const prev = reports.slice(0, 3).filter((r) => r.total > 0);
    const m = new Map<string, number>();
    for (const r of prev) for (const c of r.byCategory) m.set(c.key, (m.get(c.key) ?? 0) + c.amount / prev.length);
    return m;
  }, [reports]);
  const [split, setSplit] = useState(profile.budgetSplit);
  const income = profile.monthlyTakeHome + profile.otherMonthlyIncome;
  const suggested = tierSplit(income);

  const setNeed = (need: number) => setSplit({ need, want: Math.max(0, 100 - need - split.save), save: split.save });
  const setSave = (save: number) => setSplit({ need: split.need, want: Math.max(0, 100 - split.need - save), save });

  return (
    <Screen title="Budgets" subtitle={`Based on ${formatINR(income)} monthly income`} back>
      <Section title="How to divide your income">
        <Card style={{ gap: space.sm }}>
          <Txt variant="small" dim>
            Every spend goes into one of three buckets. Pick what share of your income each bucket should get — the Spend tab then shows how you’re doing and warns you when “Wants” run over.
          </Txt>
          <SegmentBar
            parts={[
              { label: `Needs ${split.need}%`, value: split.need, color: t.seriesList[0] },
              { label: `Wants ${split.want}%`, value: split.want, color: t.seriesList[1] },
              { label: `Savings ${split.save}%`, value: split.save, color: t.seriesList[5] },
            ]}
          />
          {(
            [
              { key: 'need', color: t.seriesList[0], name: 'Needs', eg: 'must pay — rent, groceries, EMI, bills, school fees, medical' },
              { key: 'want', color: t.seriesList[1], name: 'Wants', eg: 'nice to have — eating out, Swiggy/Zomato, shopping, OTT, trips' },
              { key: 'save', color: t.seriesList[5], name: 'Savings', eg: 'money you keep — SIP, chit, gold scheme, RD' },
            ] as const
          ).map((b) => (
            <Row key={b.key} align="flex-start" gap={8}>
              <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 5, backgroundColor: b.color }} />
              <Txt variant="small" style={{ flex: 1 }}>
                <Txt variant="small" style={{ fontWeight: '700' }}>
                  {b.name} {split[b.key]}% · {formatINR((split[b.key] / 100) * income)}
                </Txt>
                {'\n'}
                <Txt variant="tiny" faint>
                  {b.eg}
                </Txt>
              </Txt>
            </Row>
          ))}
          <Slider label="Needs" value={split.need} min={20} max={85} step={5} onChange={setNeed} format={(v) => `${v}% · ${formatINR((v / 100) * income)}`} />
          <Slider label="Savings" value={split.save} min={5} max={60} step={5} onChange={setSave} format={(v) => `${v}% · ${formatINR((v / 100) * income)}`} />
          <Txt variant="tiny" faint>
            Wants get whatever is left. Suggested for {formatINR(income)}/month: Needs {suggested.need}% · Wants {suggested.want}% · Savings {suggested.save}%. At lower incomes rent and groceries take a bigger share, so the suggestion expects less saving.
          </Txt>
          <Row gap={8} style={{ marginTop: 4 }}>
            <Button title="Save" small onPress={async () => { await setProfile({ budgetSplit: split }); haptic.success(); toast('Split saved'); }} />
            {split.need !== suggested.need || split.save !== suggested.save ? <Button title="Use suggested" small kind="ghost" onPress={() => setSplit(suggested)} /> : null}
          </Row>
        </Card>
      </Section>
      <Section title="Spending limit per category (optional)">
        <Txt variant="small" dim style={{ marginBottom: space.md }}>Cap a category, e.g. Food delivery ₹3,000 a month — you’ll see a progress bar and get warned when you cross it. Leave at 0 for no limit.{reports.slice(0, 3).some((r) => r.total > 0) ? ` “You usually spend” is your average for ${reports.slice(0, 3).map((r) => monthLabel(r.month)).join(', ')}.` : ''}</Txt>
        {CATEGORIES.filter((c) => c.bucket !== 'save').map((c) => {
          const b = budgets.find((x) => x.category === c.key);
          const a = avg.get(c.key) ?? 0;
          return (
            <View key={c.key} style={{ marginBottom: space.md }}>
              <AmountField
                label={`${c.icon} ${c.label}`}
                value={b?.monthlyLimit ?? 0}
                hint={a ? `You usually spend ${formatINR(a)}` : undefined}
                onChange={(v) => {
                  if (v <= 0 && b) remove('budgets', b.id);
                  else if (v > 0) upsert('budgets', { ...(b ?? {}), category: c.key, monthlyLimit: v });
                }}
              />
            </View>
          );
        })}
      </Section>
      <Row>
        <Txt variant="tiny" faint>{monthKey(new Date()) === shiftMonth(monthKey(new Date()), 0) ? 'Limits apply from this month.' : ''}</Txt>
      </Row>
      <View style={{ height: 1, backgroundColor: t.border }} />
    </Screen>
  );
}
