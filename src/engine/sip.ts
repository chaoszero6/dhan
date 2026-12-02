/**
 * SIP / lumpsum / SWP / goal maths.
 * Convention (same as most Indian AMC calculators): monthly compounding at r = annual/12,
 * contributions at the start of each month (annuity due).
 */

export interface YearPoint {
  year: number;
  invested: number;
  value: number;
}

export interface SipResult {
  invested: number;
  value: number;
  gains: number;
  series: YearPoint[];
}

export type StepUp = { kind: 'pct'; value: number } | { kind: 'amount'; value: number } | null;

export function sipFutureValue(monthly: number, annualRatePct: number, years: number): number {
  const n = Math.round(years * 12);
  const r = annualRatePct / 12 / 100;
  if (n <= 0 || monthly <= 0) return 0;
  if (r === 0) return monthly * n;
  return monthly * ((Math.pow(1 + r, n) - 1) / r) * (1 + r);
}

/** Simulates month by month; supports annual step-up by % or by fixed ₹. */
export function stepUpSip(
  monthly: number,
  annualRatePct: number,
  years: number,
  stepUp: StepUp = null,
  initialCorpus = 0,
): SipResult {
  const r = annualRatePct / 12 / 100;
  const months = Math.round(years * 12);
  let balance = initialCorpus;
  let invested = initialCorpus;
  let contribution = monthly;
  const series: YearPoint[] = [{ year: 0, invested, value: balance }];
  for (let m = 1; m <= months; m++) {
    if (m > 1 && (m - 1) % 12 === 0 && stepUp) {
      contribution = stepUp.kind === 'pct' ? contribution * (1 + stepUp.value / 100) : contribution + stepUp.value;
    }
    balance = (balance + contribution) * (1 + r);
    invested += contribution;
    if (m % 12 === 0 || m === months) {
      series.push({ year: Math.ceil(m / 12), invested, value: balance });
    }
  }
  return { invested, value: balance, gains: balance - invested, series };
}

export function lumpsum(principal: number, annualRatePct: number, years: number): SipResult {
  const series: YearPoint[] = [];
  for (let y = 0; y <= Math.ceil(years); y++) {
    const t = Math.min(y, years);
    series.push({ year: y, invested: principal, value: principal * Math.pow(1 + annualRatePct / 100, t) });
  }
  const value = principal * Math.pow(1 + annualRatePct / 100, years);
  return { invested: principal, value, gains: value - principal, series };
}

export interface SwpResult {
  totalWithdrawn: number;
  finalCorpus: number;
  depletedAtMonth: number | null;
  series: { year: number; corpus: number; withdrawn: number }[];
}

/** Systematic withdrawal: withdraw at start of month, rest grows. Optional annual increase in withdrawal. */
export function swp(
  corpus: number,
  monthlyWithdrawal: number,
  annualRatePct: number,
  years: number,
  withdrawalIncreasePct = 0,
): SwpResult {
  const r = annualRatePct / 12 / 100;
  let bal = corpus;
  let w = monthlyWithdrawal;
  let total = 0;
  let depleted: number | null = null;
  const series = [{ year: 0, corpus: bal, withdrawn: 0 }];
  const months = Math.round(years * 12);
  for (let m = 1; m <= months; m++) {
    if (m > 1 && (m - 1) % 12 === 0) w *= 1 + withdrawalIncreasePct / 100;
    const take = Math.min(w, bal);
    bal -= take;
    total += take;
    if (bal <= 0 && depleted === null) depleted = m;
    bal *= 1 + r;
    if (m % 12 === 0) series.push({ year: m / 12, corpus: bal, withdrawn: total });
  }
  return { totalWithdrawn: total, finalCorpus: bal, depletedAtMonth: depleted, series };
}

export function inflate(amountToday: number, inflationPct: number, years: number): number {
  return amountToday * Math.pow(1 + inflationPct / 100, years);
}

/** Monthly SIP needed to reach `target` in `years`, optionally with annual step-up %. Binary search. */
export function requiredSip(
  target: number,
  annualRatePct: number,
  years: number,
  stepUpPct = 0,
  existingCorpus = 0,
): number {
  const corpusFv = existingCorpus * Math.pow(1 + annualRatePct / 12 / 100, Math.round(years * 12));
  const need = target - corpusFv;
  if (need <= 0) return 0;
  if (stepUpPct === 0) {
    const perRupee = sipFutureValue(1, annualRatePct, years);
    return perRupee > 0 ? need / perRupee : need / Math.max(1, years * 12);
  }
  let lo = 0;
  let hi = need;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const v = stepUpSip(mid, annualRatePct, years, { kind: 'pct', value: stepUpPct }).value;
    if (v < need) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function cagr(start: number, end: number, years: number): number {
  if (start <= 0 || years <= 0) return 0;
  return (Math.pow(end / start, 1 / years) - 1) * 100;
}
