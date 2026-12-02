/**
 * Default rate assumptions. Small-savings rates are revised quarterly by the Government of India —
 * users can edit these in Settings → Rates. `asOf` tells the UI how stale the defaults are.
 */
export interface RateTable {
  asOf: string;
  ppf: number;
  ssy: number;
  scss: number;
  nsc: number;
  kvp: number;
  pomis: number;
  poTd5y: number;
  poRd: number;
  epf: number;
  fd: number;
  savingsAccount: number;
  liquidFund: number;
  debtFund: number;
  equityLargeCap: number;
  equityFlexi: number;
  equityMidSmall: number;
  gold: number;
  realEstate: number;
  inflation: number;
  educationInflation: number;
  medicalInflation: number;
  npsEquity: number;
  npsDebt: number;
  annuity: number;
}

export const DEFAULT_RATES: RateTable = {
  asOf: '2026-10-01',
  ppf: 7.1,
  ssy: 8.2,
  scss: 8.2,
  nsc: 7.7,
  kvp: 7.5,
  pomis: 7.4,
  poTd5y: 7.5,
  poRd: 6.7,
  epf: 8.25,
  fd: 6.75,
  savingsAccount: 2.75,
  liquidFund: 6.5,
  debtFund: 7,
  equityLargeCap: 11,
  equityFlexi: 12,
  equityMidSmall: 14,
  gold: 9,
  realEstate: 6,
  inflation: 6,
  educationInflation: 10,
  medicalInflation: 12,
  npsEquity: 11,
  npsDebt: 8,
  annuity: 6.5,
};

export const RATE_LABELS: Record<keyof Omit<RateTable, 'asOf'>, string> = {
  ppf: 'PPF',
  ssy: 'Sukanya Samriddhi',
  scss: 'Senior Citizen Savings',
  nsc: 'NSC',
  kvp: 'Kisan Vikas Patra',
  pomis: 'Post Office MIS',
  poTd5y: 'Post Office TD (5y)',
  poRd: 'Post Office RD',
  epf: 'EPF',
  fd: 'Bank FD (typical)',
  savingsAccount: 'Savings account',
  liquidFund: 'Liquid fund (expected)',
  debtFund: 'Debt fund (expected)',
  equityLargeCap: 'Large-cap / Index (expected)',
  equityFlexi: 'Flexi-cap (expected)',
  equityMidSmall: 'Mid/Small-cap (expected)',
  gold: 'Gold (expected)',
  realEstate: 'Real estate (expected)',
  inflation: 'General inflation',
  educationInflation: 'Education inflation',
  medicalInflation: 'Medical inflation',
  npsEquity: 'NPS equity (expected)',
  npsDebt: 'NPS debt (expected)',
  annuity: 'Annuity rate',
};
