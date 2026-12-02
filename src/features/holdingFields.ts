import type { HoldingMeta, HoldingType } from '@/engine/types';

export type FieldKind = 'amount' | 'number' | 'pct' | 'text' | 'date' | 'day' | 'toggle' | 'select';

export interface FieldDef {
  key: keyof HoldingMeta | 'investedAmount' | 'currentValue' | 'institution' | 'startDate' | 'maturityDate' | 'isEmergency';
  label: string;
  kind: FieldKind;
  hint?: string;
  options?: { value: string; label: string }[];
}

const FUND_CATS = [
  { value: 'index', label: 'Index' },
  { value: 'largecap', label: 'Large cap' },
  { value: 'flexi', label: 'Flexi cap' },
  { value: 'midsmall', label: 'Mid/Small' },
  { value: 'elss', label: 'ELSS (tax)' },
  { value: 'hybrid', label: 'Hybrid' },
  { value: 'debt', label: 'Debt' },
  { value: 'liquid', label: 'Liquid' },
  { value: 'gold', label: 'Gold fund' },
  { value: 'international', label: 'International' },
];

const invested: FieldDef = { key: 'investedAmount', label: 'Total invested so far', kind: 'amount' };
const current: FieldDef = { key: 'currentValue', label: 'Current value', kind: 'amount', hint: 'From your app/statement. Update it now and then.' };
const inst: FieldDef = { key: 'institution', label: 'Bank / platform', kind: 'text' };
const rate: FieldDef = { key: 'ratePct', label: 'Interest rate', kind: 'pct' };
const maturity: FieldDef = { key: 'maturityDate', label: 'Maturity date (YYYY-MM-DD)', kind: 'date' };
const day: FieldDef = { key: 'sipDay', label: 'Due day of month', kind: 'day', hint: 'For reminders and auto-matching bank SMS' };
const emergency: FieldDef = { key: 'isEmergency', label: 'Part of emergency fund', kind: 'toggle' };

export const HOLDING_FIELDS: Record<HoldingType, FieldDef[]> = {
  bank_cash: [inst, { key: 'currentValue', label: 'Balance', kind: 'amount' }, emergency],
  fd: [inst, { key: 'investedAmount', label: 'Deposit amount', kind: 'amount' }, rate, maturity, current, emergency],
  rd: [inst, { key: 'monthlyAmount', label: 'Monthly instalment', kind: 'amount' }, day, rate, maturity, current],
  sip: [
    inst,
    { key: 'fundCategory', label: 'Fund type', kind: 'select', options: FUND_CATS },
    { key: 'monthlyAmount', label: 'Monthly SIP', kind: 'amount' },
    day,
    { key: 'stepUpPct', label: 'Yearly step-up', kind: 'pct', hint: 'Increase SIP every year (e.g. 10%)' },
    { key: 'expectedReturnPct', label: 'Expected return', kind: 'pct' },
    invested,
    current,
  ],
  mf_lumpsum: [inst, { key: 'fundCategory', label: 'Fund type', kind: 'select', options: FUND_CATS }, invested, current, emergency],
  stock: [{ key: 'symbol', label: 'Symbol (e.g. TCS)', kind: 'text' }, { key: 'qty', label: 'Quantity', kind: 'number' }, { key: 'avgPrice', label: 'Average buy price', kind: 'amount' }, { key: 'ltp', label: 'Current price', kind: 'amount', hint: 'Update from your broker app' }, inst],
  gold_scheme: [
    { key: 'institution', label: 'Jeweller', kind: 'text' },
    { key: 'monthlyAmount', label: 'Monthly instalment', kind: 'amount' },
    { key: 'installmentsTotal', label: 'Total instalments', kind: 'number', hint: 'e.g. 11 for an 11+1 scheme' },
    { key: 'installmentsPaid', label: 'Instalments paid', kind: 'number' },
    { key: 'bonusInstallments', label: 'Bonus instalments from jeweller', kind: 'number' },
    day,
  ],
  gold_physical: [{ key: 'grams', label: 'Weight (grams)', kind: 'number' }, { key: 'purity', label: 'Purity', kind: 'select', options: [{ value: '24K', label: '24K' }, { value: '22K', label: '22K' }, { value: '18K', label: '18K' }] }, { key: 'ltp', label: 'Today’s rate per gram (24K)', kind: 'amount' }],
  sgb: [{ key: 'grams', label: 'Units (grams)', kind: 'number' }, { key: 'avgPrice', label: 'Issue price per gram', kind: 'amount' }, { key: 'ltp', label: 'Current gold price per gram', kind: 'amount' }, maturity],
  gold_etf: [inst, invested, current],
  digital_gold: [inst, { key: 'grams', label: 'Grams', kind: 'number' }, invested, current],
  nps: [{ key: 'tier', label: 'Tier', kind: 'select', options: [{ value: 'I', label: 'Tier I' }, { value: 'II', label: 'Tier II' }] }, { key: 'npsEquityPct', label: 'Equity share', kind: 'pct', hint: 'Max 75% (active choice)' }, { key: 'monthlyAmount', label: 'Monthly contribution', kind: 'amount' }, day, invested, current],
  epf: [{ key: 'monthlyAmount', label: 'Monthly contribution (you + employer)', kind: 'amount' }, current],
  ppf: [inst, { key: 'monthlyAmount', label: 'Monthly deposit (avg)', kind: 'amount' }, rate, maturity, invested, current],
  ssy: [inst, { key: 'monthlyAmount', label: 'Monthly deposit (avg)', kind: 'amount' }, rate, maturity, invested, current],
  po_scheme: [{ key: 'notes', label: 'Scheme (NSC, KVP, MIS, SCSS, TD…)', kind: 'text' }, invested, rate, maturity, current],
  chit_registered: [
    { key: 'institution', label: 'Chit company', kind: 'text' },
    { key: 'chitValue', label: 'Chit value', kind: 'amount' },
    { key: 'members', label: 'Members / months', kind: 'number' },
    { key: 'monthlyAmount', label: 'Monthly subscription', kind: 'amount' },
    { key: 'monthsPaid', label: 'Months paid', kind: 'number' },
    { key: 'dividendsReceived', label: 'Total dividends received', kind: 'amount' },
    { key: 'prized', label: 'Already took the prize?', kind: 'toggle' },
    { key: 'prizeAmount', label: 'Prize amount received', kind: 'amount' },
    { key: 'commissionPct', label: 'Foreman commission', kind: 'pct' },
    day,
  ],
  chit_private: [
    { key: 'institution', label: 'Organiser', kind: 'text' },
    { key: 'chitValue', label: 'Chit value', kind: 'amount' },
    { key: 'members', label: 'Members / months', kind: 'number' },
    { key: 'monthlyAmount', label: 'Monthly amount', kind: 'amount' },
    { key: 'monthsPaid', label: 'Months paid', kind: 'number' },
    { key: 'dividendsReceived', label: 'Total dividends received', kind: 'amount' },
    { key: 'prized', label: 'Already took the prize?', kind: 'toggle' },
    { key: 'prizeAmount', label: 'Prize amount received', kind: 'amount' },
    day,
  ],
  lent_out: [{ key: 'borrowerName', label: 'Lent to', kind: 'text' }, { key: 'investedAmount', label: 'Amount lent', kind: 'amount' }, rate, { key: 'dueDate', label: 'Expected back by (YYYY-MM-DD)', kind: 'date' }, { key: 'currentValue', label: 'Still to receive', kind: 'amount' }],
  real_estate: [{ key: 'investedAmount', label: 'Purchase price', kind: 'amount' }, { key: 'currentValue', label: 'Current market value', kind: 'amount' }, { key: 'rentalIncome', label: 'Monthly rent received', kind: 'amount' }, { key: 'isPrimaryResidence', label: 'I live here', kind: 'toggle' }],
  crypto: [inst, invested, current],
  other: [inst, invested, current],
};

