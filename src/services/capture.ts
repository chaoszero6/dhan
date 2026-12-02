/** Turns captured SMS / notifications into pending expenses (review inbox). */
import { CATEGORY_MAP } from '@/engine/budget';
import { isBankSender, isDuplicate, parseMessage, type ParsedTxn, type RawMessage } from '@/engine/spendParse/parse';
import type { Expense } from '@/engine/types';
import { spendCapture } from '@/native/spendCapture';
import { live, useApp } from '@/store';
import { classify, llmExtract } from './classifier';

export interface CaptureStats {
  read: number;
  added: number;
  duplicates: number;
  skipped: number;
  accounts: string[];
}

function linkToPortfolio(t: ParsedTxn): Partial<Expense> {
  const s = useApp.getState();
  const near = (a?: number) => !!a && Math.abs(a - t.amount) <= Math.max(1, a * 0.005);
  const h = live(s.holdings).find((x) => near(x.meta.monthlyAmount));
  if (h) {
    const cat = h.type.startsWith('chit') ? 'chit' : h.type === 'gold_scheme' ? 'gold_scheme' : 'investment';
    return { linkedHoldingId: h.id, category: cat, bucket: 'save' };
  }
  const l = live(s.liabilities).find((x) => near(x.emi));
  if (l) return { linkedLiabilityId: l.id, category: 'emi', bucket: 'need' };
  return {};
}

export async function processMessages(msgs: RawMessage[]): Promise<CaptureStats> {
  const s = useApp.getState();
  const stats: CaptureStats = { read: msgs.length, added: 0, duplicates: 0, skipped: 0, accounts: [] };
  const existing = live(s.expenses).filter((e) => e.source === 'sms' || e.source === 'notification');
  const fresh: Expense[] = [];
  const accounts = new Set<string>();
  const rules = live(s.merchantRules);
  for (const m of msgs) {
    if (m.source === 'sms' && !isBankSender(m.sender)) {
      stats.skipped++;
      continue;
    }
    let outcome = parseMessage(m);
    if (!outcome.ok && outcome.reason === 'not_financial' && s.settings.smartParsing) {
      const ai = await llmExtract(m.body);
      if (ai) outcome = { ok: true, txn: { amount: ai.amount, direction: ai.type, merchant: ai.merchant, confidence: 0.6, date: new Date(m.timestamp).toISOString() } };
    }
    if (!outcome.ok) {
      stats.skipped++;
      continue;
    }
    const t = outcome.txn;
    if (t.account) accounts.add(t.account);
    if (t.direction === 'credit') {
      // salary-like credits become income
      if (/salary|sal\b|payroll/i.test(m.body) && !s.incomes.some((i) => i.note === `ref:${t.refId ?? m.timestamp}`)) {
        await s.upsert('incomes', { date: t.date ?? new Date(m.timestamp).toISOString(), amount: t.amount, source: 'salary', note: `ref:${t.refId ?? m.timestamp}`, auto: true });
      }
      stats.skipped++;
      continue;
    }
    const all = [...existing, ...fresh];
    if (all.some((e) => isDuplicate({ amount: e.amount, direction: 'debit', refId: e.refId, date: e.date }, { amount: t.amount, direction: 'debit', refId: t.refId, date: t.date }))) {
      stats.duplicates++;
      continue;
    }
    const guess = await classify(`${t.merchant ?? ''} ${m.body}`, rules, { mode: t.mode, direction: t.direction });
    const link = linkToPortfolio(t);
    const category = link.category ?? guess.category;
    const confidence = Math.min(t.confidence, guess.confidence + 0.1);
    fresh.push({
      id: '',
      updatedAt: 0,
      date: t.date ?? new Date(m.timestamp).toISOString(),
      amount: t.amount,
      category,
      bucket: link.bucket ?? CATEGORY_MAP[category]?.bucket ?? guess.bucket,
      merchant: t.merchant,
      mode: t.mode === 'auto_debit' ? 'auto_debit' : t.mode,
      account: t.account,
      source: m.source,
      refId: t.refId,
      confidence,
      isTransfer: t.isTransfer,
      status: s.settings.autoConfirmHighConfidence && confidence >= 0.85 ? 'confirmed' : 'pending',
      ...link,
    });
  }
  await s.upsertMany(
    'expenses',
    fresh.map(({ id: _id, updatedAt: _u, ...rest }) => rest),
  );
  stats.added = fresh.length;
  stats.accounts = [...accounts];
  return stats;
}

export async function drainCaptureQueue(): Promise<CaptureStats | null> {
  const native = spendCapture();
  const st = useApp.getState().settings;
  if (!native || (!st.captureSms && !st.captureNotifications)) return null;
  const msgs = await native.drainQueue();
  if (!msgs.length) return null;
  return processMessages(msgs);
}

export async function backfillSms(months = 3): Promise<CaptureStats | null> {
  const native = spendCapture();
  if (!native) return null;
  const since = Date.now() - months * 31 * 864e5;
  const msgs = await native.readSmsInbox(since, 5000);
  return processMessages(msgs);
}
