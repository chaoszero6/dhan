/** Domain model shared by the engine, the store and the UI. Every record is sync-mergeable. */

export interface BaseRecord {
  id: string;
  updatedAt: number;
  deletedAt?: number | null;
}

export type AssetClass = 'equity' | 'debt' | 'gold' | 'realEstate' | 'cash' | 'alternatives';

export type HoldingType =
  | 'bank_cash'
  | 'fd'
  | 'rd'
  | 'sip'
  | 'mf_lumpsum'
  | 'stock'
  | 'gold_scheme'
  | 'gold_physical'
  | 'sgb'
  | 'gold_etf'
  | 'digital_gold'
  | 'nps'
  | 'epf'
  | 'ppf'
  | 'ssy'
  | 'po_scheme'
  | 'chit_registered'
  | 'chit_private'
  | 'lent_out'
  | 'real_estate'
  | 'crypto'
  | 'other';

export interface Holding extends BaseRecord {
  type: HoldingType;
  name: string;
  institution?: string;
  investedAmount: number;
  currentValue: number;
  startDate?: string;
  maturityDate?: string;
  /** Reserved for emergency fund (counts toward emergency coverage) */
  isEmergency?: boolean;
  goalId?: string;
  meta: HoldingMeta;
}

export interface HoldingMeta {
  // SIP / MF
  monthlyAmount?: number;
  sipDay?: number;
  stepUpPct?: number;
  fundCategory?: 'index' | 'largecap' | 'flexi' | 'midsmall' | 'elss' | 'hybrid' | 'debt' | 'liquid' | 'gold' | 'international';
  expectedReturnPct?: number;
  // Stocks
  symbol?: string;
  qty?: number;
  avgPrice?: number;
  ltp?: number;
  // Gold
  grams?: number;
  purity?: '24K' | '22K' | '18K';
  installmentsTotal?: number;
  installmentsPaid?: number;
  bonusInstallments?: number;
  // NPS
  npsEquityPct?: number;
  tier?: 'I' | 'II';
  // Chit
  chitValue?: number;
  members?: number;
  monthsPaid?: number;
  prized?: boolean;
  prizeAmount?: number;
  dividendsReceived?: number;
  commissionPct?: number;
  // Rates & deposits
  ratePct?: number;
  // Lent out
  borrowerName?: string;
  dueDate?: string;
  // Real estate
  rentalIncome?: number;
  isPrimaryResidence?: boolean;
  notes?: string;
}

export type LiabilityType = 'home' | 'car' | 'personal' | 'gold' | 'education' | 'credit_card' | 'two_wheeler' | 'borrowed' | 'other';

export interface Liability extends BaseRecord {
  type: LiabilityType;
  name: string;
  lender?: string;
  principal: number;
  outstanding: number;
  ratePct: number;
  emi: number;
  monthsLeft: number;
  emiDay?: number;
  startDate?: string;
}

export interface Insurance extends BaseRecord {
  kind: 'term' | 'health' | 'life_endowment' | 'ulip' | 'vehicle' | 'home' | 'other';
  insurer?: string;
  cover: number;
  premium: number;
  premiumFrequency: 'monthly' | 'quarterly' | 'yearly';
  renewalDate?: string;
  coversFamily?: boolean;
}

export type Bucket = 'need' | 'want' | 'save';

export type ExpenseSource = 'manual' | 'sms' | 'notification' | 'csv' | 'recurring';

export interface Expense extends BaseRecord {
  date: string; // ISO
  amount: number;
  category: string;
  bucket: Bucket;
  merchant?: string;
  note?: string;
  mode?: 'upi' | 'card' | 'cash' | 'netbanking' | 'auto_debit' | 'other';
  account?: string;
  source: ExpenseSource;
  /** for auto-captured items awaiting confirmation */
  status?: 'confirmed' | 'pending' | 'ignored';
  refId?: string;
  confidence?: number;
  /** links a debit to a holding (SIP) or liability (EMI) so it is not counted as spending */
  linkedHoldingId?: string;
  linkedLiabilityId?: string;
  isTransfer?: boolean;
}

export interface Income extends BaseRecord {
  date: string;
  amount: number;
  source: 'salary' | 'business' | 'rent' | 'interest' | 'dividend' | 'freelance' | 'other';
  note?: string;
  auto?: boolean;
}

export interface Budget extends BaseRecord {
  category: string;
  monthlyLimit: number;
}

export interface Recurring extends BaseRecord {
  name: string;
  amount: number;
  category: string;
  bucket: Bucket;
  dayOfMonth: number;
  kind: 'expense' | 'income';
  active: boolean;
}

export type GoalKind = 'house' | 'car' | 'education' | 'marriage' | 'retirement' | 'travel' | 'emergency' | 'other';

export interface Goal extends BaseRecord {
  kind: GoalKind;
  name: string;
  /** today's cost */
  targetToday: number;
  targetYear: number;
  inflationPct: number;
  linkedHoldingIds: string[];
  priority: 'high' | 'medium' | 'low';
}

export interface MerchantRule extends BaseRecord {
  pattern: string; // lower-case merchant key
  category: string;
  bucket: Bucket;
}

export type RiskProfile = 'conservative' | 'moderate' | 'aggressive';

export interface Profile {
  name: string;
  age: number;
  cityTier: 'metro' | 'tier2' | 'tier3';
  maritalStatus: 'single' | 'married';
  kids: number[]; // ages
  dependentParents: number;
  employment: 'salaried' | 'business' | 'freelancer' | 'homemaker' | 'retired' | 'student';
  jobStability: 'stable' | 'average' | 'unstable';
  monthlyTakeHome: number;
  otherMonthlyIncome: number;
  spouseIncome: number;
  annualGross: number;
  taxRegime: 'new' | 'old';
  riskProfile: RiskProfile;
  riskScore: number;
  targetAllocation: Record<AssetClass, number>;
  budgetSplit: { need: number; want: number; save: number };
  fixedCosts: Record<string, number>;
  emergencyMonthsTarget: number;
}

export interface VaultItem extends BaseRecord {
  template: string;
  title: string;
  /** base64 of nonce+ciphertext of JSON { fields: Record<string,string>, attachments: string[] } */
  payload: string;
  expiry?: string;
}

export interface AppSettings {
  onboarded: boolean;
  onboardingStep: number;
  appLock: boolean;
  biometric: boolean;
  theme: 'system' | 'light' | 'dark';
  shortAmounts: boolean;
  captureSms: boolean;
  captureNotifications: boolean;
  smartParsing: boolean;
  autoConfirmHighConfidence: boolean;
  syncProvider: 'none' | 'webdav' | 'gdrive' | 'onedrive';
  lastSyncAt?: number;
  reduceMotion?: boolean;
  reminders: boolean;
  dailyNudge: boolean;
  /** Where to download the optional Gemma .litertlm model from (self-hosted or Hugging Face). */
  gemmaUrl?: string;
}

export interface Snapshot extends BaseRecord {
  month: string; // YYYY-MM
  netWorth: number;
  assets: number;
  liabilities: number;
}
