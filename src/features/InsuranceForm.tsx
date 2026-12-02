import { View } from 'react-native';

import type { Insurance } from '@/engine/types';
import { AmountField, TextField } from '@/ui/inputs';
import { ChipGroup, Segmented, Toggle, Txt } from '@/ui/primitives';
import { space } from '@/ui/theme';

export type InsuranceDraft = Omit<Insurance, 'id' | 'updatedAt'> & { id?: string };

export const INSURANCE_KINDS: { value: Insurance['kind']; label: string; icon: string }[] = [
  { value: 'term', label: 'Term life', icon: '🛡️' },
  { value: 'health', label: 'Health', icon: '🏥' },
  { value: 'life_endowment', label: 'LIC / Endowment', icon: '📜' },
  { value: 'ulip', label: 'ULIP', icon: '📈' },
  { value: 'vehicle', label: 'Vehicle', icon: '🚗' },
  { value: 'home', label: 'Home', icon: '🏠' },
  { value: 'other', label: 'Other', icon: '📄' },
];

export function emptyInsurance(kind: Insurance['kind'] = 'health'): InsuranceDraft {
  return { kind, cover: 0, premium: 0, premiumFrequency: 'yearly', coversFamily: kind === 'health' };
}

export function InsuranceForm({ draft, onChange }: { draft: InsuranceDraft; onChange: (d: InsuranceDraft) => void }) {
  return (
    <View style={{ gap: space.md }}>
      <ChipGroup options={INSURANCE_KINDS.map((k) => ({ value: k.value, label: k.label, icon: k.icon }))} value={draft.kind} onChange={(kind) => onChange({ ...draft, kind })} />
      <TextField label="Insurer" value={draft.insurer ?? ''} onChange={(insurer) => onChange({ ...draft, insurer })} placeholder="HDFC Life, Star Health, LIC…" />
      <AmountField label="Sum assured / cover" value={draft.cover} onChange={(cover) => onChange({ ...draft, cover })} />
      <AmountField label="Premium" value={draft.premium} onChange={(premium) => onChange({ ...draft, premium })} />
      <Segmented options={[{ value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'yearly', label: 'Yearly' }]} value={draft.premiumFrequency} onChange={(premiumFrequency) => onChange({ ...draft, premiumFrequency })} />
      <TextField label="Renewal date (YYYY-MM-DD)" value={draft.renewalDate ?? ''} onChange={(renewalDate) => onChange({ ...draft, renewalDate })} placeholder="2027-03-15" />
      {draft.kind === 'health' ? <Toggle label="Family floater" value={!!draft.coversFamily} onChange={(coversFamily) => onChange({ ...draft, coversFamily })} /> : null}
      {draft.kind === 'life_endowment' || draft.kind === 'ulip' ? (
        <Txt variant="small" dim>
          Tip: endowment/ULIP plans usually return 4–6% and give low cover. A pure term plan + separate investing typically does better — check the surrender value before deciding.
        </Txt>
      ) : null}
    </View>
  );
}
