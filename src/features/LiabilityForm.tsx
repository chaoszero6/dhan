import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { formatINR } from '@/engine/format';
import { emi as calcEmi, monthsToRepay, prepaymentImpact } from '@/engine/loan';
import type { Liability, LiabilityType } from '@/engine/types';
import { AmountField, NumberField, TextField } from '@/ui/inputs';
import { Card, ChipGroup, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

export type LiabilityDraft = Omit<Liability, 'id' | 'updatedAt'> & { id?: string };

export const LIABILITY_TYPES: { value: LiabilityType; label: string; icon: string; rate: number }[] = [
  { value: 'home', label: 'Home loan', icon: '🏠', rate: 8.5 },
  { value: 'car', label: 'Car loan', icon: '🚗', rate: 9.5 },
  { value: 'two_wheeler', label: 'Two-wheeler', icon: '🛵', rate: 12 },
  { value: 'personal', label: 'Personal loan', icon: '💳', rate: 13 },
  { value: 'education', label: 'Education', icon: '🎓', rate: 10 },
  { value: 'gold', label: 'Gold loan', icon: '🪙', rate: 10 },
  { value: 'credit_card', label: 'Credit card dues', icon: '💳', rate: 42 },
  { value: 'borrowed', label: 'Borrowed (friends/family)', icon: '🤝', rate: 0 },
  { value: 'other', label: 'Other', icon: '📄', rate: 12 },
];

export function emptyLiability(type: LiabilityType = 'home'): LiabilityDraft {
  const meta = LIABILITY_TYPES.find((x) => x.value === type)!;
  return { type, name: meta.label, principal: 0, outstanding: 0, ratePct: meta.rate, emi: 0, monthsLeft: type === 'credit_card' ? 0 : 60 };
}

export function finalizeLiability(d: LiabilityDraft): LiabilityDraft {
  let emi = d.emi;
  let months = d.monthsLeft;
  if (!emi && d.outstanding && months && d.type !== 'credit_card') emi = Math.round(calcEmi(d.outstanding, d.ratePct, months));
  if (emi && !months && d.outstanding) months = monthsToRepay(d.outstanding, d.ratePct, emi);
  return { ...d, emi, monthsLeft: Number.isFinite(months) ? months : 0, principal: d.principal || d.outstanding };
}

export function LiabilityForm({ draft, onChange, showType = true }: { draft: LiabilityDraft; onChange: (d: LiabilityDraft) => void; showType?: boolean }) {
  const t = useTheme();
  const cc = draft.type === 'credit_card';
  const fin = finalizeLiability(draft);
  const totalInterest = fin.emi && fin.monthsLeft ? fin.emi * fin.monthsLeft - fin.outstanding : 0;
  const pre = !cc && fin.outstanding > 0 && fin.monthsLeft > 12 ? prepaymentImpact(fin.outstanding, fin.ratePct, fin.monthsLeft, { extraYearly: fin.emi }) : null;
  return (
    <View style={{ gap: space.md }}>
      {showType ? (
        <ChipGroup
          options={LIABILITY_TYPES.map((x) => ({ value: x.value, label: x.label, icon: x.icon }))}
          value={draft.type}
          onChange={(ty) => {
            const m = LIABILITY_TYPES.find((x) => x.value === ty)!;
            onChange({ ...draft, type: ty, name: draft.name === LIABILITY_TYPES.find((x) => x.value === draft.type)?.label ? m.label : draft.name, ratePct: m.rate });
          }}
        />
      ) : null}
      <TextField label="Name" value={draft.name} onChange={(name) => onChange({ ...draft, name })} />
      <TextField label="Lender" value={draft.lender ?? ''} onChange={(lender) => onChange({ ...draft, lender })} placeholder="SBI, HDFC, Bajaj…" />
      <AmountField label={cc ? 'Amount due' : 'Outstanding principal'} value={draft.outstanding} onChange={(outstanding) => onChange({ ...draft, outstanding })} />
      <NumberField label="Interest rate (yearly)" value={draft.ratePct} onChange={(ratePct) => onChange({ ...draft, ratePct })} suffix="%" />
      {!cc ? (
        <>
          <NumberField label="Months left" value={draft.monthsLeft} onChange={(monthsLeft) => onChange({ ...draft, monthsLeft: Math.round(monthsLeft) })} decimals={0} />
          <AmountField label="EMI" value={draft.emi} onChange={(emi) => onChange({ ...draft, emi })} hint={!draft.emi && fin.emi ? `Leave blank — we estimate ${formatINR(fin.emi)}` : undefined} />
          <NumberField label="EMI date (day of month)" value={draft.emiDay ?? 5} onChange={(v) => onChange({ ...draft, emiDay: Math.max(1, Math.min(28, Math.round(v))) })} decimals={0} />
        </>
      ) : null}
      {fin.outstanding > 0 ? (
        <Animated.View entering={FadeIn.duration(180)}>
          <Card style={{ backgroundColor: cc || fin.ratePct >= 12 ? 'rgba(220,60,61,0.08)' : t.primarySoft }}>
            {cc ? (
              <Txt>⚠ Credit card interest of ~{fin.ratePct}% a year costs you ~{formatINR((fin.outstanding * fin.ratePct) / 1200)} every month. Clear this before investing anywhere.</Txt>
            ) : (
              <>
                <Txt variant="h3">Interest still to pay: {formatINR(Math.max(0, totalInterest))}</Txt>
                {pre && pre.interestSaved > 0 ? (
                  <Txt variant="small" dim style={{ marginTop: 4 }}>
                    Paying one extra EMI each year saves {formatINR(pre.interestSaved)} and finishes {Math.floor(pre.monthsSaved / 12)}y {pre.monthsSaved % 12}m early.
                  </Txt>
                ) : null}
              </>
            )}
          </Card>
        </Animated.View>
      ) : null}
    </View>
  );
}
