/** Materialises active recurring rules (rent, SIP, subscriptions, salary) for the current month once the day has passed. */
import { CATEGORY_MAP } from '@/engine/budget';
import { live, useApp } from '@/store';

export async function runRecurring(now = new Date()) {
  const s = useApp.getState();
  const rules = live(s.recurring).filter((r) => r.active);
  if (!rules.length) return 0;
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  let created = 0;
  for (const r of rules) {
    if (now.getDate() < r.dayOfMonth) continue;
    const refId = `rec:${r.id}:${ym}`;
    const exists = r.kind === 'expense' ? s.expenses.some((e) => e.refId === refId) : s.incomes.some((i) => i.note === refId);
    if (exists) continue;
    const date = new Date(now.getFullYear(), now.getMonth(), r.dayOfMonth, 9).toISOString();
    if (r.kind === 'expense') {
      await s.upsert('expenses', { date, amount: r.amount, category: r.category, bucket: r.bucket ?? CATEGORY_MAP[r.category]?.bucket ?? 'need', merchant: r.name, source: 'recurring', status: 'confirmed', refId });
    } else {
      await s.upsert('incomes', { date, amount: r.amount, source: 'salary', note: refId, auto: true });
    }
    created++;
  }
  return created;
}
