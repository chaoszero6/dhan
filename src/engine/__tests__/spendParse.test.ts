/**
 * Fixture set: realistic, anonymised message shapes from major Indian banks and UPI apps.
 * Account numbers, refs and names are made up.
 */
import { isBankSender, isDuplicate, parseMessage, type RawMessage } from '../spendParse/parse';
import { categorizeKeyword } from '../spendParse/categorize';

const TS = new Date(2026, 11, 1, 10, 22).getTime();
const sms = (sender: string, body: string): RawMessage => ({ source: 'sms', sender, body, timestamp: TS });
const notif = (pkg: string, title: string, body: string): RawMessage => ({ source: 'notification', sender: pkg, title, body, timestamp: TS });

interface Case {
  name: string;
  msg: RawMessage;
  amount: number;
  direction: 'debit' | 'credit';
  merchant?: RegExp;
  account?: string;
  refId?: string;
  mode?: string;
  category?: string;
}

const cases: Case[] = [
  { name: 'HDFC UPI sent', msg: sms('VM-HDFCBK', 'Sent Rs.250.00\nFrom HDFC Bank A/C *4321\nTo SWIGGY\nOn 01/12/26\nRef 433512345678\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808'), amount: 250, direction: 'debit', merchant: /swiggy/i, account: '4321', refId: '433512345678', mode: 'upi', category: 'food_delivery' },
  { name: 'HDFC card spent', msg: sms('AD-HDFCBK', 'Spent Rs.1,299 On HDFC Bank Card 9876 At AMAZON PAY INDIA On 2026-12-01:10:22:11.Not You? To Block+Reissue Call 18002586161'), amount: 1299, direction: 'debit', merchant: /amazon/i, account: '9876', mode: 'card', category: 'shopping' },
  { name: 'SBI UPI debit', msg: sms('JD-SBIUPI', 'Dear UPI user A/C X5678 debited by 150.0 on date 01Dec26 trf to ZOMATO LTD Refno 433598765432. If not u? call 1800111109. -SBI'), amount: 150, direction: 'debit', merchant: /zomato/i, account: '5678', refId: '433598765432', mode: 'upi', category: 'food_delivery' },
  { name: 'ICICI UPI debit', msg: sms('VK-ICICIT', 'ICICI Bank Acct XX123 debited for Rs 500.00 on 01-Dec-26; ZEPTO credited. UPI:433511112222. Call 18002662 for dispute. SMS BLOCK 123 to 9215676766.'), amount: 500, direction: 'debit', merchant: /zepto/i, account: '123', refId: '433511112222', category: 'groceries' },
  { name: 'Axis UPI P2M', msg: sms('BP-AXISBK', 'INR 2,000.00 debited\nA/c no. XX1234\n01-12-26, 10:22:11\nUPI/P2M/433522223333/BIGBASKET\nNot you? SMS BLOCKUPI Cust ID to 919951860002\nAxis Bank'), amount: 2000, direction: 'debit', merchant: /bigbasket/i, account: '1234', refId: '433522223333', category: 'groceries' },
  { name: 'Kotak VPA', msg: sms('AX-KOTAKB', 'Sent Rs.120.00 from Kotak Bank AC X1234 to paytmqr281005050101@paytm on 01-12-26.UPI Ref 433533334444. Not you, https://kotak.com/KBANKT/Fraud'), amount: 120, direction: 'debit', account: '1234', refId: '433533334444', mode: 'upi' },
  { name: 'Salary credit NEFT', msg: sms('VM-HDFCBK', 'Update! INR 85,000.00 deposited in HDFC Bank A/c XX4321 on 01-DEC-26 for NEFT Cr-ACME SOFTWARE PVT LTD-SALARY DEC. Avl bal INR 1,23,456.00. Cheque deposits in A/C are subject to clearing'), amount: 85000, direction: 'credit', account: '4321' },
  { name: 'ICICI card spend', msg: sms('JM-ICICIT', 'INR 649.00 spent using ICICI Bank Card XX4455 on 01-Dec-26 on NETFLIX. Avl Limit: INR 98,000.00. If not you, call 1800 2662/SMS BLOCK 4455 to 9215676766'), amount: 649, direction: 'debit', merchant: /netflix/i, account: '4455', mode: 'card', category: 'subscriptions' },
  { name: 'Refund credited', msg: sms('VM-HDFCBK', 'Refund of Rs.499.00 credited to your HDFC Bank Card 9876 from FLIPKART on 01-12-26'), amount: 499, direction: 'credit', merchant: /flipkart/i },
  { name: 'NACH SIP auto debit', msg: sms('VM-ICICIT', 'Your A/c XX123 has been debited with INR 5,000.00 on 01-Dec-26 towards NACH-ICICI PRUDENTIAL MF SIP. Avl Bal INR 20,100.50'), amount: 5000, direction: 'debit', mode: 'auto_debit', category: 'investment' },
  { name: 'ATM withdrawal', msg: sms('AD-SBIBNK', 'Dear Customer, Rs.2000 withdrawn at ATM S1AW000123 from A/c XX5678 on 01Dec26. Avl Bal Rs 34,500.10. Not you? call 1800111109 - SBI'), amount: 2000, direction: 'debit', mode: 'cash' },
  { name: 'Canara debit', msg: sms('BV-CANBNK', 'An amount of INR 1,050.00 has been DEBITED to your account XXX7890 on 01/12/2026 towards UPI/IRCTC. Total Avail.bal INR 10,000.00. - Canara Bank'), amount: 1050, direction: 'debit', account: '7890', category: 'travel' },
  { name: 'GPay notification', msg: notif('com.google.android.apps.nbu.paisa.user', 'Paid ₹80 to Ramesh Tea Stall', 'Payment successful'), amount: 80, direction: 'debit', merchant: /ramesh tea stall/i, mode: 'upi', category: 'dining' },
  { name: 'PhonePe notification', msg: notif('com.phonepe.app', 'Paid ₹1,200', 'Paid ₹1,200 to Uber India via PhonePe'), amount: 1200, direction: 'debit', merchant: /uber/i, category: 'transport' },
  { name: 'Paytm notification', msg: notif('net.one97.paytm', 'Payment Successful', 'Paid Rs.349 to Jio Prepaid Recharge'), amount: 349, direction: 'debit', merchant: /jio/i, category: 'mobile' },
  { name: 'GPay received', msg: notif('com.google.android.apps.nbu.paisa.user', 'Suresh Kumar paid you ₹2,500', 'Received ₹2,500 from Suresh Kumar'), amount: 2500, direction: 'credit', merchant: /suresh kumar/i },
  { name: 'Fuel card', msg: sms('AD-AXISBK', 'Spent INR 2,500.00 Axis Bank Card no. XX3344 01-12-26 10:20:11 IST INDIAN OIL PETROL PUMP Avl Limit: INR 45,000.00 Not you? SMS BLOCK 3344 to 919951860002'), amount: 2500, direction: 'debit', account: '3344', category: 'fuel' },
  { name: 'Electricity bill paid', msg: sms('VM-HDFCBK', 'Rs.1,845.00 paid to BESCOM from A/c XX4321 on 01-12-26 via BillPay. Ref 99887766554'), amount: 1845, direction: 'debit', merchant: /bescom/i, category: 'utilities' },
];

