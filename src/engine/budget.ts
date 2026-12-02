import type { Bucket, Budget, Expense } from './types';

export interface Category {
  key: string;
  label: string;
  bucket: Bucket;
  icon: string;
}

/** Category list tuned for Indian households. `icon` is an emoji to stay dependency-free. */
export const CATEGORIES: Category[] = [
  { key: 'rent', label: 'Rent', bucket: 'need', icon: '🏠' },
  { key: 'groceries', label: 'Groceries', bucket: 'need', icon: '🛒' },
  { key: 'utilities', label: 'Electricity & Water', bucket: 'need', icon: '💡' },
  { key: 'mobile', label: 'Mobile & Internet', bucket: 'need', icon: '📶' },
  { key: 'fuel', label: 'Fuel', bucket: 'need', icon: '⛽' },
  { key: 'transport', label: 'Transport', bucket: 'need', icon: '🚌' },
  { key: 'education', label: 'School & Education', bucket: 'need', icon: '🎓' },
  { key: 'medical', label: 'Medical', bucket: 'need', icon: '💊' },
  { key: 'insurance', label: 'Insurance premium', bucket: 'need', icon: '🛡️' },
  { key: 'emi', label: 'Loan EMI', bucket: 'need', icon: '🏦' },
  { key: 'household', label: 'Maid & Household', bucket: 'need', icon: '🧹' },
  { key: 'family', label: 'Family support', bucket: 'need', icon: '👪' },
  { key: 'food_delivery', label: 'Food delivery', bucket: 'want', icon: '🍔' },
  { key: 'dining', label: 'Eating out', bucket: 'want', icon: '🍽️' },
  { key: 'shopping', label: 'Shopping', bucket: 'want', icon: '🛍️' },
  { key: 'entertainment', label: 'Movies & OTT', bucket: 'want', icon: '🎬' },
  { key: 'subscriptions', label: 'Subscriptions', bucket: 'want', icon: '🔁' },
  { key: 'travel', label: 'Travel & Trips', bucket: 'want', icon: '✈️' },
  { key: 'personal_care', label: 'Personal care', bucket: 'want', icon: '💇' },
  { key: 'gifts', label: 'Gifts & Functions', bucket: 'want', icon: '🎁' },
  { key: 'gadgets', label: 'Gadgets', bucket: 'want', icon: '📱' },
  { key: 'investment', label: 'Investment / SIP', bucket: 'save', icon: '📈' },
  { key: 'chit', label: 'Chit instalment', bucket: 'save', icon: '🤝' },
  { key: 'gold_scheme', label: 'Gold scheme', bucket: 'save', icon: '🪙' },
  { key: 'transfer', label: 'Self transfer', bucket: 'save', icon: '🔄' },
  { key: 'other', label: 'Other', bucket: 'want', icon: '•' },
];

export const CATEGORY_MAP: Record<string, Category> = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

export function categoryLabel(key: string) {
  return CATEGORY_MAP[key]?.label ?? key;
}

/**
 * Default Needs / Wants / Savings split by monthly take-home.
 * 50/30/20 under-states Indian "needs" at lower incomes and under-states savings capacity at higher incomes.
 */
export function tierSplit(monthlyIncome: number): { need: number; want: number; save: number } {
  if (monthlyIncome < 50000) return { need: 70, want: 20, save: 10 };
  if (monthlyIncome < 100000) return { need: 60, want: 25, save: 15 };
  if (monthlyIncome < 300000) return { need: 50, want: 30, save: 20 };
  return { need: 40, want: 30, save: 30 };
}

export function monthKey(d: string | Date): string {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return monthKey(d);
}

/** Expenses that count as consumption (excludes ignored/pending, transfers, SIP & EMI linkage only when bucket=save). */
export function countable(e: Expense): boolean {
  return !e.deletedAt && e.status !== 'ignored' && e.status !== 'pending' && !e.isTransfer;
}

export interface MonthReport {
  month: string;
  income: number;
  total: number;
  byBucket: Record<Bucket, number>;
  byCategory: { key: string; amount: number; count: number }[];
  topMerchants: { merchant: string; amount: number; count: number }[];
  savingsRatePct: number;
  bucketPct: Record<Bucket, number>;
}

export function monthReport(expenses: Expense[], month: string, income: number): MonthReport {
  const list = expenses.filter((e) => countable(e) && monthKey(e.date) === month);
  const byBucket: Record<Bucket, number> = { need: 0, want: 0, save: 0 };
  const cat = new Map<string, { amount: number; count: number }>();
  const mer = new Map<string, { amount: number; count: number }>();
  for (const e of list) {
    byBucket[e.bucket] += e.amount;
    const c = cat.get(e.category) ?? { amount: 0, count: 0 };
    c.amount += e.amount;
    c.count++;
    cat.set(e.category, c);
    if (e.merchant) {
      const k = e.merchant.trim();
      const m = mer.get(k) ?? { amount: 0, count: 0 };
      m.amount += e.amount;
      m.count++;
      mer.set(k, m);
    }
  }
  const total = byBucket.need + byBucket.want + byBucket.save;
  const spent = byBucket.need + byBucket.want;
  const base = income > 0 ? income : total;
  return {
    month,
    income,
    total,
    byBucket,
    byCategory: [...cat.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.amount - a.amount),
    topMerchants: [...mer.entries()].map(([merchant, v]) => ({ merchant, ...v })).sort((a, b) => b.amount - a.amount).slice(0, 8),
    savingsRatePct: income > 0 ? ((income - spent) / income) * 100 : 0,
    bucketPct: {
      need: base > 0 ? (byBucket.need / base) * 100 : 0,
      want: base > 0 ? (byBucket.want / base) * 100 : 0,
      save: base > 0 ? (Math.max(byBucket.save, income - spent) / base) * 100 : 0,
    },
  };
}

