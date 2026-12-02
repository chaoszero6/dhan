import { monthKey } from '@/engine/budget';
import { useApp } from '@/store';

/** Keep one net-worth snapshot per month (latest value wins) for the trend line. */
export async function recordSnapshot(assets: number, liabilities: number) {
  const s = useApp.getState();
  const month = monthKey(new Date());
  const existing = s.snapshots.find((x) => x.month === month && !x.deletedAt);
  const netWorth = assets - liabilities;
  if (existing && Math.abs(existing.netWorth - netWorth) < 1) return;
  await s.upsert('snapshots', { id: existing?.id ?? `snap-${month}`, month, netWorth, assets, liabilities });
}
