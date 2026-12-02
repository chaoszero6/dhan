/**
 * Chit fund model (registered under the Chit Funds Act 1982, or private "outside" chits).
 *
 * - Chit value V, N members, N months. Each member subscribes S = V / N per month.
 * - Month 1: foreman's draw (no auction, no dividend) — set `foremanFirstDraw=false` for private chits.
 * - From month 2, members bid a discount D (max 40% legally for registered chits).
 *   Foreman keeps commission C = commissionPct × V (≤5% for registered chits).
 *   Dividend per member = (D − C) / N, so each member pays S − dividend.
 *   The winning bidder receives V − D.
 * - Discounts are modelled linearly from `startDiscountPct` (month 2) down to `endDiscountPct` (last month),
 *   unless an explicit schedule is passed.
 */
import { irrMonthlyAnnualPct } from './xirr';

export interface ChitInput {
  chitValue: number;
  members: number;
  commissionPct: number;
  startDiscountPct: number;
  endDiscountPct: number;
  /** Month (1..N) in which YOU take the prize */
  prizeMonth: number;
  /** Your bid discount in that month (defaults to the modelled discount for that month) */
  yourDiscountPct?: number;
  foremanFirstDraw?: boolean;
  /** optional explicit discount % per month (index 0 = month 1) */
  discountSchedulePct?: number[];
}

export interface ChitMonth {
  month: number;
  discount: number;
  dividend: number;
  youPay: number;
  youReceive: number;
}

export interface ChitResult {
  monthly: number;
  months: ChitMonth[];
  totalPaid: number;
  prizeReceived: number;
  netGain: number;
  /** Annualised IRR of your cash flows. Positive = return if prize late; when prize is early this is your borrowing cost. */
  irrPct: number | null;
  role: 'saver' | 'borrower';
}

export function simulateChit(i: ChitInput): ChitResult {
  const N = Math.max(2, Math.round(i.members));
  const V = i.chitValue;
  const S = V / N;
  const commission = (i.commissionPct / 100) * V;
  const foreman = i.foremanFirstDraw ?? true;
  const months: ChitMonth[] = [];
  const flows: number[] = [];
  const prizeMonth = Math.min(Math.max(1, Math.round(i.prizeMonth)), N);

  for (let m = 1; m <= N; m++) {
    let discPct: number;
    if (i.discountSchedulePct && i.discountSchedulePct[m - 1] !== undefined) discPct = i.discountSchedulePct[m - 1];
    else if (m === 1 && foreman) discPct = 0;
    else {
      const first = foreman ? 2 : 1;
      const span = Math.max(1, N - first);
      discPct = i.startDiscountPct + ((i.endDiscountPct - i.startDiscountPct) * (m - first)) / span;
    }
    if (m === prizeMonth && i.yourDiscountPct !== undefined) discPct = i.yourDiscountPct;
    // Last month: nobody left to compete, discount is usually just the commission
    const discount = Math.max((discPct / 100) * V, m === 1 && foreman ? 0 : commission);
    const dividend = m === 1 && foreman ? 0 : Math.max(0, (discount - commission) / N);
    const youPay = S - dividend;
    const youReceive = m === prizeMonth ? V - discount : 0;
    months.push({ month: m, discount, dividend, youPay, youReceive });
    flows.push(youReceive - youPay);
  }
  const totalPaid = months.reduce((s, x) => s + x.youPay, 0);
  const prizeReceived = months.reduce((s, x) => s + x.youReceive, 0);
  // Role: if you get the prize before half your payments are done, it's effectively a loan
  const paidBeforePrize = months.filter((x) => x.month <= prizeMonth).reduce((s, x) => s + x.youPay, 0);
  const role = paidBeforePrize < prizeReceived / 2 ? 'borrower' : 'saver';
  return {
    monthly: S,
    months,
    totalPaid,
    prizeReceived,
    netGain: prizeReceived - totalPaid,
    irrPct: irrMonthlyAnnualPct(flows),
    role,
  };
}

export function chitRisks(isRegistered: boolean): string[] {
  const base = [
    'Returns depend on how other members bid — not guaranteed.',
    'After taking the prize you must keep paying every month; default can lead to legal recovery.',
    'Dividends received are not taxed separately, but gains may be taxable as other income — keep records.',
  ];
  if (!isRegistered)
    base.unshift('Private / unregistered chits have no regulator protection. If the organiser disappears, recovery is very hard. Limit exposure to an amount you can afford to lose.');
  else base.unshift('Check registration with the State Registrar of Chits and that the foreman has deposited security.');
  return base;
}
