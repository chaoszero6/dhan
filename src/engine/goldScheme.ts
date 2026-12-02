/**
 * Jeweller gold savings schemes ("11+1", "10+1", "Swarna Nidhi" etc.)
 * You pay M for n months; at maturity the jeweller adds a bonus (often one instalment, or a % of the total)
 * and you buy jewellery worth the total. Some schemes waive making charges up to a %.
 */
import { irrMonthlyAnnualPct } from './xirr';

export interface GoldSchemeInput {
  monthly: number;
  installments: number;
  /** bonus as number of instalments (e.g. 1 for 11+1) */
  bonusInstallments?: number;
  /** or bonus as % of total paid */
  bonusPct?: number;
  /** month after the last instalment when you redeem (usually 1) */
  redeemAfterMonths?: number;
  /** % of jewellery value you'd save from making-charge waiver (0 if none) */
  makingChargeWaiverPct?: number;
  /** Expected annual gold price growth for comparison with SGB/ETF */
  goldGrowthPct?: number;
}

export function goldScheme(i: GoldSchemeInput) {
  const paid = i.monthly * i.installments;
  const bonus = (i.bonusInstallments ?? 0) * i.monthly + ((i.bonusPct ?? 0) / 100) * paid;
  const waiver = ((i.makingChargeWaiverPct ?? 0) / 100) * (paid + bonus);
  const redeem = i.redeemAfterMonths ?? 1;
  const flows: number[] = [];
  for (let m = 0; m < i.installments; m++) flows.push(-i.monthly);
  for (let k = 1; k < redeem; k++) flows.push(0);
  flows.push(paid + bonus + waiver);
  const effectiveReturnPct = irrMonthlyAnnualPct(flows);

  // Comparison: same SIP into gold ETF / digital gold at expected gold growth
  const g = (i.goldGrowthPct ?? 10) / 12 / 100;
  let etf = 0;
  for (let m = 0; m < i.installments; m++) etf = (etf + i.monthly) * (1 + g);
  for (let k = 1; k < redeem; k++) etf *= 1 + g;

  return {
    paid,
    bonus,
    waiver,
    maturityValue: paid + bonus + waiver,
    effectiveReturnPct,
    etfComparisonValue: etf,
    notes: [
      'Scheme value is usually redeemable only as jewellery from the same jeweller — 3% GST and making charges apply on purchase.',
      'Gold rate is fixed on the redemption day (unless the scheme books gold weight monthly) — you do not get price appreciation during the scheme.',
      'Under the Companies Act, jeweller schemes cannot exceed 12 months; check the jeweller’s reputation.',
      'For pure investment, Gold ETFs / Gold mutual funds avoid making charges and GST; jeweller schemes suit you only if you plan to buy jewellery anyway.',
    ],
  };
}
