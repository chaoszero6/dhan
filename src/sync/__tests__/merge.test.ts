import { compact, mergeAll, mergeRecords } from '../merge';

const r = (id: string, updatedAt: number, extra: Record<string, unknown> = {}) => ({ id, updatedAt, ...extra });

describe('sync merge (two devices)', () => {
  it('newer edit wins, both-sides additions kept', () => {
    const phone = [r('a', 10, { v: 'phone' }), r('b', 5)];
    const tablet = [r('a', 20, { v: 'tablet' }), r('c', 7)];
    const { merged, stats } = mergeRecords(phone, tablet);
    expect(merged.find((x) => x.id === 'a')!.v).toBe('tablet');
    expect(merged.map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
    expect(stats).toEqual({ added: 1, updated: 1, deleted: 0 });
  });
  it('newer delete wins; older delete loses to newer edit', () => {
    const { merged } = mergeRecords([r('a', 10)], [r('a', 5, { deletedAt: 15 })]);
    expect(merged[0].deletedAt).toBe(15);
    const { merged: m2 } = mergeRecords([r('a', 30)], [r('a', 5, { deletedAt: 15 })]);
    expect(m2[0].deletedAt).toBeUndefined();
  });
  it('merge is commutative for final state', () => {
    const A = { holdings: [r('x', 3, { v: 1 }), r('y', 9)], expenses: [r('e1', 1)] };
    const B = { holdings: [r('x', 4, { v: 2 })], goals: [r('g', 2)] };
    const ab = mergeAll(A, B).merged;
    const ba = mergeAll(B, A).merged;
    const norm = (c: Record<string, { id: string }[]>) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, [...v].sort((p, q) => p.id.localeCompare(q.id))]));
    expect(norm(ab)).toEqual(norm(ba));
  });
  it('compacts old tombstones', () => {
    const now = 1000 * 864e5;
    expect(compact([r('a', 1, { deletedAt: now - 100 * 864e5 }), r('b', 1, { deletedAt: now - 10 * 864e5 }), r('c', 1)], 90, now).map((x) => x.id)).toEqual(['b', 'c']);
  });
});
