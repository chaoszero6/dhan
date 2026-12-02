/**
 * Income tax, FY 2026-27 (AY 2027-28) — slabs unchanged from FY 2025-26 per Budget 2026.
 * Simplified: salaried resident individual below 60, no special-rate income (capital gains etc.).
 */

type Slab = [upto: number, ratePct: number];

const NEW_SLABS: Slab[] = [
  [400000, 0],
  [800000, 5],
  [1200000, 10],
  [1600000, 15],
  [2000000, 20],
  [2400000, 25],
  [Infinity, 30],
];

const OLD_SLABS: Slab[] = [
  [250000, 0],
  [500000, 5],
  [1000000, 20],
  [Infinity, 30],
];

function slabTax(income: number, slabs: Slab[]): number {
  let tax = 0;
  let prev = 0;
  for (const [upto, rate] of slabs) {
    if (income <= prev) break;
    tax += ((Math.min(income, upto) - prev) * rate) / 100;
    prev = upto;
  }
  return tax;
}

function surchargeRate(taxable: number, regime: 'new' | 'old'): number {
  if (taxable > 50000000) return regime === 'new' ? 25 : 37;
  if (taxable > 20000000) return 25;
  if (taxable > 10000000) return 15;
  if (taxable > 5000000) return 10;
  return 0;
}

export interface TaxInput {
  grossSalary: number;
  otherIncome?: number;
  /** basic + DA per year (for NPS 80CCD(2) cap) */
  basicPlusDa?: number;
  employerNps?: number;
  // Old-regime deductions
  hraExemption?: number;
  sec80C?: number;
  sec80D?: number;
  sec80CCD1B?: number;
  homeLoanInterest?: number;
  otherDeductions?: number;
  professionalTax?: number;
}

export interface TaxBreakup {
  regime: 'new' | 'old';
  taxableIncome: number;
  slabTax: number;
  rebate: number;
  surcharge: number;
  cess: number;
  totalTax: number;
  effectiveRatePct: number;
  marginalRatePct: number;
  deductionsUsed: number;
}

export function computeTax(i: TaxInput, regime: 'new' | 'old'): TaxBreakup {
  const gross = i.grossSalary + (i.otherIncome ?? 0);
  const basic = i.basicPlusDa ?? i.grossSalary * 0.5;
  let deductions = 0;
  if (regime === 'new') {
    deductions += Math.min(75000, i.grossSalary);
    deductions += Math.min(i.employerNps ?? 0, 0.14 * basic);
  } else {
    deductions += Math.min(50000, i.grossSalary);
    deductions += Math.min(i.employerNps ?? 0, 0.1 * basic);
    deductions += i.hraExemption ?? 0;
    deductions += Math.min(150000, i.sec80C ?? 0);
    deductions += Math.min(100000, i.sec80D ?? 0);
    deductions += Math.min(50000, i.sec80CCD1B ?? 0);
    deductions += Math.min(200000, i.homeLoanInterest ?? 0);
    deductions += i.otherDeductions ?? 0;
    deductions += Math.min(2500, i.professionalTax ?? 0);
  }
  const taxable = Math.max(0, gross - deductions);
  const slabs = regime === 'new' ? NEW_SLABS : OLD_SLABS;
  const base = slabTax(taxable, slabs);
  let rebate = 0;
  if (regime === 'new') {
    if (taxable <= 1200000) rebate = Math.min(base, 60000);
    else {
      // marginal relief: tax cannot exceed income above ₹12L
      const excess = taxable - 1200000;
      if (base > excess) rebate = base - excess;
    }
  } else if (taxable <= 500000) rebate = Math.min(base, 12500);
  const afterRebate = base - rebate;
  const surcharge = (afterRebate * surchargeRate(taxable, regime)) / 100;
  const cess = ((afterRebate + surcharge) * 4) / 100;
  const total = Math.round(afterRebate + surcharge + cess);
  let marginal = 0;
  for (const [upto, rate] of slabs) {
    marginal = rate;
    if (taxable <= upto) break;
  }
  if (regime === 'new' && taxable <= 1200000) marginal = 0;
  return {
    regime,
    taxableIncome: taxable,
    slabTax: base,
    rebate,
    surcharge,
    cess,
    totalTax: total,
    effectiveRatePct: gross > 0 ? (total / gross) * 100 : 0,
    marginalRatePct: marginal,
    deductionsUsed: deductions,
  };
}

export function compareRegimes(i: TaxInput) {
  const n = computeTax(i, 'new');
  const o = computeTax(i, 'old');
  return { new: n, old: o, better: n.totalTax <= o.totalTax ? ('new' as const) : ('old' as const), saving: Math.abs(n.totalTax - o.totalTax) };
}

/** Old-regime deductions needed to make old regime break even with new. */
export function breakEvenDeductions(i: TaxInput): number {
  const target = computeTax(i, 'new').totalTax;
  let lo = 0;
  let hi = i.grossSalary;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const t = computeTax({ grossSalary: i.grossSalary, otherIncome: i.otherIncome, otherDeductions: mid }, 'old').totalTax;
    if (t > target) lo = mid;
    else hi = mid;
  }
  return hi;
}
