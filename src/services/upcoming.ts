import type { Holding, Insurance, Liability, VaultItem } from '@/engine/types';

export interface Upcoming {
  id: string;
  date: Date;
  title: string;
  amount?: number;
  icon: string;
  kind: 'sip' | 'emi' | 'chit' | 'gold' | 'insurance' | 'document' | 'maturity';
}

function nextDay(day: number, from: Date): Date {
  const d = new Date(from.getFullYear(), from.getMonth(), Math.min(day, 28));
  if (d < new Date(from.getFullYear(), from.getMonth(), from.getDate())) d.setMonth(d.getMonth() + 1);
  return d;
}

export function upcomingItems(h: Holding[], l: Liability[], ins: Insurance[], vault: VaultItem[], from = new Date(), days = 45): Upcoming[] {
  const out: Upcoming[] = [];
  const horizon = new Date(from.getTime() + days * 864e5);
  for (const x of h) {
    const day = x.meta.sipDay;
    if (day && x.meta.monthlyAmount) {
      const kind = x.type === 'sip' ? 'sip' : x.type.startsWith('chit') ? 'chit' : x.type === 'gold_scheme' ? 'gold' : 'sip';
      const icon = kind === 'chit' ? '🤝' : kind === 'gold' ? '🪙' : '📈';
      out.push({ id: `h${x.id}`, date: nextDay(day, from), title: x.name, amount: x.meta.monthlyAmount, icon, kind });
    }
    if (x.maturityDate) {
      const m = new Date(x.maturityDate);
      if (m >= from && m <= horizon) out.push({ id: `m${x.id}`, date: m, title: `${x.name} matures`, amount: x.currentValue, icon: '🎉', kind: 'maturity' });
    }
  }
  for (const x of l) if (x.emiDay && x.emi && x.outstanding > 0) out.push({ id: `l${x.id}`, date: nextDay(x.emiDay, from), title: `${x.name} EMI`, amount: x.emi, icon: '🏦', kind: 'emi' });
  for (const x of ins) {
    if (!x.renewalDate) continue;
    const d = new Date(x.renewalDate);
    if (d >= from && d <= horizon) out.push({ id: `i${x.id}`, date: d, title: `${x.insurer ?? x.kind} renewal`, amount: x.premium, icon: '🛡️', kind: 'insurance' });
  }
  for (const v of vault) {
    if (!v.expiry) continue;
    const d = new Date(v.expiry);
    if (d >= from && d <= new Date(from.getTime() + 90 * 864e5)) out.push({ id: `v${v.id}`, date: d, title: `${v.title} expires`, icon: '🪪', kind: 'document' });
  }
  return out.filter((u) => u.date <= horizon || u.kind === 'document').sort((a, b) => a.date.getTime() - b.date.getTime());
}
