/**
 * Rule-based advisor. Educational guidance only — not SEBI-registered investment advice.
 * Walks a priority ladder over the user's actual state and produces a concrete ₹ split.
 */
import { requiredSip } from './sip';
import type { FinancialState } from './state';
import type { RateTable } from './rates';

export type AdviceKind = 'debt' | 'emergency' | 'insurance' | 'short_goal' | 'equity' | 'debt_fund' | 'gold' | 'tax' | 'retirement' | 'liquid';

export interface AdviceItem {
  kind: AdviceKind;
  title: string;
  amount: number;
  instrument: string;
  why: string;
}

export interface AdviceResult {
  amount: number;
  isMonthly: boolean;
  items: AdviceItem[];
  warnings: string[];
  assumptions: string[];
}

export interface AdviceOptions {
  /** Is this a recurring monthly surplus (vs one-time) */
  isMonthly?: boolean;
  /** When will you need this money? (years). Undefined = not needed soon */
  horizonYears?: number;
  rates: RateTable;
}

function roundTo(n: number, step: number) {
  return Math.round(n / step) * step;
}

export function adviseAmount(amount: number, s: FinancialState, o: AdviceOptions): AdviceResult {
  const items: AdviceItem[] = [];
  const warnings: string[] = [];
  let left = amount;
  const take = (x: number) => {
    const v = Math.max(0, Math.min(left, x));
    left -= v;
    return v;
  };

  // 0. Short horizon money: protect capital
  if (o.horizonYears !== undefined && o.horizonYears < 1) {
    items.push({
      kind: 'liquid',
      title: 'Park safely',
      amount: take(left),
      instrument: 'Liquid fund / Sweep-in FD / Savings account',
      why: 'You need this within a year — equity can fall 20–30% in a year, so keep it safe and accessible.',
    });
    return finish(amount, o, items, warnings);
  }

  // 1. Credit card / very high interest debt
  const cc = s.highInterestDebt.filter((d) => d.ratePct >= 24);
  for (const d of cc) {
    const v = take(d.outstanding);
    if (v > 0)
      items.push({ kind: 'debt', title: `Clear ${d.name}`, amount: v, instrument: 'Pay off outstanding dues', why: `It costs ~${Math.round(d.ratePct)}% a year. No investment reliably beats that — paying it off is a guaranteed return.` });
  }

  // 2. Emergency fund
  const gap = Math.max(0, s.emergencyTarget - s.emergencyFund);
  if (gap > 0 && left > 0) {
    const share = s.emergencyMonths < 1 ? 1 : s.emergencyMonths < 3 ? 0.7 : 0.4;
    const v = take(Math.min(gap, amount * share));
    if (v > 0)
      items.push({
        kind: 'emergency',
        title: 'Build emergency fund',
        amount: v,
        instrument: 'Liquid fund or Sweep-in FD',
        why: `You have ${s.emergencyMonths.toFixed(1)} months of expenses saved; target is ${Math.round(s.emergencyTarget / Math.max(1, s.monthlyEssentials))} months (₹${Math.round(gap).toLocaleString('en-IN')} to go). This stops a job loss or hospital bill from becoming debt.`,
      });
  }

  // 3. Insurance
  const needTerm = s.dependents > 0 && s.termCover < s.annualIncome * 8;
  const needHealth = s.healthCover < 500000;
  if ((needTerm || needHealth) && left > 0) {
    const yearlyPremium = (needTerm ? Math.max(9000, s.age * 400) : 0) + (needHealth ? (s.dependents > 0 ? 22000 : 12000) : 0);
    const perPeriod = o.isMonthly ? yearlyPremium / 12 : yearlyPremium;
    const v = take(Math.min(perPeriod, amount * 0.3));
    if (v > 0)
      items.push({
        kind: 'insurance',
        title: needTerm && needHealth ? 'Buy term + health insurance' : needTerm ? 'Buy term insurance' : 'Get health insurance',
        amount: v,
        instrument: needTerm ? `Pure term plan (cover ≈ ₹${Math.round((s.annualIncome * 12) / 1e5)}L)${needHealth ? ' + family floater ₹10L' : ''}` : 'Family floater health plan ₹5–10L (+ super top-up)',
        why: 'Protection comes before returns — one uninsured event can wipe out years of savings. Avoid endowment/ULIP plans that mix insurance and investment.',
      });
  }

  // 4. Other costly debt (personal loans ≥12%)
  const costly = s.highInterestDebt.filter((d) => d.ratePct < 24 && d.ratePct >= 12);
  for (const d of costly) {
    if (left <= 0) break;
    const v = take(Math.min(d.outstanding, left * 0.5));
    if (v > 0)
      items.push({ kind: 'debt', title: `Prepay ${d.name}`, amount: v, instrument: 'Part-prepayment (choose reduce tenure)', why: `${d.ratePct}% interest is above expected long-term equity returns after tax. Check the prepayment charge first.` });
  }

  // 5. Short-term goals (≤ 3 years)
  const shortGoals = s.goals.filter((g) => g.yearsLeft > 0 && g.yearsLeft <= 3 && g.saved < g.targetFuture && g.goal.kind !== 'emergency');
  for (const g of shortGoals) {
    if (left <= 0) break;
    const monthlyNeed = requiredSip(g.targetFuture, o.rates.fd, g.yearsLeft, 0, g.saved);
    const v = take(Math.min(o.isMonthly ? monthlyNeed : g.targetFuture - g.saved, left * 0.4));
    if (v > 0)
      items.push({ kind: 'short_goal', title: `${g.goal.name} (${g.goal.targetYear})`, amount: v, instrument: g.yearsLeft <= 1 ? 'RD / FD' : 'RD, FD or short-duration debt fund', why: `Needed in ${g.yearsLeft} year(s) — keep it out of equity. ${Math.round(g.progressPct)}% funded.` });
  }

  // 6. Long-term: follow target allocation, fill the most under-weight asset first
  if (left > 0) {
    const longTerm = left;
    const keys = ['equity', 'debt', 'gold'] as const;
    const targets = { equity: s.target.equity, debt: s.target.debt, gold: s.target.gold };
    const totalT = targets.equity + targets.debt + targets.gold;
    // tilt toward under-weight classes
    const weights = keys.map((k) => {
      const d = s.drift.find((x) => x.cls === k);
      const under = d ? Math.max(0, -d.drift) : 0;
      return { k, w: targets[k] / totalT + under / 100 };
    });
    const wsum = weights.reduce((a, x) => a + x.w, 0);
    const smallAmount = longTerm < 1000;
    for (const { k, w } of weights) {
      const v = smallAmount ? (k === 'equity' ? longTerm : 0) : roundTo((longTerm * w) / wsum, 100);
      if (v <= 0) continue;
      if (k === 'equity') {
        const young = s.age < 40;
        items.push({
          kind: 'equity',
          title: o.isMonthly ? 'Equity SIP (long term)' : 'Equity mutual funds',
          amount: Math.min(v, left),
          instrument: s.taxRegime === 'old' ? 'Nifty 50 index fund / Flexi-cap fund, or ELSS for 80C' : young ? 'Nifty 50 index fund + Flexi-cap fund' : 'Nifty 50 index fund / Balanced advantage fund',
          why: `For goals 7+ years away equity has historically beaten inflation by the widest margin. Target ${targets.equity}% equity for age ${s.age}.${o.isMonthly ? ' Add a 10% yearly step-up.' : ' Invest lumpsum via STP over 3–6 months if markets are volatile.'}`,
        });
        left -= Math.min(v, left);
      } else if (k === 'debt') {
        const amt = Math.min(v, left);
        items.push({
          kind: s.age >= 35 ? 'retirement' : 'debt_fund',
          title: 'Safe compounding',
          amount: amt,
          instrument: s.taxRegime === 'old' ? 'PPF (₹1.5L/yr 80C) or NPS Tier I (extra ₹50k 80CCD(1B))' : 'PPF / EPF-VPF, or NPS via employer (80CCD(2) works in new regime)',
          why: `Government-backed ${o.rates.ppf}% tax-free (PPF) balances equity risk. Target ${targets.debt}% in debt.`,
        });
        left -= amt;
      } else {
        const amt = Math.min(v, left);
        items.push({ kind: 'gold', title: 'Gold', amount: amt, instrument: 'Gold ETF / Gold mutual fund (no making charge, no GST)', why: `A ${targets.gold}% gold allocation hedges rupee weakness and market crashes. Prefer this over jewellery for investment.` });
        left -= amt;
      }
    }
    if (left > 0 && items.length) {
      const last = items[items.length - 1];
      last.amount += left;
      left = 0;
    }
  }

  if (s.monthlyIncome > 0 && s.monthlyEmi / s.monthlyIncome > 0.4) warnings.push('Your EMIs exceed 40% of income — avoid taking any new loan until this comes down.');
  if (s.savingsRatePct < 10 && s.hasSpendData) warnings.push('You are saving under 10% of income. Check the Spend tab for leaks you can plug.');
  return finish(amount, o, items, warnings);
}