export type InsightKind = 'spike' | 'over_budget' | 'small_upi' | 'subscriptions' | 'wants_high' | 'good';

export interface Insight {
  kind: InsightKind;
  title: string;
  detail: string;
  /** monthly amount that could be redirected to savings */
  potentialMonthly: number;
  category?: string;
}

/** Leak detection: spikes vs 3-month average, budgets, frequent small UPI spends, subscriptions, wants share. */
export function detectLeaks(expenses: Expense[], budgets: Budget[], month: string, income: number, split: { need: number; want: number; save: number }): Insight[] {
  const out: Insight[] = [];
  const cur = monthReport(expenses, month, income);
  const prev = [1, 2, 3].map((k) => monthReport(expenses, shiftMonth(month, -k), income));
  const prevWithData = prev.filter((p) => p.total > 0);
  for (const c of cur.byCategory) {
    const cat = CATEGORY_MAP[c.key];
    if (!cat || cat.bucket !== 'want') continue;
    if (prevWithData.length === 0) continue;
    const avg = prevWithData.reduce((s, p) => s + (p.byCategory.find((x) => x.key === c.key)?.amount ?? 0), 0) / prevWithData.length;
    if (avg > 0 && c.amount > avg * 1.3 && c.amount - avg >= 500) {
      out.push({
        kind: 'spike',
        category: c.key,
        title: `${cat.label} up ${Math.round(((c.amount - avg) / avg) * 100)}%`,
        detail: `₹${Math.round(c.amount).toLocaleString('en-IN')} this month vs ₹${Math.round(avg).toLocaleString('en-IN')} average.`,
        potentialMonthly: c.amount - avg,
      });
    }
  }
  for (const b of budgets) {
    if (b.deletedAt) continue;
    const spent = cur.byCategory.find((x) => x.key === b.category)?.amount ?? 0;
    if (spent > b.monthlyLimit) {
      out.push({
        kind: 'over_budget',
        category: b.category,
        title: `${categoryLabel(b.category)} over budget`,
        detail: `Spent ₹${Math.round(spent).toLocaleString('en-IN')} of ₹${Math.round(b.monthlyLimit).toLocaleString('en-IN')} limit.`,
        potentialMonthly: spent - b.monthlyLimit,
      });
    }
  }
  const small = expenses.filter((e) => countable(e) && monthKey(e.date) === month && e.mode === 'upi' && e.amount < 200 && e.bucket === 'want');
  if (small.length >= 15) {
    const amt = small.reduce((s, e) => s + e.amount, 0);
    out.push({
      kind: 'small_upi',
      title: `${small.length} small UPI spends`,
      detail: `Tiny payments under ₹200 added up to ₹${Math.round(amt).toLocaleString('en-IN')}. Try a weekly "tea & snacks" cap.`,
      potentialMonthly: amt * 0.4,
    });
  }
  const subs = cur.byCategory.find((x) => x.key === 'subscriptions' || x.key === 'entertainment');
  if (subs && subs.count >= 3) {
    out.push({
      kind: 'subscriptions',
      title: `${subs.count} subscription charges`,
      detail: 'Review OTT / app subscriptions — cancel the ones you did not use in the last 30 days.',
      potentialMonthly: subs.amount * 0.3,
    });
  }
  if (income > 0 && cur.bucketPct.want > split.want + 5) {
    out.push({
      kind: 'wants_high',
      title: `Wants at ${Math.round(cur.bucketPct.want)}% of income`,
      detail: `Your target is ${split.want}%. Bringing it down frees ₹${Math.round(((cur.bucketPct.want - split.want) / 100) * income).toLocaleString('en-IN')} a month.`,
      potentialMonthly: ((cur.bucketPct.want - split.want) / 100) * income,
    });
  }
  if (out.length === 0 && cur.total > 0) {
    out.push({ kind: 'good', title: 'Spending on track', detail: 'No unusual spikes this month. Keep going!', potentialMonthly: 0 });
  }
  return out.sort((a, b) => b.potentialMonthly - a.potentialMonthly);
}

/** How much can be spent per remaining day this month without breaking the savings target. */
export function safeToSpendToday(opts: { income: number; savePct: number; spentSoFar: number; fixedRemaining: number; today?: Date }) {
  const now = opts.today ?? new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = daysInMonth - now.getDate() + 1;
  const pool = opts.income * (1 - opts.savePct / 100) - opts.spentSoFar - opts.fixedRemaining;
  return { perDay: Math.max(0, pool / daysLeft), pool, daysLeft };
}

/** Count of consecutive days (ending yesterday or today) without "want" spends. */
export function noSpendStreak(expenses: Expense[], today = new Date()): number {
  const counted = expenses.filter((e) => countable(e));
  if (!counted.length) return 0;
  const wantDays = new Set(counted.filter((e) => e.bucket === 'want').map((e) => new Date(e.date).toDateString()));
  // never count days before the first logged spend
  const first = Math.min(...counted.map((e) => new Date(e.date).getTime()));
  const maxDays = Math.max(0, Math.floor((today.getTime() - first) / 864e5)) + 1;
  let streak = 0;
  const d = new Date(today);
  for (let i = 0; i < Math.min(365, maxDays); i++) {
    if (wantDays.has(d.toDateString())) break;
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}
