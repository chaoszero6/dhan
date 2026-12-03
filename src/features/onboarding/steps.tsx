/** The individual wizard steps. Each takes the draft and a patch setter. */
import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, LinearTransition, ZoomIn } from 'react-native-reanimated';

import { ASSET_CLASSES, ASSET_CLASS_LABEL, HOLDING_LABEL } from '@/engine/allocation';
import { tierSplit } from '@/engine/budget';
import { formatINR, formatINRShort } from '@/engine/format';
import { inflate } from '@/engine/sip';
import { compareRegimes } from '@/engine/tax';
import type { HoldingType, LiabilityType } from '@/engine/types';
import { emptyHolding, finalizeHolding, HoldingForm, type HoldingDraft } from '@/features/HoldingForm';
import { GOAL_KINDS } from '@/features/goals';
import { HOLDING_ICON } from '@/features/holdingFields';
import { emptyLiability, finalizeLiability, LIABILITY_TYPES, LiabilityForm, type LiabilityDraft } from '@/features/LiabilityForm';
import { captureDisabledInBuild, captureSources, captureSupported } from '@/native/spendCapture';
import { BackfillPanel, useCapturePermissions } from '@/features/captureUi';
import { Donut, Legend, SegmentBar } from '@/ui/charts';
import { haptic } from '@/ui/haptics';
import { AmountField, AmountSlider, Slider, Stepper, TextField } from '@/ui/inputs';
import { Sheet } from '@/ui/layout';
import { PinPad } from '@/ui/PinPad';
import { Badge, Button, Card, Chip, ChipGroup, Pressy, Row, Segmented, Toggle, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';
import { draftCommitted, draftIncome, draftTarget, draftToCommit, FIXED_COSTS, riskFromAnswers, RISK_QUIZ, type OnboardingDraft } from './model';

export interface StepProps {
  d: OnboardingDraft;
  set: (patch: Partial<OnboardingDraft>) => void;
}

export function Q({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <View style={{ gap: space.lg }}>
      <Animated.View entering={FadeInDown.duration(180)} style={{ gap: 6 }}>
        <Txt variant="h1">{title}</Txt>
        {sub ? <Txt dim>{sub}</Txt> : null}
      </Animated.View>
      <Animated.View entering={FadeInDown.delay(30).duration(180)} style={{ gap: space.lg }}>
        {children}
      </Animated.View>
    </View>
  );
}

function Label({ children }: { children: ReactNode }) {
  return (
    <Txt variant="small" dim style={{ fontWeight: '700' }}>
      {children}
    </Txt>
  );
}

function Tile({ icon, label, selected, onPress, sub }: { icon: string; label: string; selected?: boolean; onPress: () => void; sub?: string }) {
  const t = useTheme();
  return (
    <Pressy onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: !!selected }} accessibilityLabel={label}>
      <View style={{ width: 104, minHeight: 96, borderRadius: radius.lg, backgroundColor: selected ? t.primarySoft : t.surface, borderWidth: selected ? 2 : 1, borderColor: selected ? t.primary : t.border, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 4 }}>
        <Txt style={{ fontSize: 26 }}>{icon}</Txt>
        <Txt variant="tiny" style={{ textAlign: 'center', fontWeight: selected ? '700' : '500' }} numberOfLines={2}>
          {label}
        </Txt>
        {sub ? (
          <Txt variant="tiny" color={t.primary} style={{ fontWeight: '700' }}>
            {sub}
          </Txt>
        ) : null}
      </View>
    </Pressy>
  );
}

