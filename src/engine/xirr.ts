/** IRR / XIRR solvers. Outflows negative, inflows positive. */

export interface DatedFlow {
  date: Date | string | number;
  amount: number;
}

function npvPeriodic(rate: number, flows: number[]): number {
  let v = 0;
  for (let t = 0; t < flows.length; t++) v += flows[t] / Math.pow(1 + rate, t);
  return v;
}

function solve(f: (r: number) => number, lo = -0.9999, hi = 10): number | null {
  let flo = f(lo);
  let fhi = f(hi);
  if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return null;
  if (flo * fhi > 0) {
    // try expanding
    for (const h of [50, 100, 1000]) {
      fhi = f(h);
      if (flo * fhi <= 0) {
        hi = h;
        break;
      }
    }
    if (flo * fhi > 0) return null;
  }
  for (let i = 0; i < 300; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.abs(fm) < 1e-9 || hi - lo < 1e-12) return mid;
    if (flo * fm < 0) {
      hi = mid;
      fhi = fm;
    } else {
      lo = mid;
      flo = fm;
    }
  }
  return (lo + hi) / 2;
}

/** Periodic IRR (per period). Returns null if no sign change. */
export function irr(flows: number[]): number | null {
  if (!flows.some((x) => x > 0) || !flows.some((x) => x < 0)) return null;
  return solve((r) => npvPeriodic(r, flows), -0.9999, 1);
}

/** Monthly flows → annualised % */
export function irrMonthlyAnnualPct(flows: number[]): number | null {
  const m = irr(flows);
  if (m === null) return null;
  return (Math.pow(1 + m, 12) - 1) * 100;
}

/** XIRR on dated cash flows, annualised %, Actual/365. */
export function xirr(flows: DatedFlow[]): number | null {
  if (flows.length < 2) return null;
  const pts = flows.map((f) => ({ t: new Date(f.date).getTime(), a: f.amount })).sort((a, b) => a.t - b.t);
  if (!pts.some((p) => p.a > 0) || !pts.some((p) => p.a < 0)) return null;
  const t0 = pts[0].t;
  const f = (r: number) => pts.reduce((s, p) => s + p.a / Math.pow(1 + r, (p.t - t0) / (365 * 864e5)), 0);
  const r = solve(f, -0.9999, 10);
  return r === null ? null : r * 100;
}
