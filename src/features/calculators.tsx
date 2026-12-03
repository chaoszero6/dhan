/** All calculators. Each is self-contained: inputs (slider + typed) → live result card → chart → plain-language summary. */
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { chitRisks, simulateChit } from '@/engine/chit';
import { formatINR, formatINRShort, formatPct } from '@/engine/format';
import { goldScheme } from '@/engine/goldScheme';
import { amortize, emi, homeLoanTaxBenefit, prepaymentImpact, rentVsBuy, yearlySummary } from '@/engine/loan';
import { emergencyTarget, epf, fd, nps, ppf, rd, retirementPlan, ssy } from '@/engine/smallSavings';
import { cagr, inflate, lumpsum, requiredSip, stepUpSip, swp } from '@/engine/sip';
import { breakEvenDeductions, compareRegimes } from '@/engine/tax';
import { useApp } from '@/store';
import { useFinancialState } from '@/store/derived';
import { ColumnChart, LineChart, SegmentBar } from '@/ui/charts';
import { AmountSlider, NumberField, PctSlider, Slider, AmountField } from '@/ui/inputs';
import { AnimatedAmount } from '@/ui/motion';
import { Badge, Button, Card, Divider, Row, Segmented, Toggle, Txt } from '@/ui/primitives';
import { space, useTheme } from '@/ui/theme';

// ---------- shared ----------
function Inputs({ children }: { children: ReactNode }) {
  return <Card style={{ gap: space.lg }}>{children}</Card>;
}

function Result({ label, value, text, rows, summary, tone }: { label: string; value: number; text?: string; rows?: [string, string][]; summary?: string; tone?: 'good' | 'critical' }) {
  const t = useTheme();
  return (
    <Card style={{ marginTop: space.lg, backgroundColor: t.primarySoft, borderColor: 'transparent' }}>
      <Txt variant="small" dim>{label}</Txt>
      {text !== undefined ? (
        <Txt style={{ fontSize: 32, fontWeight: '800', color: tone === 'critical' ? t.criticalText : t.text, marginTop: 2 }}>{text}</Txt>
      ) : (
        <AnimatedAmount value={value} style={{ fontSize: 32, fontWeight: '800', color: tone === 'critical' ? t.criticalText : t.text, marginTop: 2 }} />
      )}
      {rows?.length ? (
        <View style={{ marginTop: space.md, gap: 6 }}>
          {rows.map(([k, v]) => (
            <Row key={k} justify="space-between">
              <Txt dim>{k}</Txt>
              <Txt style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{v}</Txt>
            </Row>
          ))}
        </View>
      ) : null}
      {summary ? (
        <Animated.View key={summary} entering={FadeIn.duration(150)}>
          <Txt style={{ marginTop: space.md }}>💡 {summary}</Txt>
        </Animated.View>
      ) : null}
    </Card>
  );
}

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card style={{ marginTop: space.lg }}>
      <Txt variant="h3" style={{ marginBottom: space.md }}>{title}</Txt>
      {children}
    </Card>
  );
}

const yrs = (v: number) => `${v} yr${v === 1 ? '' : 's'}`;

// ---------- SIP ----------
export function SipCalc({ stepUpDefault = 0 }: { stepUpDefault?: number }) {
  const t = useTheme();
  const [monthly, setMonthly] = useState(10000);
  const [rate, setRate] = useState(12);
  const [years, setYears] = useState(15);
  const [step, setStep] = useState(stepUpDefault);
  const [stepKind, setStepKind] = useState<'pct' | 'amount'>('pct');
  const [stepAmt, setStepAmt] = useState(1000);
  const flat = useMemo(() => stepUpSip(monthly, rate, years), [monthly, rate, years]);
  const up = useMemo(() => stepUpSip(monthly, rate, years, stepKind === 'pct' ? (step > 0 ? { kind: 'pct', value: step } : null) : { kind: 'amount', value: stepAmt }), [monthly, rate, years, step, stepKind, stepAmt]);
  const hasStep = stepKind === 'pct' ? step > 0 : stepAmt > 0;
  const res = hasStep ? up : flat;
  return (
    <>
      <Inputs>
        <AmountSlider label="Monthly investment" value={monthly} onChange={setMonthly} min={500} max={200000} step={500} />
        <PctSlider label="Expected return (yearly)" value={rate} onChange={setRate} min={1} max={25} step={0.5} />
        <Slider label="Time period" value={years} min={1} max={40} onChange={setYears} format={yrs} />
        {stepUpDefault !== 0 || hasStep ? (
          <>
            <Segmented options={[{ value: 'pct', label: 'Step-up %' }, { value: 'amount', label: 'Step-up ₹' }]} value={stepKind} onChange={setStepKind} />
            {stepKind === 'pct' ? <PctSlider label="Increase SIP every year by" value={step} onChange={setStep} min={0} max={30} step={1} /> : <AmountSlider label="Increase SIP every year by" value={stepAmt} onChange={setStepAmt} min={0} max={20000} step={500} />}
          </>
        ) : (
          <Button title="＋ Add yearly step-up" kind="ghost" small onPress={() => setStep(10)} />
        )}
      </Inputs>
      <Result
        label={`Value after ${yrs(years)}`}
        value={res.value}
        rows={[
          ['Total invested', formatINR(res.invested)],
          ['Wealth gained', formatINR(res.gains)],
          ...(hasStep ? ([['Without step-up', formatINR(flat.value)]] as [string, string][]) : []),
        ]}
        summary={hasStep ? `Stepping up adds ${formatINRShort(up.value - flat.value)} — ${Math.round((up.value / flat.value - 1) * 100)}% more than a flat SIP, for ${formatINRShort(up.invested - flat.invested)} extra investment.` : `Your money grows ${(res.value / Math.max(1, res.invested)).toFixed(1)}× — ${Math.round((res.gains / Math.max(1, res.value)) * 100)}% of the final value is returns, not savings.`}
      />
      <ChartCard title="Growth over time">
        <LineChart
          labels={res.series.map((p) => p.year)}
          formatX={(l) => `Y${l}`}
          series={[
            ...(hasStep ? [{ key: 'up', label: 'With step-up', color: t.seriesList[0], values: up.series.map((p) => p.value), area: true }] : []),
            { key: 'flat', label: hasStep ? 'Flat SIP' : 'Value', color: hasStep ? t.seriesList[2] : t.seriesList[0], values: flat.series.map((p) => p.value), area: !hasStep },
            { key: 'inv', label: 'Invested', color: t.seriesList[1], values: (hasStep ? up : flat).series.map((p) => p.invested) },
          ]}
        />
      </ChartCard>
    </>
  );
}