// ---------------- 0 Welcome ----------------
export function Welcome() {
  const t = useTheme();
  const points = [
    ['🔒', 'Private by design', 'Everything stays on your phone. No account, no ads, no data selling.'],
    ['🧭', 'Advice from your numbers', '“I have ₹10k — what should I do?” answered for your situation.'],
    ['📊', 'See where money goes', 'Spends tracked automatically from bank SMS (Android).'],
    ['⏱️', 'About 5 minutes', 'Skip anything — you can fill it later.'],
  ];
  return (
    <View style={{ gap: space.xl, paddingTop: space.xl }}>
      <Animated.View entering={ZoomIn.duration(200)} style={{ alignItems: 'center' }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: t.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Txt style={{ fontSize: 52 }}>🪷</Txt>
        </View>
      </Animated.View>
      <Animated.View entering={FadeInUp.duration(180).delay(30)} style={{ alignItems: 'center', gap: 6 }}>
        <Txt variant="hero">Dhan</Txt>
        <Txt dim style={{ textAlign: 'center' }}>Your money, organised — savings, loans, spends and a plan to grow.</Txt>
      </Animated.View>
      <View style={{ gap: space.md }}>
        {points.map(([icon, title, body], i) => (
          <Animated.View key={title} entering={FadeInDown.duration(180).delay(40 + i * 20)}>
            <Row align="flex-start" gap={14}>
              <Txt style={{ fontSize: 24 }}>{icon}</Txt>
              <View style={{ flex: 1 }}>
                <Txt variant="h3">{title}</Txt>
                <Txt variant="small" dim>
                  {body}
                </Txt>
              </View>
            </Row>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

// ---------------- 1 About ----------------
export function About({ d, set }: StepProps) {
  return (
    <Q title="Tell us about you" sub="This sets your emergency-fund target, insurance needs and investment mix.">
      <TextField label="What should we call you?" value={d.name} onChange={(name) => set({ name })} placeholder="Your first name" />
      <Slider label="Age" value={d.age} min={18} max={75} onChange={(age) => set({ age })} format={(v) => `${v} yrs`} />
      <View style={{ gap: 8 }}>
        <Label>Where do you live?</Label>
        <ChipGroup options={[{ value: 'metro', label: 'Metro city', icon: '🏙️' }, { value: 'tier2', label: 'Tier-2 city', icon: '🏘️' }, { value: 'tier3', label: 'Town / village', icon: '🌾' }]} value={d.cityTier} onChange={(cityTier) => set({ cityTier })} />
      </View>
      <Segmented options={[{ value: 'single', label: 'Single' }, { value: 'married', label: 'Married' }]} value={d.maritalStatus} onChange={(maritalStatus) => set({ maritalStatus })} />
      <Stepper label="Children" value={d.kids.length} min={0} max={6} onChange={(n) => set({ kids: n > d.kids.length ? [...d.kids, ...Array(n - d.kids.length).fill(5)] : d.kids.slice(0, n) })} />
      {d.kids.length ? (
        <Animated.View entering={FadeIn.duration(180)} layout={LinearTransition.duration(150)} style={{ gap: 8 }}>
          {d.kids.map((age, i) => (
            <Slider key={i} label={`Child ${i + 1} age`} value={age} min={0} max={25} onChange={(v) => set({ kids: d.kids.map((k, j) => (j === i ? v : k)) })} format={(v) => `${v} yrs`} />
          ))}
        </Animated.View>
      ) : null}
      <Stepper label="Parents who depend on you" value={d.dependentParents} min={0} max={4} onChange={(dependentParents) => set({ dependentParents })} />
      <View style={{ gap: 8 }}>
        <Label>How do you earn?</Label>
        <ChipGroup
          options={[
            { value: 'salaried', label: 'Salaried', icon: '💼' },
            { value: 'business', label: 'Business', icon: '🏪' },
            { value: 'freelancer', label: 'Freelance', icon: '🧑‍💻' },
            { value: 'homemaker', label: 'Homemaker', icon: '🏡' },
            { value: 'retired', label: 'Retired', icon: '🧓' },
            { value: 'student', label: 'Student', icon: '🎒' },
          ]}
          value={d.employment}
          onChange={(employment) => set({ employment })}
        />
      </View>
      {d.employment === 'salaried' || d.employment === 'business' || d.employment === 'freelancer' ? (
        <View style={{ gap: 8 }}>
          <Label>How secure is that income?</Label>
          <Segmented options={[{ value: 'stable', label: 'Very secure' }, { value: 'average', label: 'Okay' }, { value: 'unstable', label: 'Uncertain' }]} value={d.jobStability} onChange={(jobStability) => set({ jobStability })} />
        </View>
      ) : null}
    </Q>
  );
}

// ---------------- 2 Income ----------------
export function IncomeStep({ d, set }: StepProps) {
  const t = useTheme();
  const [help, setHelp] = useState(false);
  const gross = d.annualGross || Math.round(d.monthlyTakeHome * 12 * 1.15);
  const cmp = compareRegimes({ grossSalary: gross, sec80C: 150000, sec80D: 25000 });
  const split = tierSplit(draftIncome(d));
  return (
    <Q title="Money coming in" sub="Monthly amounts that actually reach your bank account.">
      <AmountField label="Your monthly take-home" value={d.monthlyTakeHome} onChange={(monthlyTakeHome) => set({ monthlyTakeHome })} large />
      <Row gap={8} style={{ flexWrap: 'wrap' }}>
        {[25000, 50000, 75000, 100000, 150000, 250000].map((v) => (
          <Chip key={v} label={formatINRShort(v)} selected={d.monthlyTakeHome === v} onPress={() => set({ monthlyTakeHome: v })} />
        ))}
      </Row>
      <AmountField label="Other monthly income (rent, interest, side work)" value={d.otherMonthlyIncome} onChange={(otherMonthlyIncome) => set({ otherMonthlyIncome })} />
      {d.maritalStatus === 'married' ? <AmountField label="Spouse’s monthly take-home (optional)" value={d.spouseIncome} onChange={(spouseIncome) => set({ spouseIncome })} /> : null}
      <AmountField label="Annual gross salary / CTC (for tax)" value={d.annualGross} onChange={(annualGross) => set({ annualGross })} hint={d.annualGross ? undefined : `We’ll assume ≈ ${formatINRShort(gross)}`} />
      <View style={{ gap: 8 }}>
        <Label>Income-tax regime</Label>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          <Chip label="New regime" selected={d.taxRegime === 'new'} onPress={() => set({ taxRegime: 'new' })} />
          <Chip label="Old regime" selected={d.taxRegime === 'old'} onPress={() => set({ taxRegime: 'old' })} />
          <Chip label="Help me choose" icon="🤔" selected={help} onPress={() => setHelp(!help)} />
        </Row>
        {help ? (
          <Animated.View entering={FadeInDown.duration(180)}>
            <Card style={{ backgroundColor: t.primarySoft, borderColor: 'transparent' }}>
              <Txt>
                With ₹1.5L in 80C and ₹25k health insurance, the <Txt style={{ fontWeight: '800' }}>{cmp.better} regime</Txt> saves about {formatINR(cmp.saving)} a year (new: {formatINR(cmp.new.totalTax)} · old: {formatINR(cmp.old.totalTax)}).
              </Txt>
              <Button small title={`Use ${cmp.better} regime`} style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => { set({ taxRegime: cmp.better }); setHelp(false); }} />
            </Card>
          </Animated.View>
        ) : null}
      </View>
      {draftIncome(d) > 0 ? (
        <Card>
          <Txt variant="small" dim>
            Suggested split for a {formatINRShort(draftIncome(d))}/month household
          </Txt>
          <View style={{ marginTop: 10 }}>
            <SegmentBar parts={[{ label: `Needs ${split.need}%`, value: split.need, color: t.seriesList[0] }, { label: `Wants ${split.want}%`, value: split.want, color: t.seriesList[1] }, { label: `Save ${split.save}%`, value: split.save, color: t.seriesList[5] }]} />
          </View>
        </Card>
      ) : null}
    </Q>
  );
}

// ---------------- 3 Fixed costs ----------------
export function CostsStep({ d, set }: StepProps) {
  const t = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  const income = draftIncome(d);
  const { fixed } = draftCommitted(d);
  const split = tierSplit(income);
  const pct = income ? Math.round((fixed / income) * 100) : 0;
  const fc = FIXED_COSTS.find((f) => f.key === open);
  return (
    <Q title="Regular monthly costs" sub="Tap what you pay every month. Rough numbers are fine.">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {FIXED_COSTS.map((f) => (
          <Tile key={f.key} icon={f.icon} label={f.label} selected={(d.fixedCosts[f.key] ?? 0) > 0} sub={d.fixedCosts[f.key] ? formatINRShort(d.fixedCosts[f.key]) : undefined} onPress={() => { if (!d.fixedCosts[f.key]) set({ fixedCosts: { ...d.fixedCosts, [f.key]: f.typical } }); setOpen(f.key); }} />
        ))}
      </View>
      {income > 0 ? (
        <Card>
          <Row justify="space-between">
            <Txt variant="h3">{formatINR(fixed)}/month</Txt>
            <Badge label={`${pct}% of income`} tone={pct > split.need ? 'warning' : 'good'} />
          </Row>
          <View style={{ marginTop: 10 }}>
            <SegmentBar parts={[{ label: 'Fixed costs', value: fixed, color: t.seriesList[0] }, { label: 'Left for everything else', value: Math.max(0, income - fixed), color: t.surfacePressed }]} />
          </View>
          <Txt variant="small" dim style={{ marginTop: 8 }}>
            {pct > split.need ? `Fixed costs are above the ~${split.need}% “needs” share for your income. We’ll look for room in the Spend tab.` : `Within the ~${split.need}% “needs” share for your income. 👍`}
          </Txt>
        </Card>
      ) : null}
      <Sheet visible={!!fc} onClose={() => setOpen(null)} title={fc ? `${fc.icon} ${fc.label}` : ''}>
        {fc ? (
          <View style={{ gap: space.md }}>
            <AmountField label="Per month" value={d.fixedCosts[fc.key] ?? 0} onChange={(v) => set({ fixedCosts: { ...d.fixedCosts, [fc.key]: v } })} large autoFocus />
            <Row gap={8}>
              <Button title="Done" onPress={() => setOpen(null)} style={{ flex: 1 }} />
              <Button title="Remove" kind="ghost" onPress={() => { const { [fc.key]: _, ...rest } = d.fixedCosts; set({ fixedCosts: rest }); setOpen(null); }} />
            </Row>
          </View>
        ) : null}
      </Sheet>
    </Q>
  );
}

// ---------------- 4 What you own ----------------
const OWN_TYPES: HoldingType[] = ['bank_cash', 'fd', 'rd', 'sip', 'mf_lumpsum', 'stock', 'gold_scheme', 'gold_physical', 'gold_etf', 'sgb', 'nps', 'epf', 'ppf', 'ssy', 'chit_registered', 'chit_private', 'lent_out', 'real_estate', 'crypto', 'other'];

function summaryOf(h: HoldingDraft): string {
  const f = finalizeHolding(h);
  if (h.type === 'sip' && h.meta.monthlyAmount) return `${formatINRShort(h.meta.monthlyAmount)}/mo${f.currentValue ? ` · ${formatINRShort(f.currentValue)}` : ''}`;
  return f.currentValue ? formatINRShort(f.currentValue) : 'Tap to fill';
}

export function OwnStep({ d, set }: StepProps) {
  const t = useTheme();
  const [editing, setEditing] = useState<number | null>(null);
  const counts = (ty: HoldingType) => d.holdings.filter((h) => h.type === ty).length;
  const add = (ty: HoldingType) => {
    haptic.tap();
    set({ holdings: [...d.holdings, emptyHolding(ty)] });
    setEditing(d.holdings.length);
  };
  const cur = editing !== null ? d.holdings[editing] : null;
  const total = d.holdings.reduce((s, h) => s + finalizeHolding(h).currentValue, 0);
  return (
    <Q title="What do you have?" sub="Tap everything you hold. Add as many SIPs, FDs or chits as you like.">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {OWN_TYPES.map((ty) => (
          <Tile key={ty} icon={HOLDING_ICON[ty]} label={HOLDING_LABEL[ty]} selected={counts(ty) > 0} sub={counts(ty) > 1 ? `×${counts(ty)}` : undefined} onPress={() => add(ty)} />
        ))}
      </View>
      {d.holdings.length ? (
        <Animated.View layout={LinearTransition.duration(150)} style={{ gap: 8 }}>
          <Row justify="space-between">
            <Label>Added ({d.holdings.length})</Label>
            <Txt variant="h3">{formatINRShort(total)}</Txt>
          </Row>
          {d.holdings.map((h, i) => (
            <Animated.View key={i} entering={FadeInDown.duration(180)} layout={LinearTransition.duration(150)}>
              <Pressy onPress={() => setEditing(i)}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
                  <Txt style={{ fontSize: 20 }}>{HOLDING_ICON[h.type]}</Txt>
                  <View style={{ flex: 1 }}>
                    <Txt style={{ fontWeight: '700' }}>{h.name}</Txt>
                    <Txt variant="tiny" faint>
                      {summaryOf(h)}
                    </Txt>
                  </View>
                  <Txt onPress={() => set({ holdings: d.holdings.filter((_, j) => j !== i) })} style={{ padding: 6 }} accessibilityLabel={`Remove ${h.name}`}>
                    ✕
                  </Txt>
                </View>
              </Pressy>
            </Animated.View>
          ))}
        </Animated.View>
      ) : null}
      <Sheet visible={!!cur} onClose={() => setEditing(null)} title={cur ? `${HOLDING_ICON[cur.type]} ${HOLDING_LABEL[cur.type]}` : ''} footer={<Button title="Done" onPress={() => setEditing(null)} />}>
        {cur && editing !== null ? (
          <HoldingForm compact draft={cur} onChange={(h) => set({ holdings: d.holdings.map((x, j) => (j === editing ? h : x)) })} />
        ) : null}
      </Sheet>
    </Q>
  );
}

// ---------------- 5 What you owe ----------------
export function OweStep({ d, set }: StepProps) {
  const t = useTheme();
  const [editing, setEditing] = useState<number | null>(null);
  const add = (ty: LiabilityType) => {
    haptic.tap();
    set({ liabilities: [...d.liabilities, emptyLiability(ty)] });
    setEditing(d.liabilities.length);
  };
  const cur = editing !== null ? d.liabilities[editing] : null;
  const emi = d.liabilities.reduce((s, l) => s + finalizeLiability(l).emi, 0);
  const income = draftIncome(d);
  return (
    <Q title="Any loans or dues?" sub="Including credit-card balance and money borrowed from family. Skip if none — great!">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {LIABILITY_TYPES.map((l) => (
          <Tile key={l.value} icon={l.icon} label={l.label} selected={d.liabilities.some((x) => x.type === l.value)} onPress={() => add(l.value)} />
        ))}
      </View>
      {d.liabilities.length ? (
        <Animated.View layout={LinearTransition.duration(150)} style={{ gap: 8 }}>
          {d.liabilities.map((l, i) => {
            const f = finalizeLiability(l);
            return (
              <Animated.View key={i} entering={FadeInDown.duration(180)} layout={LinearTransition.duration(150)}>
                <Pressy onPress={() => setEditing(i)}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}>
                    <Txt style={{ fontSize: 20 }}>{LIABILITY_TYPES.find((x) => x.value === l.type)?.icon}</Txt>
                    <View style={{ flex: 1 }}>
                      <Txt style={{ fontWeight: '700' }}>{l.name}</Txt>
                      <Txt variant="tiny" faint>
                        {f.outstanding ? `${formatINRShort(f.outstanding)} left · ${f.ratePct}%${f.emi ? ` · EMI ${formatINRShort(f.emi)}` : ''}` : 'Tap to fill'}
                      </Txt>
                    </View>
                    <Txt onPress={() => set({ liabilities: d.liabilities.filter((_, j) => j !== i) })} style={{ padding: 6 }}>
                      ✕
                    </Txt>
                  </View>
                </Pressy>
              </Animated.View>
            );
          })}
          {income > 0 && emi > 0 ? (
            <Card>
              <Row justify="space-between">
                <Txt>Total EMIs</Txt>
                <Badge label={`${formatINR(emi)} · ${Math.round((emi / income) * 100)}% of income`} tone={emi / income > 0.4 ? 'critical' : emi / income > 0.3 ? 'warning' : 'good'} />
              </Row>
              <Txt variant="small" dim style={{ marginTop: 6 }}>
                {emi / income > 0.4 ? 'Above 40% is risky — one bad month and you could miss payments.' : 'Healthy if under 30–40% of take-home.'}
              </Txt>
            </Card>
          ) : null}
        </Animated.View>
      ) : (
        <Card style={{ alignItems: 'center' }}>
          <Txt>🎉 No loans? Tap Continue.</Txt>
        </Card>
      )}
      <Sheet visible={!!cur} onClose={() => setEditing(null)} title={cur?.name} footer={<Button title="Done" onPress={() => setEditing(null)} />}>
        {cur && editing !== null ? <LiabilityForm showType={false} draft={cur} onChange={(l: LiabilityDraft) => set({ liabilities: d.liabilities.map((x, j) => (j === editing ? l : x)) })} /> : null}
      </Sheet>
    </Q>
  );
}

// ---------------- 6 Protection ----------------
export function ProtectStep({ d, set }: StepProps) {
  const t = useTheme();
  const annual = draftIncome(d) * 12;
  const dependents = d.kids.length + d.dependentParents + (d.maritalStatus === 'married' ? 1 : 0);
  const needTerm = dependents > 0 && annual > 0;
  const essentials = draftCommitted(d).total || draftIncome(d) * 0.6;
  const months = d.employment === 'freelancer' || d.employment === 'business' || d.jobStability === 'unstable' ? 12 : dependents ? 8 : 6;
  const target = essentials * months;
  return (
    <Q title="Your safety net" sub="Before investing, make sure a job loss or hospital bill can’t knock you down.">
      <Card style={{ gap: space.md }}>
        <Txt variant="h3">🛟 Emergency savings</Txt>
        <Txt variant="small" dim>
          Money in savings account / FD / liquid fund you can use within a day.
        </Txt>
        <AmountField value={d.emergencySavings} onChange={(emergencySavings) => set({ emergencySavings })} />
        <Txt variant="small" color={d.emergencySavings >= target ? t.goodText : t.textDim}>
          Target for you: {formatINRShort(target)} ({months} months of essentials){d.emergencySavings >= target ? ' ✓' : ''}
        </Txt>
      </Card>
      <Card style={{ gap: space.md }}>
        <Toggle label="🛡️ I have term life insurance" detail={needTerm ? `Suggested cover: ${formatINRShort(annual * 10)}–${formatINRShort(annual * 15)}` : 'Needed if anyone depends on your income'} value={d.term.has} onChange={(has) => set({ term: { ...d.term, has, cover: d.term.cover || (has ? annual * 10 : 0) } })} />
        {d.term.has ? (
          <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md }}>
            <AmountField label="Cover (sum assured)" value={d.term.cover} onChange={(cover) => set({ term: { ...d.term, cover } })} />
            <AmountField label="Yearly premium" value={d.term.premium} onChange={(premium) => set({ term: { ...d.term, premium } })} />
          </Animated.View>
        ) : null}
      </Card>
      <Card style={{ gap: space.md }}>
        <Toggle label="🏥 I have health insurance" detail="Your own policy, not only employer cover" value={d.health.has} onChange={(has) => set({ health: { ...d.health, has, cover: d.health.cover || (has ? 500000 : 0) } })} />
        {d.health.has ? (
          <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md }}>
            <AmountField label="Cover" value={d.health.cover} onChange={(cover) => set({ health: { ...d.health, cover } })} />
            <AmountField label="Yearly premium" value={d.health.premium} onChange={(premium) => set({ health: { ...d.health, premium } })} />
            <Toggle label="Family floater" value={d.health.family} onChange={(family) => set({ health: { ...d.health, family } })} />
          </Animated.View>
        ) : null}
      </Card>
    </Q>
  );
}

