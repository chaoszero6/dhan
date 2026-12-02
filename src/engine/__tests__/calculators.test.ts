import { formatINR, formatINRShort, parseAmount } from '../format';
import { cagr, lumpsum, requiredSip, sipFutureValue, stepUpSip, swp } from '../sip';
import { amortize, emi, homeLoanTaxBenefit, monthsToRepay, outstandingAfter, prepaymentImpact, rentVsBuy } from '../loan';
import { irr, xirr } from '../xirr';
import { simulateChit } from '../chit';
import { goldScheme } from '../goldScheme';
import { epf, fd, nps, ppf, rd, retirementPlan, ssy, emergencyTarget } from '../smallSavings';
import { compareRegimes, computeTax } from '../tax';

describe('format', () => {
  it('uses Indian digit grouping', () => {
    expect(formatINR(12345678)).toBe('₹1,23,45,678');
    expect(formatINR(999)).toBe('₹999');
    expect(formatINR(-150000)).toBe('-₹1,50,000');
    expect(formatINR(1234.5, 2)).toBe('₹1,234.50');
  });
  it('short form uses K / L / Cr', () => {
    expect(formatINRShort(950)).toBe('₹950');
    expect(formatINRShort(12500)).toBe('₹12.5K');
    expect(formatINRShort(420000)).toBe('₹4.2 L');
    expect(formatINRShort(13500000)).toBe('₹1.35 Cr');
  });
  it('parses shorthand amounts', () => {
    expect(parseAmount('₹1,23,456')).toBe(123456);
    expect(parseAmount('2.5L')).toBe(250000);
    expect(parseAmount('1.2 cr')).toBe(12000000);
    expect(parseAmount('15k')).toBe(15000);
  });
});

describe('SIP', () => {
  it('₹10k/month at 12% for 10 years ≈ ₹23.23L', () => {
    expect(sipFutureValue(10000, 12, 10)).toBeCloseTo(2323391, -1);
  });
  it('step-up simulation without step-up equals closed form', () => {
    expect(stepUpSip(10000, 12, 10).value).toBeCloseTo(sipFutureValue(10000, 12, 10), 2);
  });
  it('10% step-up invests and earns more', () => {
    const flat = stepUpSip(10000, 12, 15);
    const up = stepUpSip(10000, 12, 15, { kind: 'pct', value: 10 });
    expect(up.invested).toBeCloseTo(10000 * 12 * ((Math.pow(1.1, 15) - 1) / 0.1), 0);
    expect(up.value).toBeGreaterThan(flat.value * 1.5);
    expect(up.series).toHaveLength(16);
  });
  it('fixed ₹ step-up', () => {
    const r = stepUpSip(5000, 0, 3, { kind: 'amount', value: 1000 });
    expect(r.invested).toBe(12 * (5000 + 6000 + 7000));
  });
  it('requiredSip inverts SIP FV (with and without step-up)', () => {
    const p = requiredSip(2323391, 12, 10);
    expect(p).toBeCloseTo(10000, 0);
    const p2 = requiredSip(5000000, 12, 15, 10);
    expect(stepUpSip(p2, 12, 15, { kind: 'pct', value: 10 }).value).toBeCloseTo(5000000, -2);
  });
  it('lumpsum & CAGR', () => {
    expect(lumpsum(100000, 10, 2).value).toBeCloseTo(121000, 4);
    expect(cagr(100000, 121000, 2)).toBeCloseTo(10, 6);
  });
  it('SWP depletes when withdrawals are too high', () => {
    const r = swp(1000000, 20000, 8, 10);
    expect(r.depletedAtMonth).not.toBeNull();
    const ok = swp(1000000, 5000, 8, 10);
    expect(ok.depletedAtMonth).toBeNull();
    expect(ok.finalCorpus).toBeGreaterThan(1000000);
  });
});