export function LumpsumCalc() {
  const t = useTheme();
  const [amt, setAmt] = useState(100000);
  const [rate, setRate] = useState(12);
  const [years, setYears] = useState(10);
  const r = lumpsum(amt, rate, years);
  const fdv = lumpsum(amt, 6.75, years);
  return (
    <>
      <Inputs>
        <AmountSlider label="Investment" value={amt} onChange={setAmt} min={5000} max={5000000} step={5000} />
        <PctSlider label="Expected return" value={rate} onChange={setRate} min={1} max={25} step={0.5} />
        <Slider label="Years" value={years} min={1} max={40} onChange={setYears} format={yrs} />
      </Inputs>
      <Result label={`Value after ${yrs(years)}`} value={r.value} rows={[['Gain', formatINR(r.gains)], ['Same money in FD (6.75%)', formatINR(fdv.value)]]} summary={`Money doubles roughly every ${(72 / rate).toFixed(1)} years at ${rate}% (rule of 72).`} />
      <ChartCard title="Growth">
        <LineChart labels={r.series.map((p) => p.year)} formatX={(l) => `Y${l}`} series={[{ key: 'v', label: `At ${rate}%`, color: t.seriesList[0], values: r.series.map((p) => p.value), area: true }, { key: 'fd', label: 'FD 6.75%', color: t.seriesList[1], values: fdv.series.map((p) => p.value) }]} />
      </ChartCard>
    </>
  );
}

export function GoalCalc() {
  const t = useTheme();
  const rates = useApp((s) => s.rates);
  const [cost, setCost] = useState(2000000);
  const [years, setYears] = useState(10);
  const [infl, setInfl] = useState(rates.inflation);
  const [rate, setRate] = useState(12);
  const [have, setHave] = useState(0);
  const [step, setStep] = useState(10);
  const target = inflate(cost, infl, years);
  const flat = requiredSip(target, rate, years, 0, have);
  const stepped = requiredSip(target, rate, years, step, have);
  const sim = stepUpSip(stepped, rate, years, { kind: 'pct', value: step }, have);
  return (
    <>
      <Inputs>
        <AmountSlider label="Goal cost today" value={cost} onChange={setCost} min={50000} max={50000000} step={50000} />
        <Slider label="Years to goal" value={years} min={1} max={35} onChange={setYears} format={yrs} />
        <PctSlider label="Inflation for this goal" value={infl} onChange={setInfl} min={0} max={15} step={0.5} />
        <PctSlider label="Expected return" value={rate} onChange={setRate} min={4} max={18} step={0.5} />
        <AmountField label="Already saved for it" value={have} onChange={setHave} />
        <PctSlider label="Yearly step-up" value={step} onChange={setStep} min={0} max={25} step={1} />
      </Inputs>
      <Result
        label="Start a monthly SIP of"
        value={step > 0 ? stepped : flat}
        rows={[
          ['Goal cost in ' + (new Date().getFullYear() + years), formatINR(target)],
          ['Flat SIP needed', formatINR(flat)],
          ...(step > 0 ? ([[`With ${step}% step-up, start at`, formatINR(stepped)]] as [string, string][]) : []),
        ]}
        summary={`Inflation turns ${formatINRShort(cost)} into ${formatINRShort(target)}. ${years <= 3 ? 'For goals under 3 years use RD/FD/debt funds, not equity.' : years <= 7 ? 'Use a hybrid / balanced fund mix for a 3–7 year goal.' : 'Equity index/flexi-cap funds suit a 7+ year goal.'}`}
      />
      <ChartCard title="Path to the goal">
        <LineChart labels={sim.series.map((p) => p.year)} formatX={(l) => `Y${l}`} series={[{ key: 'v', label: 'Corpus', color: t.seriesList[0], values: sim.series.map((p) => p.value), area: true }, { key: 'i', label: 'Invested', color: t.seriesList[1], values: sim.series.map((p) => p.invested) }]} />
      </ChartCard>
      <Button title="Save as a goal" kind="secondary" style={{ marginTop: space.lg }} onPress={() => router.push(`/goals/new?cost=${cost}&years=${years}`)} />
    </>
  );
}

export function SwpCalc() {
  const t = useTheme();
  const [corpus, setCorpus] = useState(5000000);
  const [w, setW] = useState(30000);
  const [rate, setRate] = useState(8);
  const [years, setYears] = useState(25);
  const [inc, setInc] = useState(5);
  const r = swp(corpus, w, rate, years, inc);
  return (
    <>
      <Inputs>
        <AmountSlider label="Corpus" value={corpus} onChange={setCorpus} min={100000} max={50000000} step={100000} />
        <AmountSlider label="Monthly withdrawal" value={w} onChange={setW} min={1000} max={500000} step={1000} />
        <PctSlider label="Increase withdrawal yearly (inflation)" value={inc} onChange={setInc} min={0} max={10} step={0.5} />
        <PctSlider label="Return on remaining corpus" value={rate} onChange={setRate} min={2} max={14} step={0.5} />
        <Slider label="Years" value={years} min={1} max={40} onChange={setYears} format={yrs} />
      </Inputs>
      <Result
        label={r.depletedAtMonth ? 'Money runs out after' : `Corpus left after ${yrs(years)}`}
        value={r.depletedAtMonth ? 0 : r.finalCorpus}
        text={r.depletedAtMonth ? `${Math.floor(r.depletedAtMonth / 12)} yrs ${r.depletedAtMonth % 12} months` : undefined}
        tone={r.depletedAtMonth ? 'critical' : undefined}
        rows={[['Total withdrawn', formatINR(r.totalWithdrawn)], ...(r.depletedAtMonth ? ([['Lasts', `${Math.floor(r.depletedAtMonth / 12)}y ${r.depletedAtMonth % 12}m`]] as [string, string][]) : [])]}
        summary={r.depletedAtMonth ? 'Reduce the withdrawal or the yearly increase — or keep part of the corpus in equity for growth.' : `A safe starting withdrawal is ~${formatINR((corpus * 0.04) / 12)}/month (4% rule) adjusted for Indian inflation.`}
      />
      <ChartCard title="Corpus over time">
        <LineChart labels={r.series.map((p) => p.year)} formatX={(l) => `Y${l}`} series={[{ key: 'c', label: 'Corpus', color: t.seriesList[0], values: r.series.map((p) => Math.max(0, p.corpus)), area: true }]} />
      </ChartCard>
    </>
  );
}

