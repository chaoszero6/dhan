import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatINR } from '@/engine/format';
import { inflate } from '@/engine/sip';
import type { Goal } from '@/engine/types';
import { GOAL_KINDS } from '@/features/goals';
import { useApp, useLive } from '@/store';
import { haptic } from '@/ui/haptics';
import { AmountField, PctSlider, Slider, TextField } from '@/ui/inputs';
import { Screen, useToast } from '@/ui/layout';
import { Button, Card, Chip, ChipGroup, Segmented, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

export default function GoalEditor() {
  const { id, cost, years } = useLocalSearchParams<{ id: string; cost?: string; years?: string }>();
  const existing = useApp((s) => s.goals.find((g) => g.id === id));
  const holdings = useLive('holdings');
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const toast = useToast();
  const now = new Date().getFullYear();
  const [g, setG] = useState<Omit<Goal, 'id' | 'updatedAt'> & { id?: string }>(
    existing ?? { kind: 'house', name: 'House down-payment', targetToday: cost ? Number(cost) : 2000000, targetYear: now + (years ? Number(years) : 5), inflationPct: 7, linkedHoldingIds: [], priority: 'high' },
  );
  const future = inflate(g.targetToday, g.inflationPct, Math.max(0, g.targetYear - now));
  return (
    <Screen title={existing ? 'Edit goal' : 'New goal'} back>
      <View style={{ gap: space.lg }}>
        <ChipGroup
          options={GOAL_KINDS.map((k) => ({ value: k.value, label: k.label, icon: k.icon }))}
          value={g.kind}
          onChange={(kind) => {
            const k = GOAL_KINDS.find((x) => x.value === kind)!;
            setG({ ...g, kind, name: k.label, targetToday: existing ? g.targetToday : k.cost, targetYear: existing ? g.targetYear : now + k.years, inflationPct: k.inflation });
          }}
        />
        <TextField label="Name" value={g.name} onChange={(name) => setG({ ...g, name })} />
        <AmountField label="Cost in today’s money" value={g.targetToday} onChange={(targetToday) => setG({ ...g, targetToday })} />
        <Slider label="Target year" value={g.targetYear} min={now} max={now + 40} onChange={(targetYear) => setG({ ...g, targetYear })} format={(v) => String(v)} />
        <PctSlider label="Inflation for this goal" value={g.inflationPct} onChange={(inflationPct) => setG({ ...g, inflationPct })} min={0} max={15} step={0.5} />
        <Card>
          <Txt dim>Will cost about</Txt>
          <Txt variant="h1">{formatINR(future)}</Txt>
          <Txt variant="small" dim>in {g.targetYear}</Txt>
        </Card>
        <Segmented options={[{ value: 'high', label: 'High priority' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }]} value={g.priority} onChange={(priority) => setG({ ...g, priority })} />
        {holdings.length ? (
          <View style={{ gap: 8 }}>
            <Txt variant="small" dim style={{ fontWeight: '600' }}>Money set aside for this goal</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {holdings.map((h) => (
                <Chip key={h.id} label={h.name} selected={g.linkedHoldingIds.includes(h.id)} onPress={() => setG({ ...g, linkedHoldingIds: g.linkedHoldingIds.includes(h.id) ? g.linkedHoldingIds.filter((x) => x !== h.id) : [...g.linkedHoldingIds, h.id] })} />
              ))}
            </View>
          </View>
        ) : null}
        <Button title="Save goal" onPress={async () => { await upsert('goals', g); haptic.success(); router.back(); }} />
        {existing ? <Button title="Delete" kind="ghost" onPress={async () => { await remove('goals', existing.id); toast('Goal deleted', { label: 'Undo', onPress: () => upsert('goals', { ...existing, deletedAt: null }) }); router.back(); }} /> : null}
      </View>
    </Screen>
  );
}
