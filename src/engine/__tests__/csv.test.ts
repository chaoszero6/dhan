import { detectColumns, extractTransactions, merchantFromNarration, parseCsv } from '../csv';

describe('bank statement CSV', () => {
  it('parses HDFC-style statement with withdrawal/deposit columns', () => {
    const csv = `HDFC BANK Ltd.,,,,,,
Statement of account,,,,,,
Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
01/12/26,"UPI-SWIGGY-swiggy@icici-ICIC0000103-433512345678-Payment",000433512345678,01/12/26,250.00,,10750.00
02/12/26,NEFT CR-ACME SOFTWARE PVT LTD-SALARY,0000,02/12/26,,85000.00,95750.00
03/12/26,"POS 512345XXXXXX1234 BIGBASKET",0000,03/12/26,"1,299.50",,94450.50`;
    const rows = parseCsv(csv);
    const map = detectColumns(rows)!;
    expect(map.headerRow).toBe(2);
    const tx = extractTransactions(rows, map);
    expect(tx).toHaveLength(3);
    expect(tx[0]).toMatchObject({ amount: 250, direction: 'debit' });
    expect(tx[1]).toMatchObject({ amount: 85000, direction: 'credit' });
    expect(tx[2].amount).toBe(1299.5);
    expect(merchantFromNarration(tx[0].description)).toBe('SWIGGY');
    expect(new Date(tx[0].date).getDate()).toBe(1);
  });
  it('parses signed amount + Dr/Cr column', () => {
    const rows = parseCsv('Txn Date,Description,Amount,Dr/Cr\n05-Dec-2026,ZOMATO,450,DR\n06-Dec-2026,Refund,100,CR');
    const map = detectColumns(rows)!;
    const tx = extractTransactions(rows, map);
    expect(tx.map((x) => x.direction)).toEqual(['debit', 'credit']);
    expect(new Date(tx[0].date).getMonth()).toBe(11);
  });
});