export function CagrCalc() {
  const [start, setStart] = useState(100000);
  const [end, setEnd] = useState(200000);
  const [years, setYears] = useState(5);
  const c = cagr(start, end, years);
  return (
    <>
      <Inputs>
        <AmountField label="Invested" value={start} onChange={setStart} />
        <AmountField label="Value now" value={end} onChange={setEnd} />
        <Slider label="Years held" value={years} min={1} max={40} onChange={setYears} format={yrs} />
      </Inputs>
      <Card style={{ marginTop: space.lg }}>
        <Txt variant="small" dim>Yearly return (CAGR)</Txt>
        <Txt variant="hero">{formatPct(c, 2)}</Txt>
        <Txt dim style={{ marginTop: 8 }}>Absolute return {formatPct(((end - start) / Math.max(1, start)) * 100)}. {c < 6 ? 'That is below typical inflation — your money lost buying power.' : c < 10 ? 'Roughly FD-like. Fine for safety, low for long-term wealth.' : 'Healthy long-term return. 👍'}</Txt>
      </Card>
    </>
  );
}

// ---------- Loans ----------
export function LoanCalc({ kind }: { kind: 'home' | 'car' | 'personal' }) {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const defaults = { home: { p: 5000000, r: 8.5, y: 20 }, car: { p: 800000, r: 9.5, y: 5 }, personal: { p: 300000, r: 13, y: 3 } }[kind];
  const [p, setP] = useState(defaults.p);
  const [rate, setRate] = useState(defaults.r);
  const [years, setYears] = useState(defaults.y);
  const [extraYearly, setExtraYearly] = useState(0);
  const [extraMonthly, setExtraMonthly] = useState(0);
  const [mode, setMode] = useState<'reduceTenure' | 'reduceEmi'>('reduceTenure');
  const [fee, setFee] = useState(kind === 'personal' ? 2 : 0.5);
  const months = years * 12;
  const e = emi(p, rate, months);
  const impact = useMemo(() => prepaymentImpact(p, rate, months, { extraYearly, extraMonthly, mode }), [p, rate, months, extraYearly, extraMonthly, mode]);
  const base = impact.base;
  const years1 = yearlySummary(base.rows);
  const withPre = yearlySummary(impact.withPrepay.rows);
  const slab = profile.annualGross > 1500000 ? 30 : profile.annualGross > 1000000 ? 20 : 5;
  const tax = kind === 'home' && years1[0] ? homeLoanTaxBenefit(years1[0].interest, years1[0].principal, slab) : null;
  const income = profile.monthlyTakeHome;
  const hasPrepay = extraYearly > 0 || extraMonthly > 0;
  const feeAmt = (p * fee) / 100;
  return (
    <>
      <Inputs>
        <AmountSlider label="Loan amount" value={p} onChange={setP} min={kind === 'home' ? 500000 : 50000} max={kind === 'home' ? 30000000 : 5000000} step={kind === 'home' ? 100000 : 10000} />
        <PctSlider label="Interest rate" value={rate} onChange={setRate} min={6} max={kind === 'personal' ? 30 : 18} step={0.05} />
        <Slider label="Tenure" value={years} min={1} max={kind === 'home' ? 30 : 8} onChange={setYears} format={yrs} />
        <PctSlider label="Processing fee" value={fee} onChange={setFee} min={0} max={5} step={0.25} />
      </Inputs>
      <Result
        label="Monthly EMI"
        value={e}
        rows={[
          ['Total interest', formatINR(base.totalInterest)],
          ['Total payment (incl. fee)', formatINR(base.totalPaid + feeAmt)],
          ['Interest as % of loan', formatPct((base.totalInterest / p) * 100, 0)],
          ...(income > 0 ? ([['EMI as % of your income', formatPct((e / income) * 100, 0)]] as [string, string][]) : []),
        ]}
        tone={income > 0 && e / income > 0.4 ? 'critical' : undefined}
        summary={kind === 'home' ? `You repay ${formatINRShort(base.totalPaid)} for a ${formatINRShort(p)} loan. Prepaying early in the tenure saves the most — most of the early EMIs are interest.` : kind === 'car' ? `A car loses ~15–20% value a year. Keep the loan short (≤ 5 yrs) and EMI under 10–15% of income.` : `Personal loans at ${rate}% are expensive — use only for emergencies and prepay as soon as you can.`}
      />
      <ChartCard title="Where your EMIs go">
        <SegmentBar parts={[{ label: 'Principal', value: p, color: t.seriesList[0] }, { label: 'Interest', value: base.totalInterest, color: t.seriesList[1] }]} />
        <View style={{ height: space.lg }} />
        <LineChart
          labels={years1.map((y) => y.year)}
          formatX={(l) => `Y${l}`}
          series={[
            { key: 'b', label: 'Outstanding', color: t.seriesList[0], values: years1.map((y) => y.balance), area: true },
            ...(hasPrepay ? [{ key: 'p', label: 'With prepayment', color: t.seriesList[2], values: years1.map((_, i) => withPre[i]?.balance ?? 0) }] : []),
          ]}
        />
      </ChartCard>
      <Card style={{ marginTop: space.lg, gap: space.lg }}>
        <Txt variant="h3">Prepayment simulator</Txt>
        <AmountSlider label="Extra payment every year (bonus)" value={extraYearly} onChange={setExtraYearly} min={0} max={Math.max(100000, p / 5)} step={10000} />
        <AmountSlider label="Extra every month" value={extraMonthly} onChange={setExtraMonthly} min={0} max={Math.max(20000, e)} step={1000} />
        <Segmented options={[{ value: 'reduceTenure', label: 'Reduce tenure' }, { value: 'reduceEmi', label: 'Reduce EMI' }]} value={mode} onChange={setMode} />
        {hasPrepay ? (
          <Animated.View entering={FadeIn.duration(180)}>
            <Row gap={space.md}>
              <View style={{ flex: 1 }}>
                <Txt variant="small" dim>Interest saved</Txt>
                <Txt variant="h2" color={t.goodText}>{formatINRShort(impact.interestSaved)}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="small" dim>{mode === 'reduceTenure' ? 'Loan ends earlier by' : 'Last EMI'}</Txt>
                <Txt variant="h2">{mode === 'reduceTenure' ? `${Math.floor(impact.monthsSaved / 12)}y ${impact.monthsSaved % 12}m` : formatINR(impact.withPrepay.rows[impact.withPrepay.rows.length - 1]?.emi ?? 0)}</Txt>
              </View>
            </Row>
            <Txt variant="small" dim style={{ marginTop: 8 }}>
              {mode === 'reduceTenure' ? 'Reducing tenure saves more interest. Choose “reduce EMI” only if monthly cash flow is tight.' : 'Lower EMI frees cash every month, but you save less interest than reducing tenure.'} Floating-rate home loans have no prepayment penalty (RBI rule).
            </Txt>
          </Animated.View>
        ) : (
          <Txt variant="small" dim>Try paying one extra EMI a year — it often cuts a 20-year home loan by 3–4 years.</Txt>
        )}
      </Card>
      {tax ? (
        <Card style={{ marginTop: space.lg }}>
          <Txt variant="h3">Tax benefit (old regime, self-occupied)</Txt>
          <Txt dim style={{ marginTop: 4 }}>Year 1: interest deduction {formatINR(tax.d24b)} (Sec 24b, max ₹2L) + principal {formatINR(tax.d80c)} (80C, max ₹1.5L) → saves ≈ {formatINR(tax.taxSaved)} at {slab}% slab.</Txt>
          <Txt variant="small" faint style={{ marginTop: 4 }}>The new regime gives no deduction for a self-occupied home loan.</Txt>
        </Card>
      ) : null}
    </>
  );
}

