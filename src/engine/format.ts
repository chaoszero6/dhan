/** Indian number formatting helpers: ₹12,34,567 and ₹12.3 L / ₹1.2 Cr. */

function groupIndian(intPart: string): string {
  if (intPart.length <= 3) return intPart;
  const last3 = intPart.slice(-3);
  let rest = intPart.slice(0, -3);
  const parts: string[] = [];
  while (rest.length > 2) {
    parts.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) parts.unshift(rest);
  return `${parts.join(',')},${last3}`;
}

export function formatNumberIN(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '—';
  const neg = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  const [i, d] = fixed.split('.');
  const out = groupIndian(i) + (d ? `.${d}` : '');
  return neg ? `-${out}` : out;
}

export function formatINR(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '₹—';
  const s = formatNumberIN(value, decimals);
  return s.startsWith('-') ? `-₹${s.slice(1)}` : `₹${s}`;
}

/** Compact: ₹950, ₹12.5K, ₹4.2 L, ₹1.35 Cr */
export function formatINRShort(value: number): string {
  if (!Number.isFinite(value)) return '₹—';
  const neg = value < 0;
  const v = Math.abs(value);
  let out: string;
  if (v >= 1e7) out = `₹${trim(v / 1e7, 2)} Cr`;
  else if (v >= 1e5) out = `₹${trim(v / 1e5, 2)} L`;
  else if (v >= 1e3) out = `₹${trim(v / 1e3, 1)}K`;
  else out = `₹${Math.round(v)}`;
  return neg ? `-${out}` : out;
}

function trim(n: number, d: number): string {
  return n.toFixed(d).replace(/\.?0+$/, '');
}

export function formatPct(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '—';
  return `${value.toFixed(decimals).replace(/\.0+$/, '')}%`;
}

/** Parse "1,23,456.50", "₹ 2.5L", "1.2cr", "15k" → number */
export function parseAmount(input: string): number {
  if (!input) return 0;
  const s = input.toLowerCase().replace(/[₹,\s]|rs\.?|inr/g, '');
  const m = s.match(/^(-?\d*\.?\d+)(k|l|lac|lakh|lakhs|cr|crore|crores)?$/);
  if (!m) return Number(s) || 0;
  const n = parseFloat(m[1]);
  const unit = m[2];
  if (!unit) return n;
  if (unit === 'k') return n * 1e3;
  if (unit.startsWith('l')) return n * 1e5;
  return n * 1e7;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
