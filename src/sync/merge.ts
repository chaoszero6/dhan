/** Last-write-wins merge per record id; tombstones (deletedAt) win if newer. */
import type { BaseRecord } from '../engine/types';

export type Collections = Record<string, BaseRecord[]>;

export interface MergeStats {
  added: number;
  updated: number;
  deleted: number;
}

export function mergeRecords<T extends BaseRecord>(local: T[], remote: T[]): { merged: T[]; stats: MergeStats } {
  const map = new Map<string, T>();
  for (const r of local) map.set(r.id, r);
  const stats: MergeStats = { added: 0, updated: 0, deleted: 0 };
  for (const r of remote) {
    const cur = map.get(r.id);
    const rTime = Math.max(r.updatedAt ?? 0, r.deletedAt ?? 0);
    if (!cur) {
      map.set(r.id, r);
      if (r.deletedAt) stats.deleted++;
      else stats.added++;
      continue;
    }
    const cTime = Math.max(cur.updatedAt ?? 0, cur.deletedAt ?? 0);
    if (rTime > cTime) {
      map.set(r.id, r);
      if (r.deletedAt && !cur.deletedAt) stats.deleted++;
      else stats.updated++;
    }
  }
  return { merged: [...map.values()], stats };
}

export function mergeAll(local: Collections, remote: Collections): { merged: Collections; stats: MergeStats } {
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  const merged: Collections = {};
  const total: MergeStats = { added: 0, updated: 0, deleted: 0 };
  for (const k of keys) {
    const { merged: m, stats } = mergeRecords(local[k] ?? [], remote[k] ?? []);
    merged[k] = m;
    total.added += stats.added;
    total.updated += stats.updated;
    total.deleted += stats.deleted;
  }
  return { merged, stats: total };
}

/** Drop tombstones older than `days` (both sides have had time to see them). */
export function compact<T extends BaseRecord>(list: T[], days = 90, now = Date.now()): T[] {
  return list.filter((r) => !r.deletedAt || now - r.deletedAt < days * 864e5);
}
