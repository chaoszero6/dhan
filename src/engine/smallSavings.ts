/** PPF, SSY, EPF, FD, RD, NPS, retirement, emergency fund, inflation. */
import { inflate } from './sip';

export interface Series {
  year: number;
  invested: number;
  value: number;
}

/** PPF: yearly deposit before 5 April, annual compounding, 15-year lock-in (extendable in 5y blocks). */
export function ppf(yearlyDeposit: number, ratePct: number, years = 15) {
  const dep = Math.min(150000, Math.max(500, yearlyDeposit));
  let bal = 0;
  const series: Series[] = [{ year: 0, invested: 0, value: 0 }];
  for (let y = 1; y <= years; y++) {
    bal = (bal + dep) * (1 + ratePct / 100);
    series.push({ year: y, invested: dep * y, value: bal });
  }
  return { invested: dep * years, value: bal, interest: bal - dep * years, series, cappedDeposit: dep };
}

/** Sukanya Samriddhi: deposits for 15 years, maturity 21 years from opening, annual compounding. */
export function ssy(yearlyDeposit: number, ratePct: number, girlAge = 0) {
  const dep = Math.min(150000, Math.max(250, yearlyDeposit));
  let bal = 0;
  const series: Series[] = [{ year: 0, invested: 0, value: 0 }];
  for (let y = 1; y <= 21; y++) {
    if (y <= 15) bal += dep;
    bal *= 1 + ratePct / 100;
    series.push({ year: y, invested: dep * Math.min(y, 15), value: bal });
  }
  return { invested: dep * 15, value: bal, interest: bal - dep * 15, maturityAge: girlAge + 21, series };
}

/** EPF: 12% employee + 3.67% employer (of basic+DA) monthly, salary grows yearly, interest compounded annually on monthly running balance. */
export function epf(monthlyBasic: number, ratePct: number, years: number, salaryGrowthPct = 7, currentBalance = 0) {
  let bal = currentBalance;
  let basic = monthlyBasic;
  let invested = currentBalance;
  const series: Series[] = [{ year: 0, invested, value: bal }];
  for (let y = 1; y <= years; y++) {
    let interest = 0;
    for (let m = 0; m < 12; m++) {
      const c = basic * (0.12 + 0.0367);
      bal += c;
      invested += c;
      interest += (bal * ratePct) / 100 / 12;
    }
    bal += interest;
    basic *= 1 + salaryGrowthPct / 100;
    series.push({ year: y, invested, value: bal });
  }
  return { invested, value: bal, interest: bal - invested, series };
}

/** Bank FD: quarterly compounding (cumulative). */
export function fd(principal: number, ratePct: number, years: number, compoundingPerYear = 4) {
  const value = principal * Math.pow(1 + ratePct / 100 / compoundingPerYear, compoundingPerYear * years);
  return { invested: principal, value, interest: value - principal };
}

/** RD: monthly instalment, quarterly compounding — each instalment compounds for its remaining months. */
export function rd(monthly: number, ratePct: number, months: number) {
  let value = 0;
  for (let i = 1; i <= months; i++) {
    const remaining = months - i + 1;
    value += monthly * Math.pow(1 + ratePct / 400, remaining / 3);
  }
  return { invested: monthly * months, value, interest: value - monthly * months };
}

export interface NpsInput {
  currentAge: number;
  retireAge?: number;
  monthly: number;
  stepUpPct?: number;
  currentCorpus?: number;
  /** equity share 0..75 */
  equityPct: number;
  equityReturnPct: number;
  debtReturnPct: number;
  annuityPct?: number;
  annuityRatePct: number;
}

