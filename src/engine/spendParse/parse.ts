/**
 * Rule-based parser for Indian bank / UPI SMS and payment-app notifications.
 * Pure TypeScript (no RN) so it runs in jest and in the background task.
 */

export type Direction = 'debit' | 'credit';

export interface ParsedTxn {
  amount: number;
  direction: Direction;
  merchant?: string;
  account?: string;
  refId?: string;
  mode?: 'upi' | 'card' | 'netbanking' | 'auto_debit' | 'cash' | 'other';
  balance?: number;
  date?: string; // ISO
  isTransfer?: boolean;
  /** 0..1 how sure the rule layer is about the amount/direction/merchant */
  confidence: number;
}

export interface RawMessage {
  source: 'sms' | 'notification';
  /** SMS sender id (e.g. VM-HDFCBK) or Android package name (e.g. com.google.android.apps.nbu.paisa.user) */
  sender: string;
  title?: string;
  body: string;
  timestamp: number;
}

export type ParseOutcome = { ok: true; txn: ParsedTxn } | { ok: false; reason: 'otp' | 'promo' | 'request' | 'reminder' | 'failed' | 'no_amount' | 'not_financial' | 'declined' };

const PAYMENT_APPS: Record<string, string> = {
  'com.google.android.apps.nbu.paisa.user': 'Google Pay',
  'com.phonepe.app': 'PhonePe',
  'net.one97.paytm': 'Paytm',
  'com.dreamplug.androidapp': 'CRED',
  'in.amazon.mShop.android.shopping': 'Amazon Pay',
  'in.org.npci.upiapp': 'BHIM',
  'com.whatsapp': 'WhatsApp Pay',
  'com.mobikwik_new': 'MobiKwik',
  'com.freecharge.android': 'Freecharge',
  'money.super.payments': 'super.money',
  'com.naviapp': 'Navi',
};

export const SUPPORTED_PACKAGES = Object.keys(PAYMENT_APPS);

/** Bank-ish DLT sender IDs look like "XX-HDFCBK", "AD-SBIUPI", "JM-ICICIT-S". */
export function isBankSender(sender: string): boolean {
  const s = sender.toUpperCase();
  if (/^[A-Z]{2}-[A-Z0-9]{3,8}(-[A-Z])?$/.test(s)) {
    return /(BK|BANK|SBI|HDFC|ICICI|AXIS|KOTAK|IDFC|INDUS|YES|PNB|BOB|CANBNK|CANARA|UNION|IOB|UCO|FED|KVB|CUB|RBL|AU|DBS|HSBC|CITI|SCB|PAYTM|PHONEPE|GPAY|AMAZON|CRED|UPI|CARD|SIB|TMB|IDBI|BOI|CBI|KARB|JKB|EQUITAS|UJJIVN|SURYOD|MOBIKW|SLICE|ONECRD|JUPITR|FIBE)/.test(s);
  }
  return false;
}

const NUM = String.raw`([\d,]+(?:\.\d{1,2})?)`;
const CUR = String.raw`(?:rs\.?|inr|₹)`;

function toNum(s: string): number {
  return parseFloat(s.replace(/,/g, ''));
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

function fixYear(y: number): number {
  return y < 100 ? 2000 + y : y;
}

export function parseDate(text: string, fallbackTs: number): string {
  const fb = new Date(fallbackTs);
  let m = text.match(/\b(\d{4})-(\d{2})-(\d{2})/);
  let d: Date | null = null;
  if (m) d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (!d) {
    m = text.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
    if (m) d = new Date(fixYear(+m[3]), +m[2] - 1, +m[1]);
  }
  if (!d) {
    m = text.match(/\b(\d{1,2})[\s-]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s-,]*(\d{2,4})\b/i);
    if (m) d = new Date(fixYear(+m[3]), MONTHS[m[2].toLowerCase()], +m[1]);
  }
  if (!d || isNaN(d.getTime()) || Math.abs(d.getTime() - fallbackTs) > 400 * 864e5) return fb.toISOString();
  // keep time of day from message timestamp when the date matches
  if (d.toDateString() === fb.toDateString()) return fb.toISOString();
  d.setHours(12);
  return d.toISOString();
}

export function cleanMerchant(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let s = raw.trim().replace(/\s+/g, ' ');
  // VPA → readable
  const vpa = s.match(/^([a-z0-9._-]+)@([a-z]+)$/i);
  if (vpa) {
    s = vpa[1]
      .replace(/^(paytmqr|q\d+|bharatpe|gpay-|mab\.)/i, '')
      .replace(/[._-]+/g, ' ')
      .replace(/\d{4,}/g, '')
      .trim();
    if (!s) s = vpa[1];
  }
  s = s.replace(/\b(pvt|private|ltd|limited|india|technologies|retail)\b\.?/gi, '').replace(/[\s.,-]+$/, '').trim();
  if (s.length < 2) return undefined;
  return s
    .toLowerCase()
    .replace(/\b([a-z])/g, (c) => c.toUpperCase())
    .slice(0, 40);
}

