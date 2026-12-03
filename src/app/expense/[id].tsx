import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { CATEGORIES, CATEGORY_MAP } from '@/engine/budget';
import { normalizeMerchantKey } from '@/engine/spendParse/categorize';
import type { Bucket, Expense, Income } from '@/engine/types';
import { useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { AmountField, TextField } from '@/ui/inputs';
import { Screen, useToast } from '@/ui/layout';
import { Button, Chip, ChipGroup, Row, Segmented, Toggle, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

const MODES: { value: NonNullable<Expense['mode']>; label: string }[] = [
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'cash', label: 'Cash' },
  { value: 'netbanking', label: 'Bank' },
  { value: 'auto_debit', label: 'Auto-debit' },
];

const INCOME_SOURCES: { value: Income['source']; label: string; icon: string }[] = [
  { value: 'salary', label: 'Salary', icon: '💼' },
  { value: 'business', label: 'Business', icon: '🏪' },
  { value: 'freelance', label: 'Freelance', icon: '🧑‍💻' },
  { value: 'rent', label: 'Rent', icon: '🏠' },
  { value: 'interest', label: 'Interest', icon: '🏦' },
  { value: 'dividend', label: 'Dividend', icon: '📈' },
  { value: 'other', label: 'Other', icon: '💰' },
];

function dayISO(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return d.toISOString();
}

export default function ExpenseEditor() {
  const { id, kind } = useLocalSearchParams<{ id: string; kind?: 'income' }>();
  const existing = useApp((s) => s.expenses.find((e) => e.id === id));
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const toast = useToast();
  const isIncome = kind === 'income';

  const [amount, setAmount] = useState(existing?.amount ?? 0);
  const [category, setCategory] = useState(existing?.category ?? 'groceries');
  const [bucket, setBucket] = useState<Bucket>(existing?.bucket ?? 'need');
  const [merchant, setMerchant] = useState(existing?.merchant ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [mode, setMode] = useState<NonNullable<Expense['mode']>>(existing?.mode ?? 'upi');
  const [date, setDate] = useState(existing?.date ?? new Date().toISOString());
  const [repeat, setRepeat] = useState(false);
  const [incomeSource, setIncomeSource] = useState<Income['source']>('salary');
  const [showAllCats, setShowAllCats] = useState(false);

  const dateChoice = new Date(date).toDateString() === new Date().toDateString() ? 'today' : new Date(date).toDateString() === new Date(dayISO(1)).toDateString() ? 'yesterday' : 'other';

  const save = async () => {
    if (amount <= 0) return toast('Enter an amount');
    if (isIncome) {
      await upsert('incomes', { date, amount, source: incomeSource, note });
      if (repeat) await upsert('recurring', { name: INCOME_SOURCES.find((x) => x.value === incomeSource)!.label, amount, category: 'other', bucket: 'save', dayOfMonth: new Date(date).getDate(), kind: 'income', active: true });
    } else {
      await upsert('expenses', { ...(existing ?? {}), date, amount, category, bucket, merchant: merchant || undefined, note: note || undefined, mode, source: existing?.source ?? 'manual', status: 'confirmed' });
      // learn from corrections on auto-captured items
      if (existing && existing.source !== 'manual' && existing.category !== category && (merchant || existing.merchant)) {
        await upsert('merchantRules', { pattern: normalizeMerchantKey(merchant || existing.merchant || ''), category, bucket });
      }
      if (repeat) await upsert('recurring', { name: merchant || CATEGORY_MAP[category].label, amount, category, bucket, dayOfMonth: new Date(date).getDate(), kind: 'expense', active: true });
    }
    haptic.success();
    router.back();
  };

  const visibleCats = showAllCats ? CATEGORIES : CATEGORIES.filter((c) => ['groceries', 'food_delivery', 'dining', 'fuel', 'transport', 'shopping', 'utilities', 'mobile', 'medical', 'rent', 'entertainment', 'other'].includes(c.key) || c.key === category);

  return (
    <Screen title={isIncome ? 'Add income' : existing ? 'Edit spend' : 'Add spend'} back bottomPad={40}>
      <View style={{ gap: space.lg }}>
        <AmountField value={amount} onChange={setAmount} autoFocus={!existing} large />
        {isIncome ? (
          <ChipGroup options={INCOME_SOURCES.map((s) => ({ value: s.value, label: s.label, icon: s.icon }))} value={incomeSource} onChange={setIncomeSource} />
        ) : (
          <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.sm }}>
            <Txt variant="small" dim style={{ fontWeight: '600' }}>Category</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {visibleCats.map((c) => (
                <Chip
                  key={c.key}
                  label={c.label}
                  icon={c.icon}
                  selected={category === c.key}
                  onPress={() => {
                    setCategory(c.key);
                    setBucket(c.bucket);
                  }}
                />
              ))}
              {!showAllCats ? <Chip label="More…" onPress={() => setShowAllCats(true)} /> : null}
            </View>
            <Segmented options={[{ value: 'need', label: 'Need' }, { value: 'want', label: 'Want' }, { value: 'save', label: 'Saving' }]} value={bucket} onChange={setBucket} />
          </Animated.View>
        )}
        <View style={{ gap: space.sm }}>
          <Txt variant="small" dim style={{ fontWeight: '600' }}>When</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            <Chip label="Today" selected={dateChoice === 'today'} onPress={() => setDate(new Date().toISOString())} />
            <Chip label="Yesterday" selected={dateChoice === 'yesterday'} onPress={() => setDate(dayISO(1))} />
            <Chip label={dateChoice === 'other' ? new Date(date).toLocaleDateString('en-IN') : '2 days ago'} selected={dateChoice === 'other'} onPress={() => setDate(dayISO(2))} />
          </Row>
        </View>
        {!isIncome ? (
          <>
            <TextField label="Paid to (optional)" value={merchant} onChange={setMerchant} placeholder="Swiggy, DMart, Auto…" />
            <View style={{ gap: space.sm }}>
              <Txt variant="small" dim style={{ fontWeight: '600' }}>Paid via</Txt>
              <ChipGroup options={MODES} value={mode} onChange={setMode} />
            </View>
          </>
        ) : null}
        <TextField label="Note (optional)" value={note} onChange={setNote} />
        {!existing ? <Toggle label="Repeats every month" detail="Rent, school fees, salary, subscriptions…" value={repeat} onChange={setRepeat} /> : null}
        <Button title="Save" onPress={save} />
        {existing ? (
          <Button
            title="Delete"
            kind="ghost"
            onPress={async () => {
              await remove('expenses', existing.id);
              toast('Deleted', { label: 'Undo', onPress: () => upsert('expenses', { ...existing, deletedAt: null }) });
              router.back();
            }}
          />
        ) : null}
      </View>
    </Screen>
  );
}
