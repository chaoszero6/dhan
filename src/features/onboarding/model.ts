/** Onboarding wizard state and its mapping into the real tables. Pure — unit-tested. */
import { targetAllocation } from '@/engine/allocation';
import { tierSplit } from '@/engine/budget';
import type { AssetClass, Goal, GoalKind, Profile, RiskProfile } from '@/engine/types';
import type { HoldingDraft } from '../HoldingForm';
import type { InsuranceDraft } from '../InsuranceForm';
import type { LiabilityDraft } from '../LiabilityForm';

export const STEPS = [
  { key: 'welcome', section: 'Start' },
  { key: 'about', section: 'You' },
  { key: 'income', section: 'You' },
  { key: 'costs', section: 'Money in & out' },
  { key: 'own', section: 'What you have' },
  { key: 'owe', section: 'What you have' },
  { key: 'protect', section: 'Safety net' },
  { key: 'goals', section: 'Plans' },
  { key: 'risk', section: 'Plans' },
  { key: 'security', section: 'Setup' },
  { key: 'autotrack', section: 'Setup' },
  { key: 'sync', section: 'Setup' },
  { key: 'review', section: 'Review' },
  { key: 'reveal', section: 'Done' },
] as const;
export type StepKey = (typeof STEPS)[number]['key'];

export const FIXED_COSTS: { key: string; label: string; icon: string; category: string; typical: number }[] = [
  { key: 'rent', label: 'Rent', icon: '🏠', category: 'rent', typical: 15000 },
  { key: 'groceries', label: 'Groceries', icon: '🛒', category: 'groceries', typical: 8000 },
  { key: 'school', label: 'School fees', icon: '🎓', category: 'education', typical: 5000 },
  { key: 'maid', label: 'Maid / cook', icon: '🧹', category: 'household', typical: 4000 },
  { key: 'electricity', label: 'Electricity & water', icon: '💡', category: 'utilities', typical: 2000 },
  { key: 'mobile', label: 'Mobile & internet', icon: '📶', category: 'mobile', typical: 1200 },
  { key: 'transport', label: 'Fuel & transport', icon: '⛽', category: 'fuel', typical: 4000 },
  { key: 'family', label: 'Support to parents', icon: '👪', category: 'family', typical: 5000 },
  { key: 'medical', label: 'Regular medicines', icon: '💊', category: 'medical', typical: 1500 },
  { key: 'subscriptions', label: 'OTT & apps', icon: '🔁', category: 'subscriptions', typical: 800 },
];

export interface GoalDraft {
  id?: string;
  kind: GoalKind;
  name: string;
  targetToday: number;
  years: number;
  inflationPct: number;
}

export interface RiskQuestion {
  q: string;
  options: { label: string; icon: string; score: number }[];
}

export const RISK_QUIZ: RiskQuestion[] = [
  { q: 'Your investments fall 20% in a bad year. You…', options: [{ label: 'Sell to stop the loss', icon: '😰', score: 0 }, { label: 'Wait it out', icon: '😐', score: 2 }, { label: 'Invest more while cheap', icon: '😎', score: 4 }] },
  { q: 'When will you need most of this money?', options: [{ label: 'Within 3 years', icon: '⏱️', score: 0 }, { label: '3–7 years', icon: '📅', score: 2 }, { label: '7+ years', icon: '🌳', score: 4 }] },
  { q: 'How steady is your income?', options: [{ label: 'Irregular', icon: '🌊', score: 0 }, { label: 'Mostly steady', icon: '🙂', score: 2 }, { label: 'Very stable', icon: '🏛️', score: 4 }] },
  { q: 'Which would you pick?', options: [{ label: 'Sure 7%', icon: '🔒', score: 0 }, { label: '4–14%, avg 10%', icon: '⚖️', score: 2 }, { label: '−10–30%, avg 13%', icon: '🚀', score: 4 }] },
  { q: 'Your experience with stocks / mutual funds', options: [{ label: 'None yet', icon: '🌱', score: 0 }, { label: 'A few years of SIPs', icon: '📈', score: 2 }, { label: 'Seen a crash, stayed invested', icon: '🧠', score: 4 }] },
];

