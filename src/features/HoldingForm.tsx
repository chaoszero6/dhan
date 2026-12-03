import { View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { HOLDING_LABEL } from '@/engine/allocation';
import { chitRisks } from '@/engine/chit';
import { formatINR, formatINRShort } from '@/engine/format';
import { goldScheme } from '@/engine/goldScheme';
import { stepUpSip } from '@/engine/sip';
import type { Holding, HoldingMeta, HoldingType } from '@/engine/types';
import { AmountField, NumberField, TextField } from '@/ui/inputs';
import { Card, ChipGroup, Pressy, Row, Toggle, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';
import { HOLDING_FIELDS, HOLDING_GROUPS, HOLDING_ICON, computedValues, type FieldDef } from './holdingFields';

export type HoldingDraft = Omit<Holding, 'id' | 'updatedAt'> & { id?: string };

export function emptyHolding(type: HoldingType): HoldingDraft {
  return { type, name: HOLDING_LABEL[type], investedAmount: 0, currentValue: 0, meta: type === 'nps' ? { npsEquityPct: 50 } : type === 'chit_registered' ? { commissionPct: 5 } : type === 'gold_scheme' ? { installmentsTotal: 11, bonusInstallments: 1 } : type === 'sip' ? { stepUpPct: 10, expectedReturnPct: 12, fundCategory: 'index' } : {}, isEmergency: type === 'bank_cash' };
}

export function finalizeHolding(d: HoldingDraft): HoldingDraft {
  const v = computedValues(d.type, d.meta, d.investedAmount, d.currentValue);
  return { ...d, ...v, currentValue: v.currentValue || (d.type === 'sip' || d.type === 'nps' ? v.investedAmount : v.currentValue) };
}

export function TypePicker({ onPick }: { onPick: (t: HoldingType) => void }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.lg }}>
      {HOLDING_GROUPS.map((g, gi) => (
        <Animated.View key={g.title} entering={FadeInDown.duration(180).delay(Math.min(gi, 4) * 20)}>
          <Txt variant="small" dim style={{ fontWeight: '700', marginBottom: 8 }}>{g.title.toUpperCase()}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {g.types.map((ty) => (
              <Pressy key={ty} onPress={() => onPick(ty)} accessibilityRole="button" accessibilityLabel={HOLDING_LABEL[ty]}>
                <View style={{ width: 104, height: 92, borderRadius: radius.lg, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 6 }}>
                  <Txt style={{ fontSize: 26 }}>{HOLDING_ICON[ty]}</Txt>
                  <Txt variant="tiny" style={{ textAlign: 'center' }} numberOfLines={2}>{HOLDING_LABEL[ty]}</Txt>
                </View>
              </Pressy>
            ))}
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

function Field({ f, draft, set }: { f: FieldDef; draft: HoldingDraft; set: (d: HoldingDraft) => void }) {
  const top = ['investedAmount', 'currentValue', 'institution', 'startDate', 'maturityDate', 'isEmergency'].includes(f.key);
  const get = (): unknown => (top ? (draft as unknown as Record<string, unknown>)[f.key] : (draft.meta as Record<string, unknown>)[f.key]);
  const put = (v: unknown) => (top ? set({ ...draft, [f.key]: v }) : set({ ...draft, meta: { ...draft.meta, [f.key]: v } as HoldingMeta }));
  switch (f.kind) {
    case 'amount':
      return <AmountField label={f.label} hint={f.hint} value={(get() as number) ?? 0} onChange={put} />;
    case 'number':
    case 'day':
      return <NumberField label={f.label} hint={f.hint} value={(get() as number) ?? 0} onChange={(v) => put(f.kind === 'day' ? Math.max(1, Math.min(31, Math.round(v))) : v)} decimals={f.kind === 'day' ? 0 : 3} />;
    case 'pct':
      return <NumberField label={f.label} hint={f.hint} value={(get() as number) ?? 0} onChange={put} suffix="%" />;
    case 'text':
    case 'date':
      return <TextField label={f.label} hint={f.hint} value={(get() as string) ?? ''} onChange={put} placeholder={f.kind === 'date' ? '2030-04-01' : undefined} />;
    case 'toggle':
      return <Toggle label={f.label} value={!!get()} onChange={put} detail={f.hint} />;
    case 'select':
      return (
        <View style={{ gap: 6 }}>
          <Txt variant="small" dim style={{ fontWeight: '600' }}>{f.label}</Txt>
          <ChipGroup options={f.options ?? []} value={(get() as string) ?? ''} onChange={put} />
        </View>
      );
  }
}

export function HoldingForm({ draft, onChange, compact }: { draft: HoldingDraft; onChange: (d: HoldingDraft) => void; compact?: boolean }) {
  const fields = HOLDING_FIELDS[draft.type];
  const fin = finalizeHolding(draft);
  return (
    <View style={{ gap: space.md }}>
      <TextField label="Name" value={draft.name} onChange={(name) => onChange({ ...draft, name })} placeholder={HOLDING_LABEL[draft.type]} />
      {fields.map((f) => (
        <Animated.View key={String(f.key)} entering={FadeIn.duration(180)}>
          <Field f={f} draft={draft} set={onChange} />
        </Animated.View>
      ))}
      {!compact ? <Insights draft={fin} /> : null}
    </View>
  );
}

/** Contextual mini-projections shown while editing. */
function Insights({ draft }: { draft: HoldingDraft }) {
  const t = useTheme();
  const m = draft.meta;
  if (draft.type === 'sip' && m.monthlyAmount) {
    const r = m.expectedReturnPct ?? 12;
    const rows = [5, 10, 15, 20].map((y) => ({ y, flat: stepUpSip(m.monthlyAmount!, r, y, null, draft.currentValue).value, up: stepUpSip(m.monthlyAmount!, r, y, { kind: 'pct', value: m.stepUpPct ?? 0 }, draft.currentValue).value }));
    return (
      <Card style={{ backgroundColor: t.primarySoft }}>
        <Txt variant="h3">Where this SIP can go</Txt>
        <Txt variant="small" dim style={{ marginBottom: 8 }}>At {r}% a year, starting from today’s value</Txt>
        <Row style={{ paddingVertical: 4 }}>
          <Txt variant="small" dim style={{ flex: 1 }}>Years</Txt>
          <Txt variant="small" dim style={{ flex: 1, textAlign: 'right' }}>Flat SIP</Txt>
          <Txt variant="small" dim style={{ flex: 1, textAlign: 'right' }}>{m.stepUpPct ?? 0}% step-up</Txt>
        </Row>
        {rows.map((x) => (
          <Row key={x.y} style={{ paddingVertical: 4 }}>
            <Txt style={{ flex: 1 }}>{x.y}y</Txt>
            <Txt style={{ flex: 1, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{formatINRShort(x.flat)}</Txt>
            <Txt style={{ flex: 1, textAlign: 'right', fontWeight: '700', fontVariant: ['tabular-nums'] }}>{formatINRShort(x.up)}</Txt>
          </Row>
        ))}
      </Card>
    );
  }
  if (draft.type === 'gold_scheme' && m.monthlyAmount && m.installmentsTotal) {
    const g = goldScheme({ monthly: m.monthlyAmount, installments: m.installmentsTotal, bonusInstallments: m.bonusInstallments ?? 0 });
    const left = Math.max(0, m.installmentsTotal - (m.installmentsPaid ?? 0));
    return (
      <Card style={{ backgroundColor: t.primarySoft }}>
        <Txt variant="h3">Scheme summary</Txt>
        <Txt dim style={{ marginTop: 4 }}>{left} instalments left · Maturity value {formatINR(g.maturityValue)}</Txt>
        <Txt dim>Effective return ≈ {g.effectiveReturnPct?.toFixed(1)}% p.a. (only if you buy jewellery from them)</Txt>
      </Card>
    );
  }
  if (draft.type === 'chit_registered' || draft.type === 'chit_private') {
    const left = Math.max(0, (m.members ?? 0) - (m.monthsPaid ?? 0));
    return (
      <Card style={{ backgroundColor: draft.type === 'chit_private' ? 'rgba(220,60,61,0.08)' : t.primarySoft }}>
        <Txt variant="h3">{m.prized ? `You still owe ~${formatINR(left * (m.monthlyAmount ?? 0))}` : `${left} months to go`}</Txt>
        {chitRisks(draft.type === 'chit_registered').slice(0, 2).map((r) => (
          <Txt key={r} variant="small" dim style={{ marginTop: 4 }}>• {r}</Txt>
        ))}
      </Card>
    );
  }
  if (draft.type === 'stock' && m.qty && m.avgPrice) {
    const pl = draft.currentValue - draft.investedAmount;
    return (
      <Card>
        <Txt variant="h3" color={pl >= 0 ? t.goodText : t.criticalText}>{pl >= 0 ? '▲' : '▼'} {formatINR(Math.abs(pl))} ({((pl / Math.max(1, draft.investedAmount)) * 100).toFixed(1)}%)</Txt>
        <Txt variant="small" dim>Value {formatINR(draft.currentValue)} · Invested {formatINR(draft.investedAmount)}</Txt>
      </Card>
    );
  }
  return null;
}