describe('loans', () => {
  it('₹50L at 8.5% for 20y → EMI ₹43,391', () => {
    expect(Math.round(emi(5000000, 8.5, 240))).toBe(43391);
  });
  it('amortization repays principal exactly', () => {
    const a = amortize(1000000, 10, 60);
    const princ = a.rows.reduce((s, r) => s + r.principal + r.prepayment, 0);
    expect(princ).toBeCloseTo(1000000, 2);
    expect(a.months).toBe(60);
    expect(a.rows[a.rows.length - 1].balance).toBeCloseTo(0, 2);
  });
  it('prepayment reduces tenure and saves interest', () => {
    const i = prepaymentImpact(5000000, 8.5, 240, { prepayments: [{ month: 12, amount: 500000 }] });
    expect(i.monthsSaved).toBeGreaterThan(30);
    expect(i.interestSaved).toBeGreaterThan(1000000);
  });
  it('reduce-EMI mode keeps tenure and lowers EMI', () => {
    const a = amortize(1000000, 9, 120, { prepayments: [{ month: 24, amount: 200000 }], mode: 'reduceEmi' });
    expect(a.months).toBe(120);
    expect(a.rows[30].emi).toBeLessThan(a.rows[10].emi);
  });
  it('outstanding balance matches schedule', () => {
    const a = amortize(2000000, 9, 180);
    expect(outstandingAfter(2000000, 9, 180, 36)).toBeCloseTo(a.rows[35].balance, 2);
  });
  it('months to repay', () => {
    expect(monthsToRepay(100000, 12, 500)).toBe(Infinity);
    expect(monthsToRepay(100000, 0, 10000)).toBe(10);
  });
  it('home loan tax benefit caps at 2L + 1.5L', () => {
    const b = homeLoanTaxBenefit(350000, 200000, 30);
    expect(b.d24b).toBe(200000);
    expect(b.d80c).toBe(150000);
    expect(b.taxSaved).toBeCloseTo(350000 * 0.3 * 1.04, 2);
  });
  it('rent vs buy returns a series', () => {
    const r = rentVsBuy({ propertyPrice: 8000000, downPaymentPct: 20, loanRatePct: 8.5, tenureYears: 20, monthlyRent: 25000, rentIncreasePct: 5, propertyAppreciationPct: 5, investReturnPct: 11, oneTimeCostPct: 8, annualOwnershipCostPct: 0.5, years: 20 });
    expect(r.series).toHaveLength(20);
    expect(r.buyNetWorth).toBeGreaterThan(0);
  });
});

describe('IRR / XIRR', () => {
  it('periodic irr', () => {
    expect(irr([-100, 110])).toBeCloseTo(0.1, 6);
    expect(irr([100, 100])).toBeNull();
  });
  it('xirr one year 10%', () => {
    expect(xirr([{ date: '2025-01-01', amount: -1000 }, { date: '2026-01-01', amount: 1100 }])).toBeCloseTo(10, 3);
  });
});

describe('chit fund', () => {
  const base = { chitValue: 500000, members: 25, commissionPct: 5, startDiscountPct: 30, endDiscountPct: 5 };
  it('taking prize late = saver with positive return', () => {
    const r = simulateChit({ ...base, prizeMonth: 25 });
    expect(r.role).toBe('saver');
    expect(r.monthly).toBe(20000);
    expect(r.netGain).toBeGreaterThan(0);
    expect(r.irrPct!).toBeGreaterThan(0);
  });
  it('taking prize early = borrower, IRR is borrowing cost', () => {
    const r = simulateChit({ ...base, prizeMonth: 2 });
    expect(r.role).toBe('borrower');
    expect(r.prizeReceived).toBeCloseTo(500000 * 0.7, 0);
    expect(r.irrPct!).toBeGreaterThan(0);
  });
  it('dividends reduce monthly payment after the first month', () => {
    const r = simulateChit({ ...base, prizeMonth: 10 });
    expect(r.months[0].youPay).toBe(20000);
    expect(r.months[1].youPay).toBeLessThan(20000);
  });
});