export function CompareLoans() {
  const [p, setP] = useState(3000000);
  const [a, setA] = useState({ rate: 8.6, years: 20, fee: 0.5 });
  const [b, setB] = useState({ rate: 8.35, years: 20, fee: 1 });
  const calc = (x: typeof a) => {
    const r = amortize(p, x.rate, x.years * 12);
    return { emi: r.emi, interest: r.totalInterest, total: r.totalPaid + (p * x.fee) / 100 };
  };
  const ra = calc(a);
  const rb = calc(b);
  const better = ra.total <= rb.total ? 'A' : 'B';
  const col = (label: string, x: typeof a, set: (v: typeof a) => void, r: typeof ra) => (
    <Card style={{ flex: 1, gap: space.sm }}>
      <Row justify="space-between">
        <Txt variant="h3">Offer {label}</Txt>
        {better === label ? <Badge label="Cheaper" tone="good" /> : null}
      </Row>
      <NumberField label="Rate" value={x.rate} onChange={(rate) => set({ ...x, rate })} suffix="%" />
      <NumberField label="Years" value={x.years} onChange={(years) => set({ ...x, years: Math.max(1, Math.round(years)) })} decimals={0} />
      <NumberField label="Fee" value={x.fee} onChange={(fee) => set({ ...x, fee })} suffix="%" />
      <Divider />
      <Txt variant="small" dim>EMI</Txt>
      <Txt variant="h3">{formatINR(r.emi)}</Txt>
      <Txt variant="small" dim>Total cost</Txt>
      <Txt variant="h3">{formatINRShort(r.total)}</Txt>
    </Card>
  );
  return (
    <>
      <Inputs>
        <AmountSlider label="Loan amount" value={p} onChange={setP} min={100000} max={30000000} step={100000} />
      </Inputs>
      <Row gap={space.md} align="flex-start" style={{ marginTop: space.lg }}>
        {col('A', a, setA, ra)}
        {col('B', b, setB, rb)}
      </Row>
      <Card style={{ marginTop: space.lg }}>
        <Txt>💡 Offer {better} saves {formatINR(Math.abs(ra.total - rb.total))} over the loan. Also compare reset frequency, prepayment terms and whether the rate is linked to repo (EBLR).</Txt>
      </Card>
    </>
  );
}

export function RentVsBuyCalc() {
  const t = useTheme();
  const [price, setPrice] = useState(8000000);
  const [rent, setRent] = useState(25000);
  const [rate, setRate] = useState(8.5);
  const [appr, setAppr] = useState(5);
  const [ret, setRet] = useState(11);
  const [years, setYears] = useState(20);
  const r = rentVsBuy({ propertyPrice: price, downPaymentPct: 20, loanRatePct: rate, tenureYears: 20, monthlyRent: rent, rentIncreasePct: 5, propertyAppreciationPct: appr, investReturnPct: ret, oneTimeCostPct: 8, annualOwnershipCostPct: 0.5, years });
  const buyWins = r.buyNetWorth > r.rentNetWorth;
  return (
    <>
      <Inputs>
        <AmountSlider label="Property price" value={price} onChange={setPrice} min={1000000} max={50000000} step={100000} />
        <AmountSlider label="Rent for a similar home" value={rent} onChange={setRent} min={3000} max={300000} step={1000} />
        <PctSlider label="Home loan rate" value={rate} onChange={setRate} min={6} max={13} step={0.1} />
        <PctSlider label="Property appreciation / yr" value={appr} onChange={setAppr} min={0} max={12} step={0.5} />
        <PctSlider label="Return if you invest instead" value={ret} onChange={setRet} min={4} max={15} step={0.5} />
        <Slider label="Compare after" value={years} min={5} max={30} onChange={setYears} format={yrs} />
      </Inputs>
      <Result label={buyWins ? 'Buying leaves you richer by' : 'Renting + investing leaves you richer by'} value={Math.abs(r.buyNetWorth - r.rentNetWorth)} rows={[['EMI (20% down)', formatINR(r.emi)], ['Down payment + stamp duty etc.', formatINR(r.downPayment + r.oneTimeCost)], ['Net worth if you buy', formatINRShort(r.buyNetWorth)], ['Net worth if you rent & invest', formatINRShort(r.rentNetWorth)]]} summary={`Rental yield is ${formatPct(((rent * 12) / price) * 100)}. Below ~3% renting is usually cheaper — but owning brings stability that numbers don’t capture. Assumes 5% yearly rent increase and you invest the difference every month.`} />
      <ChartCard title="Net worth comparison">
        <LineChart labels={r.series.map((p) => p.year)} formatX={(l) => `Y${l}`} series={[{ key: 'b', label: 'Buy', color: t.seriesList[0], values: r.series.map((p) => p.buy) }, { key: 'r', label: 'Rent & invest', color: t.seriesList[1], values: r.series.map((p) => p.rent) }]} />
      </ChartCard>
    </>
  );
}