function firstIndex(text: string, re: RegExp): number {
  const m = re.exec(text);
  return m ? m.index : -1;
}

export function parseMessage(msg: RawMessage): ParseOutcome {
  const full = `${msg.title ? msg.title + ' ' : ''}${msg.body}`.replace(/\s+/g, ' ').trim();
  const t = full.toLowerCase();

  if (/\b(otp|one time password|verification code|do not share|passcode)\b/.test(t) && !/\b(debited|credited)\b/.test(t)) return { ok: false, reason: 'otp' };
  if (/\b(has requested|requested money|collect request|is requesting)\b/.test(t)) return { ok: false, reason: 'request' };
  if (/\b(failed|declined|unsuccessful|reversed due to|could not be processed)\b/.test(t) && !/\brefund\b/.test(t)) return { ok: false, reason: 'failed' };
  if (/\b(is due|due on|due date|minimum amount due|bill of|payment reminder|will be debited|scheduled|upcoming)\b/.test(t) && !/\b(debited|spent|sent|paid)\b(?! on)/.test(t.replace(/will be debited/g, '')))
    return { ok: false, reason: 'reminder' };
  if (/\b(pre-?approved|offer|cashback up to|win|eligible for|apply now|click here to|limit increase|upgrade)\b/.test(t) && !/\b(debited|credited|spent|sent|paid|received)\b/.test(t))
    return { ok: false, reason: 'promo' };

  // capture & strip balance / limit so they are not mistaken for the amount
  let balance: number | undefined;
  const balRe = new RegExp(String.raw`(?:avl\.?|avail(?:able)?|clear|total)\s*(?:bal(?:ance)?|lmt|limit|credit limit)\s*(?:is|:|-)?\s*${CUR}?\s*${NUM}`, 'i');
  const bm = full.match(balRe);
  if (bm) balance = toNum(bm[1]);
  const body = full.replace(new RegExp(balRe.source, 'gi'), ' ');

  // amount
  let amount: number | undefined;
  const amtPatterns = [
    new RegExp(String.raw`${CUR}\s*${NUM}`, 'i'),
    new RegExp(String.raw`(?:debited|credited)\s*(?:by|with|for)?\s*${NUM}`, 'i'),
    new RegExp(String.raw`${NUM}\s*(?:rs|inr)\b`, 'i'),
  ];
  for (const re of amtPatterns) {
    const m = body.match(re);
    if (m) {
      const v = toNum(m[1]);
      if (v > 0) {
        amount = v;
        break;
      }
    }
  }
  if (!amount) return { ok: false, reason: 'no_amount' };

  // direction
  const b = body.toLowerCase();
  const debitIdx = firstIndex(b, /\b(debited|spent|sent(?! you)|paid(?! you)|withdrawn|purchase|txn of|transferred|deducted|dr\b|payment of|used at|charged)/);
  const creditIdx = firstIndex(b, /\b(credited to|credited in|has been credited|is credited|received|deposited|refund|cashback of|cr\b|added to|paid you|sent you)/);
  let direction: Direction | null = null;
  if (debitIdx >= 0 && (creditIdx < 0 || debitIdx < creditIdx)) direction = 'debit';
  else if (creditIdx >= 0) direction = 'credit';
  else if (/\bcredited\b/.test(b)) direction = 'credit';
  if (!direction) return { ok: false, reason: 'not_financial' };

  // account
  const acc = body.match(/(?:a\/?c|acct|account|card|ac)\.?\s*(?:no\.?)?\s*(?:ending\s*(?:with|in)?\s*)?(?:[x*]+|\s)\s*(\d{3,6})/i) ?? body.match(/\b[x*]{2,}(\d{3,6})\b/i);
  const account = acc ? acc[1].slice(-4) : undefined;

  // reference
  const ref = body.match(/(?:upi\s*ref(?:\.|erence)?\s*(?:no\.?)?|ref(?:\.|erence)?\s*(?:no\.?|#|id)?|refno|utr(?:\s*no)?|txn\s*id|upi)[:\s.#-]*([0-9]{9,16})/i) ?? body.match(/upi\/p2[am]\/(\d{9,16})/i);
  const refId = ref ? ref[1] : undefined;

  // mode
  let mode: ParsedTxn['mode'] = 'other';
  if (/\b(nach|ecs|e-?mandate|auto.?debit|autopay|standing instruction|si\b)/i.test(body)) mode = 'auto_debit';
  else if (/\b(upi|vpa)\b|@[a-z]+\b/i.test(body) || msg.source === 'notification') mode = 'upi';
  else if (/\bcard\b/i.test(body)) mode = 'card';
  else if (/\b(neft|imps|rtgs|net ?banking)\b/i.test(body)) mode = 'netbanking';
  else if (/\b(atm|cash withdrawal|withdrawn)\b/i.test(body)) mode = 'cash';

  // merchant
  let merchant: string | undefined;
  const merchantPatterns: RegExp[] =
    direction === 'debit'
      ? [
          /upi\/p2[am]\/\d+\/([^/\n]+?)(?:\/|\s+not you|\s*$)/i,
          /(?:paid|sent)\s*(?:₹|rs\.?|inr)\s*[\d,.]+\s+to\s+(.+?)(?:\s+(?:on|via|using|from|ref|upi)\b|[.!]|$)/i,
          /\bpaid to\s+(.+?)(?:\s+(?:from|on|via|using|ref|upi)\b|\.(?:\s|$)|$)/i,
          /trf to\s+(.+?)(?:\s+ref|\s+refno|\.|$)/i,
          /;\s*([^;]+?)\s+credited/i,
          /\bto\s*:?\s*(?:vpa\s+)?([a-z0-9][a-z0-9 .&@_'-]*?)(?:\s+on\b|\s+ref\b|\s+upi\b|\s+via\b|\s+from\b|\.(?:\s|$)|\s+not you|$)/i,
          /\bat\s+([a-z0-9][a-z0-9 .&*_'-]*?)(?:\s+on\b|\.(?:\s|$)|\s+avl|\s+txn|$)/i,
          /\bon\s+([A-Z0-9][A-Z0-9 .&*_'-]{2,})\.(?:\s|$)/,
          /\btowards\s+(.+?)(?:\.|\s+ref|$)/i,
          /\bfor\s+([a-z][a-z0-9 .&_'-]{2,}?)(?:\s+on\b|\.|$)/i,
        ]
      : [/\bfrom\s+(?:vpa\s+)?([a-z0-9][a-z0-9 .&@_'-]*?)(?:\s+on\b|\s+ref|\s+upi|\.(?:\s|$)|$)/i, /\bby\s+(?:neft|imps|rtgs|upi)?[\s-]*(?:from\s+)?([a-z][a-z0-9 .&_'-]{2,}?)(?:\s+on\b|\.|\s+ref|$)/i, /\breceived\s+.*?\bfrom\s+(.+?)(?:\s+on\b|\.|$)/i];
  for (const re of merchantPatterns) {
    const m = body.match(re);
    if (m && m[1] && !/^(your|a\/c|ac|acct|account|card|bank|the|beneficiary)\b/i.test(m[1].trim()) && !/^[x*\d\s]+$/.test(m[1].trim())) {
      merchant = cleanMerchant(m[1]);
      if (merchant) break;
    }
  }
  if (!merchant && msg.source === 'notification' && msg.title) {
    const m = msg.title.match(/(?:to|from)\s+(.+)$/i);
    if (m) merchant = cleanMerchant(m[1]);
  }

  const isTransfer = /\b(self|own account|to your .* account|sweep|transfer to fd|fd booked|credit card payment|card payment received|payment received on your .*card)\b/i.test(body);

  let confidence = 0.55;
  if (merchant) confidence += 0.2;
  if (account || msg.source === 'notification') confidence += 0.1;
  if (refId) confidence += 0.1;
  if (msg.source === 'sms' && isBankSender(msg.sender)) confidence += 0.05;

  return {
    ok: true,
    txn: {
      amount,
      direction,
      merchant,
      account,
      refId,
      mode,
      balance,
      date: parseDate(body, msg.timestamp),
      isTransfer,
      confidence: Math.min(1, confidence),
    },
  };
}

export function appName(pkg: string): string | undefined {
  return PAYMENT_APPS[pkg];
}

/** Same payment often arrives as SMS + app notification. */
export function isDuplicate(a: { amount: number; direction: Direction; refId?: string; date?: string }, b: { amount: number; direction: Direction; refId?: string; date?: string }, windowMin = 10): boolean {
  if (a.refId && b.refId) return a.refId === b.refId;
  if (Math.abs(a.amount - b.amount) > 0.009 || a.direction !== b.direction) return false;
  if (!a.date || !b.date) return false;
  return Math.abs(new Date(a.date).getTime() - new Date(b.date).getTime()) <= windowMin * 60000;
}
