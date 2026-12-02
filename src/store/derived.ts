import { useMemo } from 'react';

import { allocate, netWorth } from '@/engine/allocation';
import { monthKey, monthReport, shiftMonth } from '@/engine/budget';
import { healthScore } from '@/engine/health';
import { buildState } from '@/engine/state';
import { nextActions } from '@/engine/advisor';
import { live, useApp } from './index';

export function useFinancialState() {
  const profile = useApp((s) => s.profile);
  const holdings = useApp((s) => s.holdings);
  const liabilities = useApp((s) => s.liabilities);
  const insurance = useApp((s) => s.insurance);
  const expenses = useApp((s) => s.expenses);
  const incomes = useApp((s) => s.incomes);
  const goals = useApp((s) => s.goals);
  return useMemo(() => {
    const state = buildState({ profile, holdings: live(holdings), liabilities: live(liabilities), insurance: live(insurance), expenses: live(expenses), incomes: live(incomes), goals: live(goals) });
    return { state, health: healthScore(state), actions: nextActions(state) };
  }, [profile, holdings, liabilities, insurance, expenses, incomes, goals]);
}

export function useAllocation(excludePrimaryHome = false) {
  const holdings = useApp((s) => s.holdings);
  const liabilities = useApp((s) => s.liabilities);
  return useMemo(() => ({ ...allocate(live(holdings), { excludePrimaryHome }), nw: netWorth(live(holdings), live(liabilities)) }), [holdings, liabilities, excludePrimaryHome]);
}

/** Income for a month: logged incomes if any, else profile take-home. */
export function useMonthIncome(month: string) {
  const incomes = useApp((s) => s.incomes);
  const profile = useApp((s) => s.profile);
  return useMemo(() => {
    const logged = live(incomes).filter((i) => monthKey(i.date) === month).reduce((s, i) => s + i.amount, 0);
    return logged > 0 ? logged : profile.monthlyTakeHome + profile.otherMonthlyIncome;
  }, [incomes, profile, month]);
}

export function useMonthReports(count = 6) {
  const expenses = useApp((s) => s.expenses);
  const profile = useApp((s) => s.profile);
  const incomes = useApp((s) => s.incomes);
  return useMemo(() => {
    const cur = monthKey(new Date());
    return Array.from({ length: count }, (_, i) => shiftMonth(cur, i - count + 1)).map((m) => {
      const logged = live(incomes).filter((x) => monthKey(x.date) === m).reduce((s, x) => s + x.amount, 0);
      return monthReport(live(expenses), m, logged > 0 ? logged : profile.monthlyTakeHome + profile.otherMonthlyIncome);
    });
  }, [expenses, profile, incomes, count]);
}

export const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_SHORT[m - 1]} ${String(y).slice(2)}`;
}