function finish(amount: number, o: AdviceOptions, items: AdviceItem[], warnings: string[]): AdviceResult {
  return {
    amount,
    isMonthly: !!o.isMonthly,
    items: items.filter((x) => x.amount > 0),
    warnings,
    assumptions: [
      `Expected returns: equity ${o.rates.equityFlexi}%, debt ${o.rates.debtFund}%, gold ${o.rates.gold}%, inflation ${o.rates.inflation}%.`,
      'Suggestions name product categories, not specific funds. Compare expense ratios and prefer direct plans.',
      'This is educational guidance based on rules of thumb, not SEBI-registered investment advice.',
    ],
  };
}

export interface NextAction {
  id: string;
  title: string;
  detail: string;
  priority: number; // lower = sooner
  route?: string;
}

/** Ordered checklist derived from the state. */
export function nextActions(s: FinancialState): NextAction[] {
  const a: NextAction[] = [];
  if (s.creditCardDebt > 0) a.push({ id: 'cc', priority: 1, title: 'Clear credit card dues', detail: `₹${Math.round(s.creditCardDebt).toLocaleString('en-IN')} outstanding at ~36–42% p.a.`, route: '/portfolio' });
  if (s.emergencyMonths < 3) a.push({ id: 'ef', priority: 2, title: 'Build a 3-month emergency buffer', detail: `₹${Math.round(Math.max(0, s.monthlyEssentials * 3 - s.emergencyFund)).toLocaleString('en-IN')} more needed in a liquid fund / sweep FD.`, route: '/advisor' });
  if (s.healthCover < 500000) a.push({ id: 'health', priority: 3, title: 'Get health insurance', detail: 'A ₹5–10L family floater + super top-up. Employer cover alone stops when you switch jobs.' });
  if (s.dependents > 0 && s.termCover < s.annualIncome * 8) a.push({ id: 'term', priority: 3, title: 'Buy a term plan', detail: `Cover of 10–15× income (≈ ₹${Math.round((s.annualIncome * 12) / 1e5)}L) for your ${s.dependents} dependent(s).` });
  const pl = s.highInterestDebt.filter((d) => d.ratePct >= 12 && d.ratePct < 24);
  if (pl.length) a.push({ id: 'pl', priority: 4, title: `Prepay ${pl[0].name}`, detail: `${pl[0].ratePct}% interest — prepay before investing more in equity.`, route: '/tools/loan' });
  if (s.emergencyMonths >= 3 && s.emergencyMonths < 6) a.push({ id: 'ef6', priority: 5, title: 'Top up emergency fund to 6 months', detail: `${s.emergencyMonths.toFixed(1)} months covered now.` });
  if (s.goals.length === 0) a.push({ id: 'goals', priority: 6, title: 'Set your goals', detail: 'House, child education, retirement — know the SIP each one needs.', route: '/goals' });
  const eq = s.drift.find((d) => d.cls === 'equity');
  if (eq && Math.abs(eq.drift) > 10) a.push({ id: 'rebalance', priority: 7, title: eq.drift > 0 ? 'Equity is overweight — rebalance' : 'Equity is underweight', detail: `Equity is ${Math.round(eq.actual)}% vs ${eq.target}% target. Direct new money accordingly.`, route: '/advisor' });
  if (s.savingsRatePct < 20 && s.monthlyIncome > 0) a.push({ id: 'save', priority: 8, title: 'Raise savings rate to 20%', detail: `Currently ${Math.round(s.savingsRatePct)}%. Automate a SIP on salary day and spend what is left.`, route: '/spend' });
  a.push({ id: 'stepup', priority: 9, title: 'Step up SIPs by 10% every year', detail: 'Match your increments — it can nearly double the final corpus over 20 years.', route: '/tools/stepup' });
  return a.sort((x, y) => x.priority - y.priority);
}