// ---------- Indian savings ----------
export function GoldSchemeCalc() {
  const [monthly, setMonthly] = useState(5000);
  const [inst, setInst] = useState(11);
  const [bonus, setBonus] = useState(1);
  const [waiver, setWaiver] = useState(0);
  const g = goldScheme({ monthly, installments: inst, bonusInstallments: bonus, makingChargeWaiverPct: waiver, goldGrowthPct: 10 });
  return (
    <>
      <Inputs>
        <AmountSlider label="Monthly instalment" value={monthly} onChange={setMonthly} min={500} max={100000} step={500} />
        <Slider label="Instalments you pay" value={inst} min={6} max={12} onChange={setInst} format={(v) => `${v} months`} />
        <Slider label="Bonus instalments from jeweller" value={bonus} min={0} max={2} step={0.5} onChange={setBonus} format={(v) => `${v}`} />
        <PctSlider label="Making-charge waiver (value)" value={waiver} onChange={setWaiver} min={0} max={20} step={1} />
      </Inputs>
      <Result label="Jewellery value at maturity" value={g.maturityValue} rows={[['You pay', formatINR(g.paid)], ['Jeweller bonus', formatINR(g.bonus)], ...(g.waiver ? ([['Making-charge saving', formatINR(g.waiver)]] as [string, string][]) : []), ['Effective return', g.effectiveReturnPct ? formatPct(g.effectiveReturnPct) : '—'], ['Same SIP in a Gold ETF (10% gold growth)', formatINR(g.etfComparisonValue)]]} summary="Good deal only if you were going to buy jewellery anyway. For investing in gold, prefer Gold ETFs / gold mutual funds." />
      <Card style={{ marginTop: space.lg, gap: 6 }}>
        {g.notes.map((n) => (
          <Txt key={n} variant="small" dim>• {n}</Txt>
        ))}
      </Card>
    </>
  );
}

export function ChitCalc() {
  const t = useTheme();
  const [value, setValue] = useState(500000);
  const [members, setMembers] = useState(25);
  const [comm, setComm] = useState(5);
  const [startD, setStartD] = useState(30);
  const [endD, setEndD] = useState(5);
  const [prize, setPrize] = useState(12);
  const [registered, setRegistered] = useState(true);
  const r = useMemo(() => simulateChit({ chitValue: value, members, commissionPct: registered ? comm : 0, startDiscountPct: startD, endDiscountPct: endD, prizeMonth: prize, foremanFirstDraw: registered }), [value, members, comm, startD, endD, prize, registered]);
  return (
    <>
      <Inputs>
        <Toggle label="Registered chit company" detail="Off = private / outside chit" value={registered} onChange={setRegistered} />
        <AmountSlider label="Chit value" value={value} onChange={setValue} min={50000} max={5000000} step={50000} />
        <Slider label="Members (= months)" value={members} min={10} max={60} onChange={setMembers} format={(v) => `${v}`} />
        {registered ? <PctSlider label="Foreman commission" value={comm} onChange={setComm} min={0} max={5} step={0.5} /> : null}
        <PctSlider label="Early auction discount" value={startD} onChange={setStartD} min={5} max={40} step={1} />
        <PctSlider label="Late auction discount" value={endD} onChange={setEndD} min={0} max={20} step={1} />
        <Slider label="You take the prize in month" value={prize} min={1} max={members} onChange={setPrize} format={(v) => `${v}`} />
      </Inputs>
      <Result
        label={r.irrPct === null ? (r.netGain < 0 ? 'Overall you lose' : 'Overall you gain') : r.role === 'borrower' ? 'Effective borrowing cost (per year)' : 'Effective return (per year)'}
        value={Math.abs(r.netGain)}
        text={r.irrPct !== null ? formatPct(r.irrPct) : undefined}
        tone={r.irrPct === null && r.netGain < 0 ? 'critical' : undefined}
        rows={[
          ['Monthly subscription', formatINR(r.monthly)],
          ['You pay in total (after dividends)', formatINR(r.totalPaid)],
          ['Prize you receive', formatINR(r.prizeReceived)],
          [r.role === 'borrower' ? 'Annual cost (IRR)' : 'Annual return (IRR)', r.irrPct !== null ? formatPct(r.irrPct) : '—'],
        ]}
        summary={r.irrPct === null ? `Taking the prize in month ${prize} pays back ${formatINRShort(r.prizeReceived)} for ${formatINRShort(r.totalPaid)} paid in — there’s no positive return. Bid earlier only if you need the money, or wait till the last months to collect dividends.` : r.role === 'borrower' ? `Taking the prize early is like a loan at ~${r.irrPct.toFixed(1)}% a year. Compare with a personal loan (~11–16%) or gold loan (~9–12%).` : `Waiting until month ${prize} earns ~${r.irrPct.toFixed(1)}% a year — compare with an FD (~6.5–7%) and the risk of default.`}
      />
      <ChartCard title="Your monthly payment after dividends">
        <ColumnChart values={r.months.map((m) => m.youPay)} labels={r.months.map((m) => (m.month % 5 === 0 || m.month === 1 ? String(m.month) : ''))} color={t.seriesList[0]} highlightLast={false} />
      </ChartCard>
      <Card style={{ marginTop: space.lg, gap: 6 }}>
        {chitRisks(registered).map((n) => (
          <Txt key={n} variant="small" dim>• {n}</Txt>
        ))}
      </Card>
    </>
  );
}

