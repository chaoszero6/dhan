/** Derives a compact financial picture from raw records — consumed by health score and advisor. */
import { allocationDrift, netWorth } from './allocation';
import { countable, monthKey, shiftMonth } from './budget';
import { inflate } from './sip';
import type { AssetClass, Expense, Goal, Holding, Income, Insurance, Liability, Profile } from './types';

export interface GoalStatus {
  goal: Goal;
  yearsLeft: number;
  targetFuture: number;
  saved: number;
  progressPct: number;
}

export interface FinancialState {
  age: number;
  dependents: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyEssentials: number;
  monthlyEmi: number;
  savingsRatePct: number;
  emergencyFund: number;
  emergencyTarget: number;
  emergencyMonths: number;
  termCover: number;
  healthCover: number;
  annualIncome: number;
  creditCardDebt: number;
  highInterestDebt: { id: string; name: string; outstanding: number; ratePct: number; type: string }[];
  netWorth: number;
  assets: number;
  liabilities: number;
  drift: ReturnType<typeof allocationDrift>;
  target: Record<AssetClass, number>;
  goals: GoalStatus[];
  taxRegime: 'new' | 'old';
  singleIncome: boolean;
  hasSpendData: boolean;
}

export interface StateInput {
  profile: Profile;
  holdings: Holding[];
  liabilities: Liability[];
  insurance: Insurance[];
  expenses: Expense[];
  incomes: Income[];
  goals: Goal[];
  now?: Date;
}

export function emergencyHoldings(holdings: Holding[]): Holding[] {
  const live = holdings.filter((h) => !h.deletedAt);
  const flagged = live.filter((h) => h.isEmergency);
  if (flagged.length) return flagged;
  return live.filter((h) => h.type === 'bank_cash' || (h.type === 'mf_lumpsum' && h.meta.fundCategory === 'liquid'));
}

export function buildState(i: StateInput): FinancialState {
  const now = i.now ?? new Date();
  const p = i.profile;
  const dependents = p.kids.length + p.dependentParents + (p.maritalStatus === 'married' && p.spouseIncome <= 0 ? 1 : 0);
  const thisMonth = monthKey(now);
  const months = [1, 2, 3].map((k) => shiftMonth(thisMonth, -k));
  const spendByMonth = months.map((m) => {
    const list = i.expenses.filter((e) => countable(e) && monthKey(e.date) === m && e.bucket !== 'save');
    return {
      total: list.reduce((s, e) => s + e.amount, 0),
      needs: list.filter((e) => e.bucket === 'need').reduce((s, e) => s + e.amount, 0),
    };
  });
  const withData = spendByMonth.filter((x) => x.total > 0);
  const fixed = Object.values(p.fixedCosts ?? {}).reduce((s, v) => s + (v || 0), 0);
  const monthlyEmi = i.liabilities.filter((l) => !l.deletedAt && l.type !== 'credit_card').reduce((s, l) => s + (l.emi || 0), 0);
  const monthlyIncome = (p.monthlyTakeHome || 0) + (p.otherMonthlyIncome || 0);
  let monthlyExpenses: number;
  let monthlyEssentials: number;
  if (withData.length) {
    monthlyExpenses = withData.reduce((s, x) => s + x.total, 0) / withData.length;
    monthlyEssentials = withData.reduce((s, x) => s + x.needs, 0) / withData.length;
  } else {
    monthlyEssentials = fixed + monthlyEmi;
    monthlyExpenses = Math.max(monthlyEssentials, monthlyIncome * ((p.budgetSplit?.need ?? 50) + (p.budgetSplit?.want ?? 30)) / 100);
  }
  // EMIs logged as expenses already sit in needs; if not logged, include them
  const loggedEmi = i.expenses.some((e) => e.category === 'emi');
  const essentialsWithEmi = monthlyEssentials + (withData.length && !loggedEmi ? monthlyEmi : 0);
  const emergencyFund = emergencyHoldings(i.holdings).reduce((s, h) => s + h.currentValue, 0);
  const emergencyTarget = essentialsWithEmi * (p.emergencyMonthsTarget || 6);
  const live = i.insurance.filter((x) => !x.deletedAt);
  const termCover = live.filter((x) => x.kind === 'term').reduce((s, x) => s + x.cover, 0);
  const healthCover = live.filter((x) => x.kind === 'health').reduce((s, x) => s + x.cover, 0);
  const debts = i.liabilities.filter((l) => !l.deletedAt && l.outstanding > 0);
  const nw = netWorth(i.holdings, i.liabilities);
  const goals: GoalStatus[] = i.goals
    .filter((g) => !g.deletedAt)
    .map((g) => {
      const yearsLeft = Math.max(0, g.targetYear - now.getFullYear());
      const targetFuture = inflate(g.targetToday, g.inflationPct, yearsLeft);
      const saved = i.holdings.filter((h) => !h.deletedAt && (g.linkedHoldingIds.includes(h.id) || h.goalId === g.id)).reduce((s, h) => s + h.currentValue, 0);
      return { goal: g, yearsLeft, targetFuture, saved, progressPct: targetFuture > 0 ? Math.min(100, (saved / targetFuture) * 100) : 0 };
    });
  return {
    age: p.age,
    dependents,
    monthlyIncome,
    monthlyExpenses,
    monthlyEssentials: essentialsWithEmi,
    monthlyEmi,
    savingsRatePct: monthlyIncome > 0 ? ((monthlyIncome - monthlyExpenses - (withData.length && !loggedEmi ? monthlyEmi : 0)) / monthlyIncome) * 100 : 0,
    emergencyFund,
    emergencyTarget,
    emergencyMonths: essentialsWithEmi > 0 ? emergencyFund / essentialsWithEmi : 0,
    termCover,
    healthCover,
    annualIncome: p.annualGross || monthlyIncome * 12,
    creditCardDebt: debts.filter((d) => d.type === 'credit_card').reduce((s, d) => s + d.outstanding, 0),
    highInterestDebt: debts
      .filter((d) => d.type === 'credit_card' || d.ratePct >= 12 || d.type === 'personal' || d.type === 'borrowed')
      .map((d) => ({ id: d.id, name: d.name, outstanding: d.outstanding, ratePct: d.type === 'credit_card' ? Math.max(d.ratePct, 36) : d.ratePct, type: d.type }))
      .sort((a, b) => b.ratePct - a.ratePct),
    netWorth: nw.netWorth,
    assets: nw.assets,
    liabilities: nw.liabilities,
    drift: allocationDrift(i.holdings, p.targetAllocation),
    target: p.targetAllocation,
    goals,
    taxRegime: p.taxRegime,
    singleIncome: !(p.spouseIncome > 0),
    hasSpendData: withData.length > 0,
  };
}