describe('spend SMS / notification parser', () => {
  for (const c of cases) {
    it(c.name, () => {
      const r = parseMessage(c.msg);
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      expect(r.txn.amount).toBe(c.amount);
      expect(r.txn.direction).toBe(c.direction);
      if (c.merchant) expect(r.txn.merchant ?? '').toMatch(c.merchant);
      if (c.account) expect(r.txn.account).toBe(c.account);
      if (c.refId) expect(r.txn.refId).toBe(c.refId);
      if (c.mode) expect(r.txn.mode).toBe(c.mode);
      if (c.category) {
        const g = categorizeKeyword(`${r.txn.merchant ?? ''} ${c.msg.body}`, [], { mode: r.txn.mode });
        expect(g.category).toBe(c.category);
      }
    });
  }

  const rejects: [string, RawMessage, string][] = [
    ['OTP', sms('VM-HDFCBK', '482913 is your OTP for txn of Rs.2,000.00 at AMAZON. Valid for 5 mins. Do not share OTP with anyone.'), 'otp'],
    ['collect request', notif('com.phonepe.app', 'Money request', 'Ravi has requested ₹500 from you'), 'request'],
    ['card bill reminder', sms('VM-ICICIT', 'Your ICICI Bank Credit Card XX4455 statement: Total amount due Rs.12,345, minimum amount due Rs.620 is due on 15-Dec-26.'), 'reminder'],
    ['promo', sms('AD-HDFCBK', 'Congratulations! You are eligible for a pre-approved personal loan up to Rs.5,00,000. Apply now: hdfc.bank/xyz'), 'promo'],
    ['failed txn', sms('JD-SBIUPI', 'Your UPI transaction of Rs.300 to SWIGGY has failed. Amount if debited will be refunded.'), 'failed'],
  ];
  for (const [name, msg, reason] of rejects) {
    it(`rejects ${name}`, () => {
      const r = parseMessage(msg);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.reason).toBe(reason);
    });
  }

  it('does not mistake balance for amount', () => {
    const r = parseMessage(sms('AD-SBIBNK', 'Avl Bal Rs 34,500.10. Rs.2000 withdrawn at ATM from A/c XX5678'));
    expect(r.ok && r.txn.amount).toBe(2000);
    expect(r.ok && r.txn.balance).toBe(34500.1);
  });

  it('detects bank sender ids', () => {
    expect(isBankSender('VM-HDFCBK')).toBe(true);
    expect(isBankSender('JD-SBIUPI')).toBe(true);
    expect(isBankSender('AX-SWIGGY')).toBe(false);
    expect(isBankSender('+919876543210')).toBe(false);
  });

  it('merges SMS + notification for the same payment', () => {
    const a = { amount: 250, direction: 'debit' as const, date: new Date(TS).toISOString() };
    const b = { amount: 250, direction: 'debit' as const, date: new Date(TS + 4 * 60000).toISOString() };
    expect(isDuplicate(a, b)).toBe(true);
    expect(isDuplicate(a, { ...b, date: new Date(TS + 30 * 60000).toISOString() })).toBe(false);
    expect(isDuplicate({ ...a, refId: '1' }, { ...b, refId: '2' })).toBe(false);
  });

  it('user merchant rules win over keywords', () => {
    const g = categorizeKeyword('Amazon Pay', [{ id: '1', updatedAt: 1, pattern: 'amazon', category: 'groceries', bucket: 'need' }]);
    expect(g.category).toBe('groceries');
    expect(g.engine).toBe('rule');
  });
});
