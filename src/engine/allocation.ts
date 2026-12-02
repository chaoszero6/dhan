import type { AssetClass, Holding, HoldingType, Liability, Profile, RiskProfile } from './types';

/** Display order = validated categorical colour order (see src/ui/theme.ts). */
export const ASSET_CLASSES: AssetClass[] = ['equity', 'realEstate', 'cash', 'gold', 'alternatives', 'debt'];

export const ASSET_CLASS_LABEL: Record<AssetClass, string> = {
  equity: 'Equity',
  debt: 'Debt & Fixed income',
  gold: 'Gold',
  realEstate: 'Real estate',
  cash: 'Cash & Bank',
  alternatives: 'Chits, lending & others',
};

export const HOLDING_LABEL: Record<HoldingType, string> = {
  bank_cash: 'Bank / Cash',
  fd: 'Fixed Deposit',
  rd: 'Recurring Deposit',
  sip: 'Mutual fund SIP',
  mf_lumpsum: 'Mutual fund (lumpsum)',
  stock: 'Stocks',
  gold_scheme: 'Jeweller gold scheme',
  gold_physical: 'Physical gold',
  sgb: 'Sovereign Gold Bond',
  gold_etf: 'Gold ETF / fund',
  digital_gold: 'Digital gold',
  nps: 'NPS',
  epf: 'EPF / VPF',
  ppf: 'PPF',
  ssy: 'Sukanya Samriddhi',
  po_scheme: 'Post office scheme',
  chit_registered: 'Chit fund (registered)',
  chit_private: 'Chit (private / outside)',
  lent_out: 'Money lent to others',
  real_estate: 'Real estate',
  crypto: 'Crypto',
  other: 'Other',
};

export function classOfHolding(h: Holding): AssetClass {
  switch (h.type) {
    case 'bank_cash':
      return 'cash';
    case 'fd':
    case 'rd':
    case 'epf':
    case 'ppf':
    case 'ssy':
    case 'po_scheme':
      return 'debt';
    case 'sip':
    case 'mf_lumpsum': {
      const c = h.meta.fundCategory;
      if (c === 'debt' || c === 'liquid') return 'debt';
      if (c === 'gold') return 'gold';
      return 'equity';
    }
    case 'stock':
      return 'equity';
    case 'gold_scheme':
    case 'gold_physical':
    case 'sgb':
    case 'gold_etf':
    case 'digital_gold':
      return 'gold';
    case 'nps':
      return 'equity'; // split handled in allocate()
    case 'real_estate':
      return 'realEstate';
    case 'chit_registered':
    case 'chit_private':
    case 'lent_out':
    case 'crypto':
    case 'other':
      return 'alternatives';
  }
}

export interface AllocationSlice {
  cls: AssetClass;
  value: number;
  pct: number;
  holdings: { id: string; name: string; type: HoldingType; value: number; pctOfClass: number }[];
}

export interface AllocationResult {
  total: number;
  slices: AllocationSlice[];
}

/** Returns value per asset class. NPS is split by its equity %. Primary residence optionally excluded. */
export function allocate(holdings: Holding[], opts: { excludePrimaryHome?: boolean } = {}): AllocationResult {
  const sums: Record<AssetClass, number> = { equity: 0, debt: 0, gold: 0, realEstate: 0, cash: 0, alternatives: 0 };
  const per: Record<AssetClass, AllocationSlice['holdings']> = { equity: [], debt: [], gold: [], realEstate: [], cash: [], alternatives: [] };
  for (const h of holdings) {
    if (h.deletedAt) continue;
    if (opts.excludePrimaryHome && h.type === 'real_estate' && h.meta.isPrimaryResidence) continue;
    const v = Math.max(0, h.currentValue);
    if (h.type === 'nps') {
      const eq = (h.meta.npsEquityPct ?? 50) / 100;
      sums.equity += v * eq;
      sums.debt += v * (1 - eq);
      per.equity.push({ id: h.id, name: `${h.name} (equity)`, type: h.type, value: v * eq, pctOfClass: 0 });
      per.debt.push({ id: h.id, name: `${h.name} (debt)`, type: h.type, value: v * (1 - eq), pctOfClass: 0 });
      continue;
    }
    const c = classOfHolding(h);
    sums[c] += v;
    per[c].push({ id: h.id, name: h.name, type: h.type, value: v, pctOfClass: 0 });
  }
  const total = Object.values(sums).reduce((a, b) => a + b, 0);
  const slices = ASSET_CLASSES.map((cls) => {
    const hs = per[cls].sort((a, b) => b.value - a.value).map((x) => ({ ...x, pctOfClass: sums[cls] > 0 ? (x.value / sums[cls]) * 100 : 0 }));
    return { cls, value: sums[cls], pct: total > 0 ? (sums[cls] / total) * 100 : 0, holdings: hs };
  }).filter((s) => s.value > 0);
  return { total, slices };
}

/**
 * Target allocation for long-term (non-emergency) money.
 * Equity ≈ (100/110/120 − age) by risk, clamped to [20, 80]. Gold 10%. Real estate & alternatives are not targeted
 * (they are lumpy), cash target = 5%. Remainder to debt.
 */
export function targetAllocation(age: number, risk: RiskProfile): Record<AssetClass, number> {
  const base = risk === 'conservative' ? 100 : risk === 'moderate' ? 110 : 120;
  const equity = Math.min(80, Math.max(20, base - age));
  const gold = 10;
  const cash = 5;
  const debt = Math.max(0, 100 - equity - gold - cash);
  return { equity, debt, gold, realEstate: 0, cash, alternatives: 0 };
}

/** Drift of financial assets vs target (excluding real estate & alternatives), in percentage points. */
export function allocationDrift(holdings: Holding[], target: Record<AssetClass, number>) {
  const fin = holdings.filter((h) => !h.deletedAt && !['real_estate'].includes(h.type));
  const a = allocate(fin);
  const keys: AssetClass[] = ['equity', 'debt', 'gold', 'cash'];
  const totalFin = keys.reduce((s, k) => s + (a.slices.find((x) => x.cls === k)?.value ?? 0), 0);
  return keys.map((k) => {
    const actual = totalFin > 0 ? ((a.slices.find((x) => x.cls === k)?.value ?? 0) / totalFin) * 100 : 0;
    return { cls: k, actual, target: target[k], drift: actual - target[k], value: a.slices.find((x) => x.cls === k)?.value ?? 0 };
  });
}

export function netWorth(holdings: Holding[], liabilities: Liability[]) {
  const assets = holdings.filter((h) => !h.deletedAt).reduce((s, h) => s + Math.max(0, h.currentValue), 0);
  const debts = liabilities.filter((l) => !l.deletedAt).reduce((s, l) => s + Math.max(0, l.outstanding), 0);
  return { assets, liabilities: debts, netWorth: assets - debts };
}

export function defaultProfileTarget(p: Pick<Profile, 'age' | 'riskProfile'>) {
  return targetAllocation(p.age, p.riskProfile);
}
