/** App state: everything is small enough to keep in memory; writes go through to SQLite. */
import { create } from 'zustand';

import { targetAllocation } from '@/engine/allocation';
import { tierSplit } from '@/engine/budget';
import { DEFAULT_RATES, type RateTable } from '@/engine/rates';
import type {
  AppSettings,
  BaseRecord,
  Budget,
  Expense,
  Goal,
  Holding,
  Income,
  Insurance,
  Liability,
  MerchantRule,
  Profile,
  Recurring,
  Snapshot,
  VaultItem,
} from '@/engine/types';
import { getKV, loadCollection, putRecords, setKV, wipeAll } from '@/db/storage';

export const COLLECTIONS = ['holdings', 'liabilities', 'insurance', 'expenses', 'incomes', 'budgets', 'goals', 'recurring', 'merchantRules', 'vaultItems', 'snapshots'] as const;
export type CollectionName = (typeof COLLECTIONS)[number];

export interface CollectionTypes {
  holdings: Holding;
  liabilities: Liability;
  insurance: Insurance;
  expenses: Expense;
  incomes: Income;
  budgets: Budget;
  goals: Goal;
  recurring: Recurring;
  merchantRules: MerchantRule;
  vaultItems: VaultItem;
  snapshots: Snapshot;
}

export const DEFAULT_PROFILE: Profile = {
  name: '',
  age: 30,
  cityTier: 'metro',
  maritalStatus: 'single',
  kids: [],
  dependentParents: 0,
  employment: 'salaried',
  jobStability: 'stable',
  monthlyTakeHome: 0,
  otherMonthlyIncome: 0,
  spouseIncome: 0,
  annualGross: 0,
  taxRegime: 'new',
  riskProfile: 'moderate',
  riskScore: 50,
  targetAllocation: targetAllocation(30, 'moderate'),
  budgetSplit: tierSplit(50000),
  fixedCosts: {},
  emergencyMonthsTarget: 6,
};

export const DEFAULT_SETTINGS: AppSettings = {
  onboarded: false,
  onboardingStep: 0,
  appLock: false,
  biometric: false,
  theme: 'system',
  shortAmounts: false,
  captureSms: false,
  captureNotifications: false,
  smartParsing: false,
  autoConfirmHighConfidence: false,
  syncProvider: 'none',
  reminders: true,
  dailyNudge: false,
};

type Data = { [K in CollectionName]: CollectionTypes[K][] };

interface AppState extends Data {
  loaded: boolean;
  profile: Profile;
  settings: AppSettings;
  rates: RateTable;
  locked: boolean;
  load: () => Promise<void>;
  upsert: <K extends CollectionName>(c: K, record: Omit<CollectionTypes[K], 'id' | 'updatedAt'> & Partial<BaseRecord>) => Promise<CollectionTypes[K]>;
  upsertMany: <K extends CollectionName>(c: K, records: (Omit<CollectionTypes[K], 'id' | 'updatedAt'> & Partial<BaseRecord>)[]) => Promise<void>;
  remove: (c: CollectionName, id: string) => Promise<void>;
  setProfile: (p: Partial<Profile>) => Promise<void>;
  setSettings: (s: Partial<AppSettings>) => Promise<void>;
  setRates: (r: Partial<RateTable>) => Promise<void>;
  replaceAll: (data: Partial<Data>) => Promise<void>;
  setLocked: (v: boolean) => void;
  resetAll: () => Promise<void>;
}

export function uid(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const emptyData = (): Data => Object.fromEntries(COLLECTIONS.map((c) => [c, []])) as unknown as Data;

export const useApp = create<AppState>((set, get) => ({
  ...emptyData(),
  loaded: false,
  profile: DEFAULT_PROFILE,
  settings: DEFAULT_SETTINGS,
  rates: DEFAULT_RATES,
  locked: false,

  load: async () => {
    const entries = await Promise.all(COLLECTIONS.map(async (c) => [c, await loadCollection(c)] as const));
    const profile = (await getKV<Profile>('profile')) ?? DEFAULT_PROFILE;
    const settings = { ...DEFAULT_SETTINGS, ...((await getKV<AppSettings>('settings')) ?? {}) };
    const rates = { ...DEFAULT_RATES, ...((await getKV<RateTable>('rates')) ?? {}) };
    set({ ...(Object.fromEntries(entries) as unknown as Data), profile: { ...DEFAULT_PROFILE, ...profile }, settings, rates, loaded: true, locked: settings.appLock });
  },

  upsert: async (c, record) => {
    const full = { ...record, id: record.id ?? uid(), updatedAt: Date.now() } as unknown as CollectionTypes[typeof c];
    const list = get()[c] as BaseRecord[];
    const idx = list.findIndex((x) => x.id === full.id);
    const next = idx >= 0 ? [...list.slice(0, idx), full, ...list.slice(idx + 1)] : [...list, full];
    set({ [c]: next } as unknown as Partial<AppState>);
    await putRecords(c, [full]);
    return full;
  },

  upsertMany: async (c, records) => {
    if (!records.length) return;
    const now = Date.now();
    const fulls = records.map((r, i) => ({ ...r, id: r.id ?? uid(), updatedAt: now + i })) as BaseRecord[];
    const map = new Map((get()[c] as BaseRecord[]).map((x) => [x.id, x]));
    for (const f of fulls) map.set(f.id, f);
    set({ [c]: [...map.values()] } as unknown as Partial<AppState>);
    await putRecords(c, fulls);
  },

  remove: async (c, id) => {
    const list = get()[c] as BaseRecord[];
    const cur = list.find((x) => x.id === id);
    if (!cur) return;
    const now = Date.now();
    const tomb = { ...cur, deletedAt: now, updatedAt: now };
    set({ [c]: list.map((x) => (x.id === id ? tomb : x)) } as unknown as Partial<AppState>);
    await putRecords(c, [tomb]);
  },

  setProfile: async (p) => {
    const profile = { ...get().profile, ...p };
    set({ profile });
    await setKV('profile', profile);
    await setKV('profileAt', Date.now());
  },

  setSettings: async (s) => {
    const settings = { ...get().settings, ...s };
    set({ settings });
    await setKV('settings', settings);
  },

  setRates: async (r) => {
    const rates = { ...get().rates, ...r };
    set({ rates });
    await setKV('rates', rates);
  },

  replaceAll: async (data) => {
    for (const c of COLLECTIONS) {
      const list = data[c];
      if (!list) continue;
      set({ [c]: list } as unknown as Partial<AppState>);
      await putRecords(c, list as BaseRecord[]);
    }
  },

  setLocked: (v) => set({ locked: v }),

  resetAll: async () => {
    await wipeAll();
    set({ ...emptyData(), profile: DEFAULT_PROFILE, settings: DEFAULT_SETTINGS, rates: DEFAULT_RATES, locked: false });
  },
}));

/** Non-deleted records of a collection. */
export function useLive<K extends CollectionName>(c: K): CollectionTypes[K][] {
  const list = useApp((s) => s[c]) as CollectionTypes[K][];
  return memoLive(list);
}

const liveCache = new WeakMap<object, unknown[]>();
function memoLive<T extends BaseRecord>(list: T[]): T[] {
  let cached = liveCache.get(list) as T[] | undefined;
  if (!cached) {
    cached = list.filter((x) => !x.deletedAt);
    liveCache.set(list, cached);
  }
  return cached;
}

export function live<T extends BaseRecord>(list: T[]): T[] {
  return memoLive(list);
}