export interface OnboardingDraft {
  name: string;
  age: number;
  cityTier: Profile['cityTier'];
  maritalStatus: Profile['maritalStatus'];
  kids: number[];
  dependentParents: number;
  employment: Profile['employment'];
  jobStability: Profile['jobStability'];
  monthlyTakeHome: number;
  otherMonthlyIncome: number;
  spouseIncome: number;
  annualGross: number;
  taxRegime: Profile['taxRegime'];
  fixedCosts: Record<string, number>;
  holdings: HoldingDraft[];
  liabilities: LiabilityDraft[];
  term: { has: boolean; cover: number; premium: number; id?: string };
  health: { has: boolean; cover: number; premium: number; family: boolean; id?: string };
  emergencySavings: number;
  emergencyHoldingId?: string;
  goals: GoalDraft[];
  riskAnswers: (number | null)[];
  allocationOverride?: Record<AssetClass, number> | null;
  syncChoice: 'none' | 'webdav' | 'gdrive' | 'onedrive';
  /** ids that existed when the wizard opened (resume mode) — removed ones get deleted on commit */
  origIds?: { holdings: string[]; liabilities: string[]; goals: string[] };
}

export function emptyDraft(): OnboardingDraft {
  return {
    name: '',
    age: 30,
    cityTier: 'metro',
    maritalStatus: 'single',
    kids: [],
    dependentParents: 0,
    employment: 'salaried',
    jobStability: 'stable',
    monthlyTakeHome: 50000,
    otherMonthlyIncome: 0,
    spouseIncome: 0,
    annualGross: 0,
    taxRegime: 'new',
    fixedCosts: {},
    holdings: [],
    liabilities: [],
    term: { has: false, cover: 0, premium: 0 },
    health: { has: false, cover: 0, premium: 0, family: true },
    emergencySavings: 0,
    goals: [],
    riskAnswers: RISK_QUIZ.map(() => null),
    allocationOverride: null,
    syncChoice: 'none',
  };
}

export function riskFromAnswers(answers: (number | null)[]): { score: number; profile: RiskProfile } {
  const answered = answers.filter((a): a is number => a !== null);
  if (!answered.length) return { score: 50, profile: 'moderate' };
  const score = Math.round((answered.reduce((s, a) => s + a, 0) / (answered.length * 4)) * 100);
  return { score, profile: score < 35 ? 'conservative' : score < 70 ? 'moderate' : 'aggressive' };
}

export function draftTarget(d: OnboardingDraft): Record<AssetClass, number> {
  return d.allocationOverride ?? targetAllocation(d.age, riskFromAnswers(d.riskAnswers).profile);
}

/** Total monthly household income used for budget tiers. */
export function draftIncome(d: OnboardingDraft) {
  return d.monthlyTakeHome + d.otherMonthlyIncome + d.spouseIncome;
}

/** % of income already committed to fixed costs + EMIs. */
export function draftCommitted(d: OnboardingDraft) {
  const fixed = Object.values(d.fixedCosts).reduce((s, v) => s + (v || 0), 0);
  const emi = d.liabilities.reduce((s, l) => s + (l.emi || 0), 0);
  return { fixed, emi, total: fixed + emi };
}

export interface CommitPlan {
  profile: Profile;
  holdings: HoldingDraft[];
  liabilities: LiabilityDraft[];
  insurance: InsuranceDraft[];
  goals: (Omit<Goal, 'id' | 'updatedAt'> & { id?: string })[];
  budgets: { category: string; monthlyLimit: number }[];
  remove: { holdings: string[]; liabilities: string[]; goals: string[] };
}