export function NpsCalc() {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const rates = useApp((s) => s.rates);
  const [age, setAge] = useState(profile.age || 30);
  const [monthly, setMonthly] = useState(5000);
  const [step, setStep] = useState(5);
  const [eq, setEq] = useState(50);
  const [annuityPct, setAnnuityPct] = useState(40);
  const [annRate, setAnnRate] = useState(rates.annuity);
  const r = nps({ currentAge: age, monthly, stepUpPct: step, equityPct: eq, equityReturnPct: rates.npsEquity, debtReturnPct: rates.npsDebt, annuityPct, annuityRatePct: annRate });
  return (
    <>
      <Inputs>
        <Slider label="Your age" value={age} min={18} max={59} onChange={setAge} format={(v) => `${v}`} />
        <AmountSlider label="Monthly contribution" value={monthly} onChange={setMonthly} min={500} max={100000} step={500} />
        <PctSlider label="Yearly increase" value={step} onChange={setStep} min={0} max={15} step={1} />
        <PctSlider label="Equity allocation (max 75%)" value={eq} onChange={setEq} min={0} max={75} step={5} />
        <PctSlider label="Annuity share at 60 (min 40%)" value={annuityPct} onChange={setAnnuityPct} min={40} max={100} step={5} />
        <PctSlider label="Annuity rate" value={annRate} onChange={setAnnRate} min={4} max={9} step={0.25} />
      </Inputs>
      <Result label="Monthly pension at 60" value={r.monthlyPension} rows={[['Corpus at 60', formatINR(r.corpus)], ['Tax-free lump sum', formatINR(r.lumpSum)], ['Goes to annuity', formatINR(r.annuityCorpus)], ['You invest', formatINR(r.invested)], ['Blended return', formatPct(r.blendedReturnPct)]]} summary="Old regime: extra ₹50k deduction under 80CCD(1B). New regime: only the employer contribution (80CCD(2), up to 14% of basic) is deductible — ask HR to route part of CTC to NPS." />
      <ChartCard title="Corpus growth">
        <LineChart labels={r.series.map((p) => age + p.year)} series={[{ key: 'c', label: 'Corpus', color: t.seriesList[0], values: r.series.map((p) => p.value), area: true }, { key: 'i', label: 'Invested', color: t.seriesList[1], values: r.series.map((p) => p.invested) }]} />
      </ChartCard>
    </>
  );
}

export function PpfCalc() {
  const t = useTheme();
  const rates = useApp((s) => s.rates);
  const [dep, setDep] = useState(150000);
  const [rate, setRate] = useState(rates.ppf);
  const [years, setYears] = useState(15);
  const r = ppf(dep, rate, years);
  return (
    <>
      <Inputs>
        <AmountSlider label="Yearly deposit (max ₹1.5L)" value={dep} onChange={setDep} min={500} max={150000} step={500} />
        <PctSlider label="Interest rate" value={rate} onChange={setRate} min={5} max={10} step={0.1} />
        <Slider label="Years (15, extend in 5s)" value={years} min={15} max={50} step={5} onChange={setYears} format={yrs} />
      </Inputs>
      <Result label="Maturity value (tax-free)" value={r.value} rows={[['Invested', formatINR(r.invested)], ['Interest earned', formatINR(r.interest)]]} summary="Deposit before the 5th of April (or each month before the 5th) to earn interest for the full period. EEE: deposits (80C, old regime), interest and maturity are all tax-free." />
      <ChartCard title="PPF growth">
        <LineChart labels={r.series.map((p) => p.year)} formatX={(l) => `Y${l}`} series={[{ key: 'v', label: 'Balance', color: t.seriesList[0], values: r.series.map((p) => p.value), area: true }, { key: 'i', label: 'Invested', color: t.seriesList[1], values: r.series.map((p) => p.invested) }]} />
      </ChartCard>
    </>
  );
}

export function SsyCalc() {
  const t = useTheme();
  const rates = useApp((s) => s.rates);
  const [dep, setDep] = useState(100000);
  const [age, setAge] = useState(2);
  const [rate, setRate] = useState(rates.ssy);
  const r = ssy(dep, rate, age);
  return (
    <>
      <Inputs>
        <AmountSlider label="Yearly deposit (max ₹1.5L)" value={dep} onChange={setDep} min={250} max={150000} step={250} />
        <Slider label="Daughter’s age now (≤ 10)" value={age} min={0} max={10} onChange={setAge} format={(v) => `${v} yrs`} />
        <PctSlider label="Interest rate" value={rate} onChange={setRate} min={6} max={10} step={0.1} />
      </Inputs>
      <Result label={`Maturity at age ${r.maturityAge}`} value={r.value} rows={[['You deposit (15 years)', formatINR(r.invested)], ['Interest', formatINR(r.interest)]]} summary="Deposits run 15 years, maturity at 21 years from opening. 50% can be withdrawn at 18 for higher education. Fully tax-free." />
      <ChartCard title="Account balance">
        <LineChart labels={r.series.map((p) => age + p.year)} series={[{ key: 'v', label: 'Balance', color: t.seriesList[0], values: r.series.map((p) => p.value), area: true }]} />
      </ChartCard>
    </>
  );
}

export function EpfCalc() {
  const rates = useApp((s) => s.rates);
  const profile = useApp((s) => s.profile);
  const [basic, setBasic] = useState(30000);
  const [bal, setBal] = useState(0);
  const [growth, setGrowth] = useState(7);
  const [years, setYears] = useState(Math.max(1, 58 - (profile.age || 30)));
  const r = epf(basic, rates.epf, years, growth, bal);
  return (
    <>
      <Inputs>
        <AmountSlider label="Monthly basic + DA" value={basic} onChange={setBasic} min={5000} max={500000} step={1000} />
        <AmountField label="Current EPF balance" value={bal} onChange={setBal} />
        <PctSlider label="Yearly salary increase" value={growth} onChange={setGrowth} min={0} max={15} step={0.5} />
        <Slider label="Years until retirement" value={years} min={1} max={40} onChange={setYears} format={yrs} />
      </Inputs>
      <Result label="EPF at retirement" value={r.value} rows={[['Total contributions', formatINR(r.invested)], ['Interest', formatINR(r.interest)], ['Rate used', formatPct(rates.epf, 2)]]} summary="Employee 12% + employer 3.67% go to EPF (the rest of employer share goes to EPS pension). Use VPF to add more at the same tax-free rate." />
    </>
  );
}