describe('gold scheme', () => {
  it('11+1 scheme effective return is roughly 15–25% p.a.', () => {
    const g = goldScheme({ monthly: 5000, installments: 11, bonusInstallments: 1 });
    expect(g.maturityValue).toBe(60000);
    expect(g.effectiveReturnPct!).toBeGreaterThan(15);
    expect(g.effectiveReturnPct!).toBeLessThan(25);
  });
});

describe('small savings', () => {
  it('PPF ₹1.5L/yr at 7.1% for 15y ≈ ₹40.68L', () => {
    expect(ppf(150000, 7.1).value).toBeCloseTo(4068209, -1);
  });
  it('PPF caps deposit at 1.5L', () => {
    expect(ppf(300000, 7.1).cappedDeposit).toBe(150000);
  });
  it('SSY matures at 21 years', () => {
    const s = ssy(150000, 8.2, 2);
    expect(s.maturityAge).toBe(23);
    expect(s.series).toHaveLength(22);
    expect(s.value).toBeGreaterThan(6500000);
  });
  it('FD quarterly compounding', () => {
    expect(fd(100000, 7, 1).value).toBeCloseTo(107185.9, 0);
  });
  it('RD grows above deposits', () => {
    const r = rd(5000, 7, 12);
    expect(r.invested).toBe(60000);
    expect(r.value).toBeGreaterThan(62000);
    expect(r.value).toBeLessThan(63000);
  });
  it('EPF accumulates contributions', () => {
    const e = epf(30000, 8.25, 1, 0);
    expect(e.invested).toBeCloseTo(30000 * 0.1567 * 12, 2);
    expect(e.value).toBeGreaterThan(e.invested);
  });
  it('NPS: min 40% annuity, rest lumpsum', () => {
    const n = nps({ currentAge: 30, monthly: 5000, equityPct: 50, equityReturnPct: 11, debtReturnPct: 8, annuityRatePct: 6 });
    expect(n.years).toBe(30);
    expect(n.annuityCorpus).toBeCloseTo(n.corpus * 0.4, 2);
    expect(n.monthlyPension).toBeCloseTo((n.annuityCorpus * 0.06) / 12, 2);
  });
  it('retirement plan finds a SIP that closes the gap', () => {
    const r = retirementPlan({ currentAge: 30, retireAge: 60, lifeExpectancy: 85, monthlyExpenseToday: 40000, inflationPct: 6, preReturnPct: 11, postReturnPct: 7, existingCorpus: 500000 });
    expect(r.corpusNeeded).toBeGreaterThan(5e7);
    expect(r.monthlySipNeeded).toBeGreaterThan(0);
  });
  it('emergency fund: more months for single-income families', () => {
    const a = emergencyTarget({ monthlyEssentials: 40000, monthlyEmis: 10000, dependents: 2, singleIncome: true, jobStability: 'stable', hasHealthInsurance: true });
    expect(a.months).toBe(8);
    expect(a.target).toBe(400000);
  });
});

describe('income tax FY 2026-27', () => {
  it('₹12.75L salary → zero tax in new regime', () => {
    expect(computeTax({ grossSalary: 1275000 }, 'new').totalTax).toBe(0);
  });
  it('₹13L salary → marginal relief caps tax at income above ₹12L (+cess)', () => {
    expect(computeTax({ grossSalary: 1300000 }, 'new').totalTax).toBe(26000);
  });
  it('₹15L salary new regime', () => {
    expect(computeTax({ grossSalary: 1500000 }, 'new').totalTax).toBe(97500);
  });
  it('old regime with 80C and 80D', () => {
    expect(computeTax({ grossSalary: 1000000, sec80C: 150000, sec80D: 25000 }, 'old').totalTax).toBe(70200);
  });
  it('compare regimes picks the lower one', () => {
    const c = compareRegimes({ grossSalary: 1800000, sec80C: 150000, sec80D: 50000, homeLoanInterest: 200000, hraExemption: 200000, sec80CCD1B: 50000 });
    expect(c.better).toBe(c.new.totalTax <= c.old.totalTax ? 'new' : 'old');
    expect(c.saving).toBe(Math.abs(c.new.totalTax - c.old.totalTax));
  });
});