/** Types whose value is computed from other fields. */
export function computedValues(type: HoldingType, m: HoldingMeta, invested: number, current: number): { investedAmount: number; currentValue: number } {
  switch (type) {
    case 'stock':
      return { investedAmount: (m.qty ?? 0) * (m.avgPrice ?? 0), currentValue: (m.qty ?? 0) * (m.ltp ?? m.avgPrice ?? 0) };
    case 'gold_physical': {
      const purity = m.purity === '18K' ? 0.75 : m.purity === '22K' ? 0.916 : 1;
      const v = (m.grams ?? 0) * (m.ltp ?? 0) * purity;
      return { investedAmount: invested || v, currentValue: v };
    }
    case 'sgb':
      return { investedAmount: (m.grams ?? 0) * (m.avgPrice ?? 0), currentValue: (m.grams ?? 0) * (m.ltp ?? m.avgPrice ?? 0) };
    case 'gold_scheme': {
      const paid = (m.monthlyAmount ?? 0) * (m.installmentsPaid ?? 0);
      return { investedAmount: paid, currentValue: paid };
    }
    case 'chit_registered':
    case 'chit_private': {
      const paid = (m.monthlyAmount ?? 0) * (m.monthsPaid ?? 0) - (m.dividendsReceived ?? 0);
      // after taking the prize the money is already with you (in bank etc.), so the chit itself holds nothing
      return { investedAmount: Math.max(0, paid), currentValue: m.prized ? 0 : Math.max(0, paid) };
    }
    case 'bank_cash':
      return { investedAmount: current, currentValue: current };
    default:
      return { investedAmount: invested, currentValue: current };
  }
}

export const HOLDING_ICON: Record<HoldingType, string> = {
  bank_cash: '🏦',
  fd: '🔒',
  rd: '🗓️',
  sip: '📈',
  mf_lumpsum: '📊',
  stock: '📉',
  gold_scheme: '🪙',
  gold_physical: '💍',
  sgb: '🏅',
  gold_etf: '🥇',
  digital_gold: '✨',
  nps: '👴',
  epf: '🧑‍💼',
  ppf: '🏛️',
  ssy: '👧',
  po_scheme: '📮',
  chit_registered: '🤝',
  chit_private: '🫱',
  lent_out: '🤲',
  real_estate: '🏠',
  crypto: '🪙',
  other: '📦',
};

export const HOLDING_GROUPS: { title: string; types: HoldingType[] }[] = [
  { title: 'Everyday & deposits', types: ['bank_cash', 'fd', 'rd'] },
  { title: 'Market', types: ['sip', 'mf_lumpsum', 'stock', 'crypto'] },
  { title: 'Gold', types: ['gold_scheme', 'gold_physical', 'sgb', 'gold_etf', 'digital_gold'] },
  { title: 'Retirement & govt schemes', types: ['nps', 'epf', 'ppf', 'ssy', 'po_scheme'] },
  { title: 'Chits & lending', types: ['chit_registered', 'chit_private', 'lent_out'] },
  { title: 'Property & others', types: ['real_estate', 'other'] },
];