// ---------------- 7 Goals ----------------
export function GoalsStep({ d, set }: StepProps) {
  const t = useTheme();
  return (
    <Q title="What are you saving for?" sub="Pick any. We’ll adjust for inflation and tell you the monthly SIP needed.">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {GOAL_KINDS.filter((k) => k.value !== 'emergency').map((k) => {
          const on = d.goals.some((g) => g.kind === k.value);
          return (
            <Tile
              key={k.value}
              icon={k.icon}
              label={k.label}
              selected={on}
              onPress={() =>
                set({
                  goals: on
                    ? d.goals.filter((g) => g.kind !== k.value)
                    : [...d.goals, { kind: k.value, name: k.label, targetToday: k.value === 'retirement' ? Math.max(k.cost, draftIncome(d) * 12 * 25) : k.cost, years: k.value === 'retirement' ? Math.max(1, 60 - d.age) : k.value === 'education' && d.kids.length ? Math.max(1, 18 - Math.max(...d.kids)) : k.years, inflationPct: k.inflation }],
                })
              }
            />
          );
        })}
      </View>
      {d.goals.map((g, i) => {
        const k = GOAL_KINDS.find((x) => x.value === g.kind);
        const fut = inflate(g.targetToday, g.inflationPct, g.years);
        const patch = (p: Partial<typeof g>) => set({ goals: d.goals.map((x, j) => (j === i ? { ...x, ...p } : x)) });
        return (
          <Animated.View key={g.kind + i} entering={FadeInDown.duration(180)} layout={LinearTransition.duration(150)}>
            <Card style={{ gap: space.md }}>
              <Txt variant="h3">
                {k?.icon} {g.name}
              </Txt>
              <AmountSlider label="Cost in today’s money" value={g.targetToday} onChange={(targetToday) => patch({ targetToday })} min={50000} max={g.kind === 'retirement' ? 100000000 : 20000000} step={50000} />
              <Slider label="In how many years?" value={g.years} min={1} max={40} onChange={(years) => patch({ years })} format={(v) => `${v} yrs · ${new Date().getFullYear() + v}`} />
              <Txt variant="small" color={t.primary} style={{ fontWeight: '700' }}>
                ≈ {formatINRShort(fut)} needed in {new Date().getFullYear() + g.years} at {g.inflationPct}% inflation
              </Txt>
            </Card>
          </Animated.View>
        );
      })}
    </Q>
  );
}