export function nps(i: NpsInput) {
  const retire = i.retireAge ?? 60;
  const years = Math.max(0, retire - i.currentAge);
  const eq = Math.min(75, Math.max(0, i.equityPct)) / 100;
  const blended = eq * i.equityReturnPct + (1 - eq) * i.debtReturnPct;
  const r = blended / 12 / 100;
  let bal = i.currentCorpus ?? 0;
  let invested = bal;
  let c = i.monthly;
  const series: Series[] = [{ year: 0, invested, value: bal }];
  for (let m = 1; m <= years * 12; m++) {
    if (m > 1 && (m - 1) % 12 === 0) c *= 1 + (i.stepUpPct ?? 0) / 100;
    bal = (bal + c) * (1 + r);
    invested += c;
    if (m % 12 === 0) series.push({ year: m / 12, invested, value: bal });
  }
  const annuityShare = Math.max(40, i.annuityPct ?? 40) / 100;
  const annuityCorpus = bal * annuityShare;
  const lumpSum = bal - annuityCorpus;
  const monthlyPension = (annuityCorpus * i.annuityRatePct) / 100 / 12;
  return { years, blendedReturnPct: blended, invested, corpus: bal, lumpSum, annuityCorpus, monthlyPension, series };
}

export interface RetirementInput {
  currentAge: number;
  retireAge: number;
  lifeExpectancy: number;
  monthlyExpenseToday: number;
  inflationPct: number;
  preReturnPct: number;
  postReturnPct: number;
  existingCorpus: number;
  stepUpPct?: number;
}

export function retirementPlan(i: RetirementInput) {
  const yrsToRetire = Math.max(0, i.retireAge - i.currentAge);
  const yrsInRetirement = Math.max(1, i.lifeExpectancy - i.retireAge);
  const monthlyAtRetirement = inflate(i.monthlyExpenseToday, i.inflationPct, yrsToRetire);
  const annual = monthlyAtRetirement * 12;
  const real = (1 + i.postReturnPct / 100) / (1 + i.inflationPct / 100) - 1;
  const corpusNeeded =
    Math.abs(real) < 1e-9 ? annual * yrsInRetirement : annual * ((1 - Math.pow(1 + real, -yrsInRetirement)) / real) * (1 + real);
  const existingFv = i.existingCorpus * Math.pow(1 + i.preReturnPct / 100, yrsToRetire);
  const gap = Math.max(0, corpusNeeded - existingFv);
  // monthly SIP with optional step-up to fill the gap
  const r = i.preReturnPct / 12 / 100;
  const sim = (p: number) => {
    let b = 0;
    let c = p;
    for (let m = 1; m <= yrsToRetire * 12; m++) {
      if (m > 1 && (m - 1) % 12 === 0) c *= 1 + (i.stepUpPct ?? 0) / 100;
      b = (b + c) * (1 + r);
    }
    return b;
  };
  let lo = 0;
  let hi = Math.max(1, gap);
  for (let k = 0; k < 80 && yrsToRetire > 0; k++) {
    const mid = (lo + hi) / 2;
    if (sim(mid) < gap) lo = mid;
    else hi = mid;
  }
  return { yrsToRetire, yrsInRetirement, monthlyAtRetirement, corpusNeeded, existingFv, gap, monthlySipNeeded: gap > 0 && yrsToRetire > 0 ? hi : 0 };
}

export interface EmergencyInput {
  monthlyEssentials: number;
  monthlyEmis: number;
  dependents: number;
  singleIncome: boolean;
  jobStability: 'stable' | 'average' | 'unstable';
  hasHealthInsurance: boolean;
}

export function emergencyTarget(i: EmergencyInput) {
  let months = 6;
  if (i.singleIncome && i.dependents > 0) months += 2;
  if (i.jobStability === 'unstable') months += 3;
  if (i.jobStability === 'average') months += 1;
  if (!i.hasHealthInsurance) months += 2;
  months = Math.min(12, months);
  const monthly = i.monthlyEssentials + i.monthlyEmis;
  return {
    months,
    target: monthly * months,
    split: {
      savingsAccount: monthly * 1,
      sweepFd: monthly * Math.ceil((months - 1) / 2),
      liquidFund: monthly * (months - 1 - Math.ceil((months - 1) / 2)),
    },
  };
}