export function draftToCommit(d: OnboardingDraft, now = new Date()): CommitPlan {
  const risk = riskFromAnswers(d.riskAnswers);
  const income = draftIncome(d);
  const fixedByCategory: Record<string, number> = {};
  for (const fc of FIXED_COSTS) {
    const v = d.fixedCosts[fc.key];
    if (v > 0) fixedByCategory[fc.category] = (fixedByCategory[fc.category] ?? 0) + v;
  }
  const profile: Profile = {
    name: d.name.trim(),
    age: d.age,
    cityTier: d.cityTier,
    maritalStatus: d.maritalStatus,
    kids: d.kids,
    dependentParents: d.dependentParents,
    employment: d.employment,
    jobStability: d.employment === 'freelancer' || d.employment === 'business' ? (d.jobStability === 'stable' ? 'average' : d.jobStability) : d.jobStability,
    monthlyTakeHome: d.monthlyTakeHome,
    otherMonthlyIncome: d.otherMonthlyIncome,
    spouseIncome: d.spouseIncome,
    annualGross: d.annualGross || Math.round(d.monthlyTakeHome * 12 * 1.15),
    taxRegime: d.taxRegime,
    riskProfile: risk.profile,
    riskScore: risk.score,
    targetAllocation: draftTarget(d),
    budgetSplit: tierSplit(income),
    fixedCosts: d.fixedCosts,
    emergencyMonthsTarget: d.kids.length || d.dependentParents || (d.spouseIncome === 0 && d.maritalStatus === 'married') ? 8 : 6,
  };
  if (d.jobStability === 'unstable' || d.employment === 'freelancer' || d.employment === 'business') profile.emergencyMonthsTarget = 12;

  const holdings = [...d.holdings.filter((h) => h.investedAmount > 0 || h.currentValue > 0 || Object.keys(h.meta).some((k) => (h.meta as Record<string, unknown>)[k]))];
  if (d.emergencySavings > 0) {
    holdings.push({ id: d.emergencyHoldingId, type: 'bank_cash', name: 'Emergency savings', investedAmount: d.emergencySavings, currentValue: d.emergencySavings, meta: {}, isEmergency: true });
  }

  const insurance: InsuranceDraft[] = [];
  if (d.term.has && d.term.cover > 0) insurance.push({ id: d.term.id, kind: 'term', cover: d.term.cover, premium: d.term.premium, premiumFrequency: 'yearly' });
  if (d.health.has && d.health.cover > 0) insurance.push({ id: d.health.id, kind: 'health', cover: d.health.cover, premium: d.health.premium, premiumFrequency: 'yearly', coversFamily: d.health.family });

  const goals = d.goals
    .filter((g) => g.targetToday > 0)
    .map((g) => ({ id: g.id, kind: g.kind, name: g.name, targetToday: g.targetToday, targetYear: now.getFullYear() + Math.max(0, g.years), inflationPct: g.inflationPct, linkedHoldingIds: [], priority: (g.years <= 3 ? 'high' : 'medium') as Goal['priority'] }));

  const liabilities = d.liabilities.filter((l) => l.outstanding > 0 || l.emi > 0);
  const keep = (list: { id?: string }[]) => new Set(list.map((x) => x.id).filter(Boolean) as string[]);
  const kh = keep(holdings);
  const kl = keep(liabilities);
  const kg = keep(goals);
  return {
    profile,
    holdings,
    liabilities,
    insurance,
    goals,
    budgets: Object.entries(fixedByCategory).map(([category, monthlyLimit]) => ({ category, monthlyLimit })),
    remove: {
      holdings: (d.origIds?.holdings ?? []).filter((id) => !kh.has(id)),
      liabilities: (d.origIds?.liabilities ?? []).filter((id) => !kl.has(id)),
      goals: (d.origIds?.goals ?? []).filter((id) => !kg.has(id)),
    },
  };
}

/** How complete is the profile? Drives the dashboard nudge. */
export function completeness(p: Profile, counts: { holdings: number; insurance: number; goals: number }): { pct: number; missing: string[] } {
  const checks: [boolean, string][] = [
    [!!p.name, 'name'],
    [p.monthlyTakeHome > 0, 'income'],
    [Object.keys(p.fixedCosts).length > 0, 'monthly costs'],
    [counts.holdings > 0, 'savings'],
    [counts.insurance > 0, 'insurance'],
    [counts.goals > 0, 'goals'],
    [p.riskScore !== 50 || p.riskProfile !== 'moderate', 'risk profile'],
  ];
  const done = checks.filter((c) => c[0]).length;
  return { pct: Math.round((done / checks.length) * 100), missing: checks.filter((c) => !c[0]).map((c) => c[1]) };
}