// ---------------- 8 Risk ----------------
export function RiskStep({ d, set }: StepProps) {
  const t = useTheme();
  const risk = riskFromAnswers(d.riskAnswers);
  const target = draftTarget(d);
  const data = ASSET_CLASSES.filter((c) => target[c] > 0).map((c) => ({ key: c, label: ASSET_CLASS_LABEL[c], value: target[c], color: t.series[c] }));
  return (
    <Q title="How do you feel about risk?" sub="Five quick questions. Your answers shape your ideal investment mix.">
      {RISK_QUIZ.map((q, qi) => (
        <Animated.View key={qi} entering={FadeInDown.duration(180).delay(Math.min(qi, 4) * 20)} style={{ gap: 8 }}>
          <Txt variant="h3">
            {qi + 1}. {q.q}
          </Txt>
          <Row gap={8} align="stretch">
            {q.options.map((o) => {
              const on = d.riskAnswers[qi] === o.score;
              return (
                <Pressy key={o.label} style={{ flex: 1 }} onPress={() => set({ riskAnswers: d.riskAnswers.map((a, j) => (j === qi ? o.score : a)), allocationOverride: null })}>
                  <View style={{ flex: 1, minHeight: 84, padding: 8, borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? t.primary : t.border, backgroundColor: on ? t.primarySoft : t.surface, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                    <Txt style={{ fontSize: 22 }}>{o.icon}</Txt>
                    <Txt variant="tiny" style={{ textAlign: 'center', fontWeight: on ? '700' : '500' }}>
                      {o.label}
                    </Txt>
                  </View>
                </Pressy>
              );
            })}
          </Row>
        </Animated.View>
      ))}
      <Card style={{ alignItems: 'center', gap: space.md }}>
        <Badge label={`${risk.profile[0].toUpperCase()}${risk.profile.slice(1)} investor · ${risk.score}/100`} tone="primary" />
        <Donut data={data} size={180} thickness={20} center={<Txt variant="h2">{target.equity}%</Txt>} />
        <Txt variant="tiny" faint>
          equity in your long-term money
        </Txt>
        <Legend items={data.map((x) => ({ label: x.label, color: x.color, value: `${x.value}%` }))} />
        <Slider
          label="Adjust equity share"
          value={target.equity}
          min={10}
          max={85}
          step={5}
          onChange={(eq) => {
            const rest = 100 - eq - target.gold - target.cash;
            set({ allocationOverride: { ...target, equity: eq, debt: Math.max(0, rest) } });
          }}
          format={(v) => `${v}%`}
          style={{ alignSelf: 'stretch' }}
        />
      </Card>
    </Q>
  );
}

// ---------------- 9 Security ----------------
export function SecurityStep({ appLock, onSetPin, biometric, setBiometric, canBio }: { appLock: boolean; onSetPin: (pin: string | null) => void; biometric: boolean; setBiometric: (v: boolean) => void; canBio: boolean }) {
  const [phase, setPhase] = useState<'idle' | 'set' | 'confirm'>('idle');
  const [first, setFirst] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (phase !== 'idle')
    return (
      <Animated.View entering={FadeIn.duration(180)} style={{ paddingTop: space.xl }}>
        <PinPad
          key={phase}
          title={phase === 'set' ? 'Choose a 6-digit PIN' : 'Confirm your PIN'}
          error={err}
          onComplete={(pin) => {
            if (phase === 'set') {
              setFirst(pin);
              setErr(null);
              setPhase('confirm');
            } else if (pin !== first) {
              setErr('PINs did not match');
              setPhase('set');
            } else {
              onSetPin(pin);
              haptic.success();
              setPhase('idle');
            }
          }}
        />
        <Button title="Cancel" kind="ghost" onPress={() => setPhase('idle')} style={{ marginTop: space.lg }} />
      </Animated.View>
    );
  return (
    <Q title="Keep it locked" sub="Your financial life is personal. Add a lock so nobody can peek.">
      <Card style={{ gap: space.md }}>
        <Toggle label="🔒 Lock Dhan with a PIN" detail={appLock ? 'PIN set ✓' : 'Asked every time the app opens'} value={appLock} onChange={(v) => (v ? setPhase('set') : onSetPin(null))} />
        {appLock && canBio ? <Toggle label="👆 Unlock with fingerprint / face" value={biometric} onChange={setBiometric} /> : null}
      </Card>
      <Card>
        <Txt variant="h3">🔐 Document vault</Txt>
        <Txt variant="small" dim style={{ marginTop: 4 }}>
          Aadhaar, PAN, passport and policy papers get their own encrypted vault with a separate PIN. Set it up any time from the 🔐 icon on the dashboard.
        </Txt>
      </Card>
    </Q>
  );
}

// ---------------- 10 Auto-track ----------------
export function AutoTrackStep() {
  const t = useTheme();
  const { native, sms, notif } = useCapturePermissions();
  const sources = captureSources();
  if (!captureSupported() || !native)
    return (
      <Q title="Track spends automatically" sub={captureDisabledInBuild() ? 'Auto-tracking is off in this version so it installs without Play Protect blocking it.' : Platform.OS === 'android' ? 'This build doesn’t include the capture module.' : 'Automatic tracking needs the Android app.'}>
        <Card style={{ gap: 8 }}>
          <Txt>📱 On Android, Dhan reads bank SMS and GPay/PhonePe/Paytm notifications on the phone itself — nothing is uploaded.</Txt>
          <Txt>📥 Here you can add spends with the + button or import a bank statement CSV from the Spend tab.</Txt>
        </Card>
      </Q>
    );
  return (
    <Q title="Track spends automatically" sub="Dhan reads bank alerts on this phone with on-device AI. Nothing is uploaded, and OTPs are ignored.">
      <Card style={{ gap: space.md }}>
        {sources.sms ? (
          <Row justify="space-between">
          <View style={{ flex: 1 }}>
            <Txt variant="h3">💬 Bank SMS</Txt>
            <Txt variant="small" dim>
              Debit & credit alerts
            </Txt>
          </View>
          {sms ? <Badge label="Allowed" tone="good" /> : <Button small title="Allow" onPress={() => native.requestSmsPermission()} />}
          </Row>
        ) : null}
        {sources.notifications ? (
          <Row justify="space-between">
          <View style={{ flex: 1 }}>
            <Txt variant="h3">🔔 Payment apps</Txt>
            <Txt variant="small" dim>
              GPay, PhonePe, Paytm, CRED…
            </Txt>
          </View>
          {notif ? <Badge label="Allowed" tone="good" /> : <Button small kind="secondary" title="Open settings" onPress={() => native.openNotificationAccessSettings()} />}
          </Row>
        ) : null}
      </Card>
      {sms ? (
        <Animated.View entering={FadeInDown.duration(180)}>
          <Txt variant="h3" style={{ marginBottom: 8 }}>
            Build your history from past SMS
          </Txt>
          <BackfillPanel />
        </Animated.View>
      ) : (
        <Txt variant="small" color={t.textFaint}>
          You can turn this on later in Settings → Auto-track spends.
        </Txt>
      )}
    </Q>
  );
}

// ---------------- 11 Sync ----------------
export function SyncStep({ d, set }: StepProps) {
  return (
    <Q title="Back up to your cloud?" sub="Optional. Your data is encrypted on the phone with a passphrase only you know, then synced.">
      <ChipGroup
        options={[
          { value: 'none', label: 'Not now', icon: '📵' },
          { value: 'webdav', label: 'Nextcloud / WebDAV', icon: '🗄️' },
          { value: 'gdrive', label: 'Google Drive', icon: '🟢' },
          { value: 'onedrive', label: 'OneDrive', icon: '🔷' },
        ]}
        value={d.syncChoice}
        onChange={(syncChoice) => set({ syncChoice })}
      />
      <Card>
        <Txt variant="small" dim>
          {d.syncChoice === 'none' ? 'You can also export an encrypted backup file any time from Settings.' : 'We’ll open sync setup right after you finish.'}
        </Txt>
      </Card>
    </Q>
  );
}

// ---------------- 12 Review ----------------
export function ReviewStep({ d, goTo }: { d: OnboardingDraft; goTo: (step: number) => void }) {
  const income = draftIncome(d);
  const { fixed, emi } = draftCommitted(d);
  const plan = draftToCommit(d);
  const saved = plan.holdings.filter((h) => !h.isEmergency || h.name !== 'Emergency savings');
  const assets = saved.reduce((s, h) => s + finalizeHolding(h).currentValue, 0);
  const debt = plan.liabilities.reduce((s, l) => s + (l.outstanding || 0), 0);
  const risk = riskFromAnswers(d.riskAnswers);
  const rows: { step: number; icon: string; title: string; value: string }[] = [
    { step: 1, icon: '🙂', title: 'About you', value: `${d.name || 'You'}, ${d.age} · ${d.maritalStatus}${d.kids.length ? ` · ${d.kids.length} kid${d.kids.length > 1 ? 's' : ''}` : ''}` },
    { step: 2, icon: '💰', title: 'Income', value: `${formatINR(income)}/month · ${d.taxRegime} regime` },
    { step: 3, icon: '🧾', title: 'Fixed costs', value: fixed ? `${formatINR(fixed)}/month` : 'Skipped' },
    { step: 4, icon: '📈', title: 'Savings & investments', value: saved.length ? `${saved.length} item${saved.length > 1 ? 's' : ''} · ${formatINRShort(assets)}` : 'Skipped' },
    { step: 5, icon: '🏦', title: 'Loans', value: plan.liabilities.length ? `${formatINRShort(debt)} · EMI ${formatINRShort(emi)}` : 'None' },
    { step: 6, icon: '🛡️', title: 'Safety net', value: `Emergency ${formatINRShort(d.emergencySavings)} · ${d.term.has ? 'Term ✓' : 'No term'} · ${d.health.has ? 'Health ✓' : 'No health'}` },
    { step: 7, icon: '🎯', title: 'Goals', value: d.goals.length ? d.goals.map((g) => g.name).join(', ') : 'None yet' },
    { step: 8, icon: '⚖️', title: 'Risk profile', value: `${risk.profile} · equity ${draftTarget(d).equity}%` },
  ];
  return (
    <Q title="Looks right?" sub="Tap any line to change it.">
      {rows.map((r, i) => (
        <Animated.View key={r.step} entering={FadeInDown.duration(180).delay(Math.min(i, 4) * 20)}>
          <Card onPress={() => goTo(r.step)}>
            <Row>
              <Txt style={{ fontSize: 22 }}>{r.icon}</Txt>
              <View style={{ flex: 1 }}>
                <Txt variant="small" dim>
                  {r.title}
                </Txt>
                <Txt style={{ fontWeight: '700' }}>{r.value}</Txt>
              </View>
              <Txt dim>Edit</Txt>
            </Row>
          </Card>
        </Animated.View>
      ))}
    </Q>
  );
}