export function FdCalc() {
  const rates = useApp((s) => s.rates);
  const [p, setP] = useState(100000);
  const [rate, setRate] = useState(rates.fd);
  const [years, setYears] = useState(3);
  const [slab, setSlab] = useState(20);
  const r = fd(p, rate, years);
  const postTax = r.value - (r.interest * slab * 1.04) / 100;
  return (
    <>
      <Inputs>
        <AmountSlider label="Deposit" value={p} onChange={setP} min={1000} max={10000000} step={1000} />
        <PctSlider label="Interest rate" value={rate} onChange={setRate} min={3} max={10} step={0.05} />
        <Slider label="Years" value={years} min={1} max={10} onChange={setYears} format={yrs} />
        <Slider label="Your tax slab" value={slab} min={0} max={30} step={5} onChange={setSlab} format={(v) => `${v}%`} />
      </Inputs>
      <Result label="Maturity value" value={r.value} rows={[['Interest', formatINR(r.interest)], ['After tax', formatINR(postTax)], ['Post-tax yearly return', formatPct(cagr(p, postTax, years))]]} summary="FD interest is taxed at your slab every year. Above ₹40k interest (₹50k for seniors) the bank deducts 10% TDS — submit Form 15G/H if your income is below the taxable limit." />
    </>
  );
}

export function RdCalc() {
  const rates = useApp((s) => s.rates);
  const [m, setM] = useState(5000);
  const [rate, setRate] = useState(rates.poRd);
  const [months, setMonths] = useState(60);
  const r = rd(m, rate, months);
  return (
    <>
      <Inputs>
        <AmountSlider label="Monthly instalment" value={m} onChange={setM} min={100} max={200000} step={100} />
        <PctSlider label="Interest rate" value={rate} onChange={setRate} min={3} max={10} step={0.05} />
        <Slider label="Tenure" value={months} min={6} max={120} step={6} onChange={setMonths} format={(v) => `${v} months`} />
      </Inputs>
      <Result label="Maturity value" value={r.value} rows={[['Deposited', formatINR(r.invested)], ['Interest', formatINR(r.interest)]]} summary="RDs suit short goals (1–3 years) like a vacation or a gadget. For 5+ years an equity SIP usually grows far more." />
    </>
  );
}

// ---------- Plan ----------
export function RetirementCalc() {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const rates = useApp((s) => s.rates);
  const { state } = useFinancialState();
  const [age, setAge] = useState(profile.age || 30);
  const [retire, setRetire] = useState(60);
  const [life, setLife] = useState(85);
  const [exp, setExp] = useState(Math.round(state.monthlyExpenses || 40000));
  const [infl, setInfl] = useState(rates.inflation);
  const [pre, setPre] = useState(11);
  const [post, setPost] = useState(7);
  const [corpus, setCorpus] = useState(0);
  const [step, setStep] = useState(10);
  const r = retirementPlan({ currentAge: age, retireAge: retire, lifeExpectancy: life, monthlyExpenseToday: exp, inflationPct: infl, preReturnPct: pre, postReturnPct: post, existingCorpus: corpus, stepUpPct: step });
  const sim = stepUpSip(r.monthlySipNeeded, pre, r.yrsToRetire, { kind: 'pct', value: step }, corpus);
  return (
    <>
      <Inputs>
        <Slider label="Age now" value={age} min={18} max={65} onChange={setAge} format={(v) => `${v}`} />
        <Slider label="Retire at" value={retire} min={Math.max(age + 1, 40)} max={70} onChange={setRetire} format={(v) => `${v}`} />
        <Slider label="Plan till age" value={life} min={retire + 5} max={100} onChange={setLife} format={(v) => `${v}`} />
        <AmountSlider label="Monthly expenses today" value={exp} onChange={setExp} min={5000} max={500000} step={1000} />
        <PctSlider label="Inflation" value={infl} onChange={setInfl} min={3} max={10} step={0.5} />
        <PctSlider label="Return before retirement" value={pre} onChange={setPre} min={5} max={15} step={0.5} />
        <PctSlider label="Return after retirement" value={post} onChange={setPost} min={4} max={10} step={0.5} />
        <AmountField label="Retirement savings so far (EPF, NPS, MF…)" value={corpus} onChange={setCorpus} />
        <PctSlider label="Yearly SIP step-up" value={step} onChange={setStep} min={0} max={20} step={1} />
      </Inputs>
      <Result label="Start a monthly SIP of" value={r.monthlySipNeeded} rows={[['Corpus needed at ' + retire, formatINR(r.corpusNeeded)], ['Monthly expense at ' + retire, formatINR(r.monthlyAtRetirement)], ['Your savings will grow to', formatINR(r.existingFv)], ['Gap to fill', formatINR(r.gap)]]} summary={`Today’s ${formatINRShort(exp)}/month becomes ${formatINRShort(r.monthlyAtRetirement)}/month at ${retire} due to inflation. Starting 5 years later roughly doubles the SIP needed — start now, even small.`} />
      {r.yrsToRetire > 0 ? (
        <ChartCard title="Building the corpus">
          <LineChart labels={sim.series.map((p) => age + p.year)} series={[{ key: 'c', label: 'Corpus', color: t.seriesList[0], values: sim.series.map((p) => p.value), area: true }, { key: 'i', label: 'Invested', color: t.seriesList[1], values: sim.series.map((p) => p.invested) }]} />
        </ChartCard>
      ) : null}
    </>
  );
}

