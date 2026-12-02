import { adviseAmount, nextActions } from '../advisor';
import { healthScore } from '../health';
import { DEFAULT_RATES } from '../rates';
import { buildState } from '../state';
import { allocate, targetAllocation } from '../allocation';
import { detectLeaks, monthReport, tierSplit, safeToSpendToday } from '../budget';
import type { Expense, Holding, Liability, Profile } from '../types';

const profile: Profile = {
  name: 'Test',
  age: 32,
  cityTier: 'metro',
  maritalStatus: 'married',
  kids: [3],
  dependentParents: 0,
  employment: 'salaried',
  jobStability: 'stable',
  monthlyTakeHome: 100000,
  otherMonthlyIncome: 0,
  spouseIncome: 0,
  annualGross: 1500000,
  taxRegime: 'new',
  riskProfile: 'moderate',
  riskScore: 50,
  targetAllocation: targetAllocation(32, 'moderate'),
  budgetSplit: { need: 50, want: 30, save: 20 },
  fixedCosts: { rent: 25000, groceries: 12000, school: 5000 },
  emergencyMonthsTarget: 6,
};

const h = (p: Partial<Holding>): Holding => ({ id: Math.random().toString(36).slice(2), updatedAt: 1, type: 'bank_cash', name: 'x', investedAmount: 0, currentValue: 0, meta: {}, ...p });
const l = (p: Partial<Liability>): Liability => ({ id: Math.random().toString(36).slice(2), updatedAt: 1, type: 'personal', name: 'Loan', principal: 0, outstanding: 0, ratePct: 0, emi: 0, monthsLeft: 0, ...p });

const empty = { insurance: [], expenses: [], incomes: [], goals: [] };

describe('allocation', () => {
  it('splits NPS by equity % and computes percentages', () => {
    const a = allocate([h({ type: 'nps', name: 'NPS', currentValue: 100000, meta: { npsEquityPct: 60 } }), h({ type: 'sip', name: 'Index', currentValue: 100000 }), h({ type: 'gold_scheme', currentValue: 50000 })]);
    expect(a.total).toBe(250000);
    const eq = a.slices.find((s) => s.cls === 'equity')!;
    expect(eq.value).toBe(160000);
    expect(eq.pct).toBeCloseTo(64, 6);
    expect(a.slices.reduce((s, x) => s + x.pct, 0)).toBeCloseTo(100, 6);
  });
  it('target allocation follows age & risk', () => {
    expect(targetAllocation(30, 'aggressive').equity).toBe(80);
    expect(targetAllocation(60, 'conservative').equity).toBe(40);
    const t = targetAllocation(40, 'moderate');
    expect(t.equity + t.debt + t.gold + t.cash).toBe(100);
  });
});

describe('advisor', () => {
  it('clears credit-card debt first', () => {
    const s = buildState({ profile, holdings: [h({ currentValue: 600000 })], liabilities: [l({ type: 'credit_card', name: 'HDFC card', outstanding: 6000, ratePct: 42 })], ...empty });
    const r = adviseAmount(10000, s, { rates: DEFAULT_RATES });
    expect(r.items[0].kind).toBe('debt');
    expect(r.items[0].amount).toBe(6000);
    expect(r.items.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(10000, 6);
  });
  it('builds emergency fund when it is thin', () => {
    const s = buildState({ profile, holdings: [h({ currentValue: 20000 })], liabilities: [], ...empty });
    const r = adviseAmount(10000, s, { rates: DEFAULT_RATES });
    expect(r.items[0].kind).toBe('emergency');
    expect(r.items[0].amount).toBe(10000);
  });
  it('suggests insurance and long-term investing when basics are covered', () => {
    const s = buildState({ profile, holdings: [h({ currentValue: 500000, isEmergency: true })], liabilities: [], ...empty });
    const r = adviseAmount(10000, s, { rates: DEFAULT_RATES, isMonthly: true });
    expect(r.items.some((x) => x.kind === 'insurance')).toBe(true);
    expect(r.items.some((x) => x.kind === 'equity')).toBe(true);
    expect(r.items.reduce((a, x) => a + x.amount, 0)).toBeCloseTo(10000, 6);
  });
  it('short horizon money goes to liquid', () => {
    const s = buildState({ profile, holdings: [], liabilities: [], ...empty });
    const r = adviseAmount(10000, s, { rates: DEFAULT_RATES, horizonYears: 0.5 });
    expect(r.items).toHaveLength(1);
    expect(r.items[0].kind).toBe('liquid');
  });
  it('next actions & health score', () => {
    const s = buildState({ profile, holdings: [h({ currentValue: 20000 })], liabilities: [l({ type: 'credit_card', outstanding: 10000, ratePct: 40 })], ...empty });
    const acts = nextActions(s);
    expect(acts[0].id).toBe('cc');
    const hs = healthScore(s);
    expect(hs.total).toBeGreaterThanOrEqual(0);
    expect(hs.total).toBeLessThanOrEqual(100);
    expect(hs.components).toHaveLength(7);
  });
});

describe('budget', () => {
  const now = new Date();
  const ym = (offset: number, day = 10) => new Date(now.getFullYear(), now.getMonth() + offset, day, 12).toISOString();
  const e = (p: Partial<Expense>): Expense => ({ id: Math.random().toString(36).slice(2), updatedAt: 1, date: ym(0), amount: 100, category: 'other', bucket: 'want', source: 'manual', status: 'confirmed', ...p });
  it('tier split', () => {
    expect(tierSplit(40000)).toEqual({ need: 70, want: 20, save: 10 });
    expect(tierSplit(150000).save).toBe(20);
  });
  it('report excludes pending and transfers', () => {
    const r = monthReport([e({ amount: 500 }), e({ amount: 300, status: 'pending' }), e({ amount: 1000, isTransfer: true })], ym(0).slice(0, 7), 10000);
    expect(r.total).toBe(500);
  });
  it('detects a food-delivery spike vs 3-month average', () => {
    const list = [e({ date: ym(-1), category: 'food_delivery', amount: 2000 }), e({ date: ym(-2), category: 'food_delivery', amount: 2000 }), e({ date: ym(0), category: 'food_delivery', amount: 5000 })];
    const month = ym(0).slice(0, 7);
    const ins = detectLeaks(list, [], month, 100000, { need: 50, want: 30, save: 20 });
    expect(ins[0].kind).toBe('spike');
    expect(ins[0].potentialMonthly).toBe(3000);
  });
  it('safe to spend', () => {
    const r = safeToSpendToday({ income: 60000, savePct: 20, spentSoFar: 18000, fixedRemaining: 0, today: new Date(2026, 10, 21) });
    expect(r.daysLeft).toBe(10);
    expect(r.perDay).toBe(3000);
  });
});
