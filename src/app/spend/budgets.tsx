import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { CATEGORIES, monthKey, shiftMonth, tierSplit } from '@/engine/budget';
import { formatINR } from '@/engine/format';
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
      <Section title="Your split">
        <Card>
          <Slider label="Needs" value={split.need} min={20} max={85} step={5} onChange={setNeed} format={(v) => `${v}% · ${formatINR((v / 100) * income)}`} />
          <Slider label="Savings" value={split.save} min={5} max={60} step={5} onChange={setSave} format={(v) => `${v}% · ${formatINR((v / 100) * income)}`} />
          <Txt dim style={{ marginTop: 8 }}>Wants: {split.want}% · {formatINR((split.want / 100) * income)}</Txt>
          <Txt variant="small" faint style={{ marginTop: 6 }}>
            Suggested for your income: {suggested.need}/{suggested.want}/{suggested.save}. Indian “needs” often exceed 50% at lower incomes — the split adapts.
          </Txt>
          <Button title="Save split" small style={{ marginTop: 12, alignSelf: 'flex-start' }} onPress={async () => { await setProfile({ budgetSplit: split }); haptic.success(); toast('Split saved'); }} />
        </Card>
      </Section>
      <Section title="Category limits">
        <Txt variant="small" dim style={{ marginBottom: space.md }}>Average of {reports.slice(0, 3).map((r) => monthLabel(r.month)).join(', ')} shown as a hint. Set 0 to remove a limit.</Txt>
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