export function EmergencyCalc() {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const { state } = useFinancialState();
  const [ess, setEss] = useState(Math.round(state.monthlyEssentials - state.monthlyEmi) || 30000);
  const [emis, setEmis] = useState(Math.round(state.monthlyEmi));
  const [single, setSingle] = useState(state.singleIncome);
  const [stab, setStab] = useState<'stable' | 'average' | 'unstable'>(profile.jobStability);
  const r = emergencyTarget({ monthlyEssentials: ess, monthlyEmis: emis, dependents: state.dependents, singleIncome: single, jobStability: stab, hasHealthInsurance: state.healthCover > 0 });
  const have = state.emergencyFund;
  return (
    <>
      <Inputs>
        <AmountSlider label="Essential monthly expenses" value={ess} onChange={setEss} min={5000} max={300000} step={1000} />
        <AmountField label="Monthly EMIs" value={emis} onChange={setEmis} />
        <Toggle label="Single income household" value={single} onChange={setSingle} />
        <Segmented options={[{ value: 'stable', label: 'Stable job' }, { value: 'average', label: 'Average' }, { value: 'unstable', label: 'Uncertain' }]} value={stab} onChange={setStab} />
      </Inputs>
      <Result label={`Emergency fund target (${r.months} months)`} value={r.target} rows={[['You have', formatINR(have)], ['Gap', formatINR(Math.max(0, r.target - have))], ['Savings account (1 month)', formatINR(r.split.savingsAccount)], ['Sweep-in FD', formatINR(r.split.sweepFd)], ['Liquid fund', formatINR(r.split.liquidFund)]]} summary="Keep it boring and reachable within a day. Don’t count equity, gold or PF as emergency money." />
      <ChartCard title="Progress">
        <SegmentBar parts={[{ label: 'Saved', value: Math.min(have, r.target), color: t.seriesList[5] }, { label: 'To go', value: Math.max(0, r.target - have), color: t.surfacePressed }]} />
      </ChartCard>
      <Button title={`Use ${r.months} months as my target`} kind="secondary" style={{ marginTop: space.lg }} onPress={() => setProfile({ emergencyMonthsTarget: r.months, jobStability: stab })} />
    </>
  );
}

export function TaxCalc() {
  const t = useTheme();
  const profile = useApp((s) => s.profile);
  const setProfile = useApp((s) => s.setProfile);
  const [gross, setGross] = useState(profile.annualGross || 1200000);
  const [other, setOther] = useState(0);
  const [c80, setC80] = useState(150000);
  const [d80, setD80] = useState(25000);
  const [nps1b, setNps1b] = useState(0);
  const [hra, setHra] = useState(0);
  const [hl, setHl] = useState(0);
  const [empNps, setEmpNps] = useState(0);
  const c = compareRegimes({ grossSalary: gross, otherIncome: other, sec80C: c80, sec80D: d80, sec80CCD1B: nps1b, hraExemption: hra, homeLoanInterest: hl, employerNps: empNps });
  const be = breakEvenDeductions({ grossSalary: gross, otherIncome: other });
  return (
    <>
      <Inputs>
        <AmountSlider label="Annual gross salary" value={gross} onChange={setGross} min={300000} max={10000000} step={25000} />
        <AmountField label="Other income (interest, rent…)" value={other} onChange={setOther} />
        <AmountField label="Employer NPS contribution (80CCD(2))" value={empNps} onChange={setEmpNps} />
        <Txt variant="h3">Old-regime deductions</Txt>
        <AmountField label="80C (EPF, PPF, ELSS, LIC, principal)" value={c80} onChange={setC80} hint="Max ₹1.5L" />
        <AmountField label="80D health insurance" value={d80} onChange={setD80} />
        <AmountField label="80CCD(1B) NPS" value={nps1b} onChange={setNps1b} hint="Max ₹50k" />
        <AmountField label="HRA exemption" value={hra} onChange={setHra} />
        <AmountField label="Home loan interest 24(b)" value={hl} onChange={setHl} hint="Max ₹2L" />
      </Inputs>
      <Row gap={space.md} style={{ marginTop: space.lg }}>
        {(['new', 'old'] as const).map((k) => (
          <Card key={k} style={{ flex: 1, borderColor: c.better === k ? t.primary : t.border, borderWidth: c.better === k ? 2 : 1 }}>
            <Row justify="space-between">
              <Txt variant="h3">{k === 'new' ? 'New regime' : 'Old regime'}</Txt>
              {c.better === k ? <Badge label="Better" tone="good" /> : null}
            </Row>
            <AnimatedAmount value={c[k].totalTax} style={{ fontSize: 24, fontWeight: '800', marginTop: 6 }} />
            <Txt variant="small" dim>Taxable {formatINRShort(c[k].taxableIncome)}</Txt>
            <Txt variant="small" dim>Effective {formatPct(c[k].effectiveRatePct)}</Txt>
            {c[k].rebate > 0 ? <Txt variant="small" color={t.goodText}>Rebate {formatINR(c[k].rebate)}</Txt> : null}
          </Card>
        ))}
      </Row>
      <Card style={{ marginTop: space.lg }}>
        <Txt>💡 {c.better === 'new' ? 'New' : 'Old'} regime saves {formatINR(c.saving)}. The old regime wins only if your total deductions (incl. standard ₹50k) exceed about {formatINRShort(be)}.</Txt>
        <Txt variant="small" faint style={{ marginTop: 6 }}>FY 2026-27 slabs. New: nil to ₹4L, 5–30% above, no tax up to ₹12L income (₹12.75L for salaried). Simplified estimate — excludes capital gains and special-rate income.</Txt>
        <Button title={`Set ${c.better} regime in my profile`} small kind="secondary" style={{ marginTop: 10, alignSelf: 'flex-start' }} onPress={() => setProfile({ taxRegime: c.better, annualGross: gross })} />
      </Card>
    </>
  );
}

export function InflationCalc() {
  const t = useTheme();
  const [amt, setAmt] = useState(50000);
  const [infl, setInfl] = useState(6);
  const [years, setYears] = useState(10);
  const fut = inflate(amt, infl, years);
  const series = Array.from({ length: years + 1 }, (_, y) => inflate(amt, infl, y));
  return (
    <>
      <Inputs>
        <AmountSlider label="Cost today" value={amt} onChange={setAmt} min={1000} max={10000000} step={1000} />
        <PctSlider label="Inflation" value={infl} onChange={setInfl} min={2} max={15} step={0.5} />
        <Slider label="Years" value={years} min={1} max={40} onChange={setYears} format={yrs} />
      </Inputs>
      <Result label={`Will cost in ${new Date().getFullYear() + years}`} value={fut} rows={[['₹1 lakh today will be worth', formatINR(100000 / Math.pow(1 + infl / 100, years))]]} summary={`Prices double every ~${(72 / infl).toFixed(0)} years at ${infl}%. Education & medical costs rise faster (10–12%). Savings accounts at 2.5–3% quietly lose value.`} />
      <ChartCard title="Rising cost">
        <LineChart labels={series.map((_, i) => i)} formatX={(l) => `Y${l}`} series={[{ key: 'c', label: 'Cost', color: t.seriesList[1], values: series, area: true }]} />
      </ChartCard>
    </>
  );
}
