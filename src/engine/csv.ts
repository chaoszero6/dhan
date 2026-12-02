/** Minimal RFC-4180 CSV parser + bank-statement column detection. */

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',' || c === '\t' || c === ';') {
      row.push(cell.trim());
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((x) => x !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((x) => x !== '')) rows.push(row);
  return rows;
}

export interface ColumnMap {
  headerRow: number;
  date: number;
  description: number;
  debit: number;
  credit: number;
  amount: number; // single signed / Dr-Cr column
  drcr: number;
}

const has = (h: string, ...words: string[]) => words.some((w) => h.includes(w));

/** Finds the header row (first row with a date-ish and an amount-ish column) and maps columns. */
export function detectColumns(rows: string[][]): ColumnMap | null {
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const h = rows[r].map((x) => x.toLowerCase());
    const date = h.findIndex((x) => has(x, 'date') && !has(x, 'value date'));
    const dateAlt = date >= 0 ? date : h.findIndex((x) => has(x, 'date'));
    const description = h.findIndex((x) => has(x, 'narration', 'description', 'particulars', 'remarks', 'details', 'transaction'));
    const debit = h.findIndex((x) => has(x, 'withdrawal', 'debit', 'dr amount', 'paid out') && !has(x, 'credit'));
    const credit = h.findIndex((x) => has(x, 'deposit', 'credit', 'cr amount', 'paid in') && !has(x, 'debit'));
    const amount = h.findIndex((x) => x === 'amount' || x === 'amount (inr)' || x === 'transaction amount' || x === 'amt');
    const drcr = h.findIndex((x) => x === 'dr/cr' || x === 'cr/dr' || x === 'type' || x === 'debit/credit');
    if (dateAlt >= 0 && description >= 0 && (debit >= 0 || amount >= 0)) return { headerRow: r, date: dateAlt, description, debit, credit, amount, drcr };
  }
  return null;
}

const MON: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

export function parseStatementDate(s: string): Date | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], 12);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2] - 1, +m[1], 12);
  m = t.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[a-z]*[\s/-](\d{2,4})/);
  if (m && MON[m[2].toLowerCase()] !== undefined) return new Date(+m[3] < 100 ? 2000 + +m[3] : +m[3], MON[m[2].toLowerCase()], +m[1], 12);
  return null;
}

const num = (s: string | undefined) => {
  if (!s) return 0;
  const v = parseFloat(s.replace(/[₹,\s]|inr|rs\.?/gi, ''));
  return Number.isFinite(v) ? v : 0;
};

export interface StatementTxn {
  date: string;
  description: string;
  amount: number;
  direction: 'debit' | 'credit';
}

export function extractTransactions(rows: string[][], map: ColumnMap): StatementTxn[] {
  const out: StatementTxn[] = [];
  for (const r of rows.slice(map.headerRow + 1)) {
    const d = parseStatementDate(r[map.date] ?? '');
    if (!d) continue;
    let amount = 0;
    let direction: 'debit' | 'credit' = 'debit';
    if (map.debit >= 0 || map.credit >= 0) {
      const dr = num(r[map.debit]);
      const cr = num(r[map.credit]);
      if (dr > 0) amount = dr;
      else if (cr > 0) {
        amount = cr;
        direction = 'credit';
      }
    } else if (map.amount >= 0) {
      const a = num(r[map.amount]);
      const flag = (r[map.drcr] ?? '').toLowerCase();
      // Dr/Cr flag wins; without one, statements list spends, so default to debit
      direction = flag.startsWith('c') ? 'credit' : 'debit';
      amount = Math.abs(a);
    }
    if (amount <= 0) continue;
    out.push({ date: d.toISOString(), description: (r[map.description] ?? '').replace(/\s+/g, ' ').trim(), amount, direction });
  }
  return out;
}

/** Pull a readable merchant from UPI/IMPS narrations like "UPI-SWIGGY-swiggy@icici-ICIC0000103-412345678901-Payment". */
export function merchantFromNarration(n: string): string {
  const upi = n.match(/upi[-/]([^-/@]+)[-/]/i);
  if (upi) return upi[1].trim();
  const pos = n.match(/pos\s+\d*\s*([a-z][a-z0-9 .&*'-]{2,})/i);
  if (pos) return pos[1].trim();
  return n.replace(/\b(neft|imps|rtgs|ach|nach|upi|pos|ecom|txn|ref|no)\b[:\s-]*/gi, ' ').replace(/\d{6,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
}
