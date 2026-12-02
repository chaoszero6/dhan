/** Loan maths: EMI, amortization with prepayments, comparisons, home-loan tax benefit. */

export function emi(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

export interface Prepayment {
  /** 1-based month number in which the prepayment is made (after that month's EMI) */
  month: number;
  amount: number;
}

export interface AmortRow {
  month: number;
  emi: number;
  interest: number;
  principal: number;
  prepayment: number;
  balance: number;
}

export interface AmortOptions {
  prepayments?: Prepayment[];
  /** Extra amount paid every month on top of EMI */
  extraMonthly?: number;
  /** Extra lump sum every 12 months (e.g. bonus), first at month 12 */
  extraYearly?: number;
  /** After a prepayment: keep EMI and cut tenure (default), or keep tenure and cut EMI */
  mode?: 'reduceTenure' | 'reduceEmi';
}

export interface AmortResult {
  emi: number;
  rows: AmortRow[];
  totalInterest: number;
  totalPaid: number;
  months: number;
}

export function amortize(principal: number, annualRatePct: number, months: number, opts: AmortOptions = {}): AmortResult {
  const r = annualRatePct / 12 / 100;
  const mode = opts.mode ?? 'reduceTenure';
  let currentEmi = emi(principal, annualRatePct, months);
  const firstEmi = currentEmi;
  let balance = principal;
  const rows: AmortRow[] = [];
  let totalInterest = 0;
  let totalPaid = 0;
  const pre = new Map<number, number>();
  for (const p of opts.prepayments ?? []) pre.set(p.month, (pre.get(p.month) ?? 0) + p.amount);

  for (let m = 1; balance > 0.005 && m <= months * 2; m++) {
    const interest = balance * r;
    let pay = Math.min(currentEmi, balance + interest);
    let princ = pay - interest;
    balance -= princ;
    let prepay = (pre.get(m) ?? 0) + (opts.extraMonthly ?? 0) + (opts.extraYearly && m % 12 === 0 ? opts.extraYearly : 0);
    prepay = Math.min(prepay, Math.max(0, balance));
    balance -= prepay;
    totalInterest += interest;
    totalPaid += pay + prepay;
    rows.push({ month: m, emi: pay, interest, principal: princ, prepayment: prepay, balance: Math.max(0, balance) });
    if (prepay > 0 && mode === 'reduceEmi' && balance > 0) {
      const remaining = months - m;
      if (remaining > 0) currentEmi = emi(balance, annualRatePct, remaining);
    }
    if (mode === 'reduceEmi' && m >= months) break;
  }
  return { emi: firstEmi, rows, totalInterest, totalPaid, months: rows.length };
}

export interface YearSummary {
  year: number;
  interest: number;
  principal: number;
  balance: number;
}

export function yearlySummary(rows: AmortRow[]): YearSummary[] {
  const out: YearSummary[] = [];
  for (const row of rows) {
    const y = Math.ceil(row.month / 12);
    if (!out[y - 1]) out[y - 1] = { year: y, interest: 0, principal: 0, balance: 0 };
    out[y - 1].interest += row.interest;
    out[y - 1].principal += row.principal + row.prepayment;
    out[y - 1].balance = row.balance;
  }
  return out;
}

export interface PrepaymentImpact {
  base: AmortResult;
  withPrepay: AmortResult;
  interestSaved: number;
  monthsSaved: number;
}

export function prepaymentImpact(principal: number, rate: number, months: number, opts: AmortOptions): PrepaymentImpact {
  const base = amortize(principal, rate, months);
  const withPrepay = amortize(principal, rate, months, opts);
  return {
    base,
    withPrepay,
    interestSaved: base.totalInterest - withPrepay.totalInterest,
    monthsSaved: base.months - withPrepay.months,
  };
}

/** Remaining balance after `paidMonths` EMIs (no prepayments). */
export function outstandingAfter(principal: number, annualRatePct: number, months: number, paidMonths: number): number {
  const r = annualRatePct / 12 / 100;
  if (paidMonths >= months) return 0;
  if (r === 0) return principal * (1 - paidMonths / months);
  const e = emi(principal, annualRatePct, months);
  return principal * Math.pow(1 + r, paidMonths) - (e * (Math.pow(1 + r, paidMonths) - 1)) / r;
}

/** Months needed to repay `balance` with payment `pay` at given rate. */
export function monthsToRepay(balance: number, annualRatePct: number, pay: number): number {
  const r = annualRatePct / 12 / 100;
  if (pay <= balance * r) return Infinity;
  if (r === 0) return Math.ceil(balance / pay);
  return Math.ceil(-Math.log(1 - (balance * r) / pay) / Math.log(1 + r));
}

/**
 * Old-regime home loan benefit for a self-occupied house:
 * Sec 24(b) interest up to ₹2L, Sec 80C principal up to ₹1.5L (shared with other 80C).
 * New regime: no deduction for self-occupied home loans.
 */
export function homeLoanTaxBenefit(yearInterest: number, yearPrincipal: number, slabRatePct: number, other80C = 0) {
  const d24b = Math.min(200000, yearInterest);
  const d80c = Math.max(0, Math.min(150000 - other80C, yearPrincipal));
  const taxSaved = ((d24b + d80c) * slabRatePct * 1.04) / 100;
  return { d24b, d80c, taxSaved };
}

export interface RentVsBuyInput {
  propertyPrice: number;
  downPaymentPct: number;
  loanRatePct: number;
  tenureYears: number;
  monthlyRent: number;
  rentIncreasePct: number;
  propertyAppreciationPct: number;
  investReturnPct: number;
  /** Stamp duty + registration + interiors, % of price */
  oneTimeCostPct: number;
  /** Maintenance + property tax per year, % of price */
  annualOwnershipCostPct: number;
  years: number;
}

/**
 * Compares net worth after `years`:
 *  Buy  → property value − outstanding loan
 *  Rent → invest the down payment + one-time costs, plus each month (EMI + ownership cost − rent) if positive
 */
export function rentVsBuy(i: RentVsBuyInput) {
  const down = (i.propertyPrice * i.downPaymentPct) / 100;
  const loan = i.propertyPrice - down;
  const months = i.tenureYears * 12;
  const e = emi(loan, i.loanRatePct, months);
  const oneTime = (i.propertyPrice * i.oneTimeCostPct) / 100;
  const r = i.investReturnPct / 12 / 100;
  let rentCorpus = down + oneTime;
  let rent = i.monthlyRent;
  const series: { year: number; buy: number; rent: number }[] = [];
  for (let m = 1; m <= i.years * 12; m++) {
    if (m > 1 && (m - 1) % 12 === 0) rent *= 1 + i.rentIncreasePct / 100;
    const ownCost = (m <= months ? e : 0) + (i.propertyPrice * Math.pow(1 + i.propertyAppreciationPct / 100, (m - 1) / 12) * i.annualOwnershipCostPct) / 100 / 12;
    rentCorpus = rentCorpus * (1 + r) + (ownCost - rent);
    if (m % 12 === 0) {
      const y = m / 12;
      const propVal = i.propertyPrice * Math.pow(1 + i.propertyAppreciationPct / 100, y);
      const bal = outstandingAfter(loan, i.loanRatePct, months, m);
      series.push({ year: y, buy: propVal - bal, rent: rentCorpus });
    }
  }
  const last = series[series.length - 1] ?? { buy: 0, rent: 0 };
  return { emi: e, downPayment: down, oneTimeCost: oneTime, buyNetWorth: last.buy, rentNetWorth: last.rent, series };
}
