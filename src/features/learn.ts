/** Short, practical lessons for middle-class Indian households. Educational, not investment advice. */
export interface Article {
  id: string;
  icon: string;
  title: string;
  minutes: number;
  body: { h?: string; p: string }[];
  tryTool?: { label: string; route: string };
}

export const ARTICLES: Article[] = [
  {
    id: 'ladder',
    icon: '🪜',
    title: 'The money ladder: what to do first',
    minutes: 3,
    body: [
      { p: 'Most people start investing before their foundation is ready. A single hospital bill or job loss then forces them to break investments or borrow at 36% on a credit card. Climb in this order:' },
      { h: '1. Kill expensive debt', p: 'Credit card dues (36–42%), personal loans and app loans (14–30%) cost more than any investment reliably earns. Pay them off first.' },
      { h: '2. Emergency fund', p: 'Six months of essential expenses + EMIs in a savings account, sweep-in FD or liquid fund. Make it 8–12 months if you are the only earner, self-employed, or your job is uncertain.' },
      { h: '3. Insurance', p: 'Term insurance of 10–15× annual income if anyone depends on you. Family-floater health cover of ₹5–10L plus a super top-up — employer cover ends when you change jobs.' },
      { h: '4. Goals with deadlines', p: 'Money needed within 3 years goes to RD, FD or short-term debt funds. Anything 7+ years away can go to equity.' },
      { h: '5. Long-term wealth', p: 'Index / flexi-cap SIPs, EPF/VPF, PPF and NPS, in the mix your age and risk profile suggest. Step up SIPs every year with your salary hike.' },
    ],
    tryTool: { label: 'Check your emergency fund', route: '/tools/emergency' },
  },
  {
    id: 'budget',
    icon: '🧾',
    title: 'Budget the Indian way (not 50/30/20)',
    minutes: 2,
    body: [
      { p: 'The 50/30/20 rule was designed for American incomes. In Indian cities rent, school fees, cooking gas and transport push "needs" well above 50% for many families — and that’s OK at lower incomes.' },
      { h: 'Use a split that fits your income', p: 'Under ₹50k/month: ~70/20/10. ₹50k–1L: ~60/25/15. ₹1–3L: ~50/30/20. Above ₹3L: aim for 30%+ savings. Dhan suggests one and you can change it.' },
      { h: 'Pay yourself first', p: 'Set SIPs to debit 1–3 days after salary. What remains is what you can spend. Saving what is left over at month-end rarely works.' },
      { h: 'Watch the leaks', p: 'Food delivery, small UPI spends and forgotten subscriptions are the usual leaks. Dhan’s Spend tab flags these automatically.' },
    ],
    tryTool: { label: 'Set your budget split', route: '/spend/budgets' },
  },
  {
    id: 'stepup',
    icon: '📈',
    title: 'Why step-up SIPs matter so much',
    minutes: 2,
    body: [
      { p: 'A ₹10,000 SIP for 20 years at 12% grows to about ₹1 crore. Increase it by just 10% every year and it becomes about ₹2 crore — because your later, larger contributions also compound.' },
      { h: 'Match your increments', p: 'If your salary rises 8–10% a year, raise SIPs by the same %. Your lifestyle stays comfortable and your future self gets the raise too.' },
      { h: 'Start now, even small', p: 'Delaying 5 years roughly halves the final corpus. A small SIP today beats a big one later.' },
    ],
    tryTool: { label: 'Try the step-up SIP calculator', route: '/tools/stepup' },
  },
  {
    id: 'gold',
    icon: '🪙',
    title: 'Gold: jewellery schemes vs SGB vs ETF',
    minutes: 3,
    body: [
      { p: 'Gold is a good 5–15% hedge in a portfolio — it often rises when markets or the rupee fall. But how you buy it matters.' },
      { h: 'Jeweller 11+1 schemes', p: 'The bonus instalment gives an effective 15–20% return, but only if you buy jewellery from that jeweller. Making charges (8–25%) and 3% GST usually eat much of it. Good if you were going to buy jewellery anyway.' },
      { h: 'Gold ETFs / gold mutual funds', p: 'Track the gold price with low cost, no making charge, no purity worries, easy to sell. The best way to invest.' },
      { h: 'Sovereign Gold Bonds', p: 'Paid 2.5% interest plus gold price, and were tax-free at maturity. New issues have been paused; existing bonds can be bought on the exchange.' },
    ],
    tryTool: { label: 'Evaluate a gold scheme', route: '/tools/gold' },
  },
  {
    id: 'chit',
    icon: '🤝',
    title: 'Chit funds: when they help, when they hurt',
    minutes: 3,
    body: [
      { p: 'A chit is a group savings-and-borrowing club. Members pay monthly; each month one member takes the pot at a discount, and that discount is shared as dividend.' },
      { h: 'If you take the prize early', p: 'You are effectively borrowing. The implied interest is often 12–20% — compare with a gold or personal loan.' },
      { h: 'If you wait till the end', p: 'You earn the dividends, typically 7–11% a year — but with default and organiser risk that an FD doesn’t have.' },
      { h: 'Private chits', p: 'Unregistered chits have no regulator. If the organiser vanishes, recovery is very hard. Keep exposure small and prefer registered companies under the Chit Funds Act.' },
    ],
    tryTool: { label: 'Find your chit’s real return', route: '/tools/chit' },
  },
  {
    id: 'insurance',
    icon: '🛡️',
    title: 'Insurance is not investment',
    minutes: 2,
    body: [
      { p: 'Endowment, money-back and many LIC/ULIP plans mix insurance with investing. They usually return 4–6% and give low cover.' },
      { h: 'Do this instead', p: 'Buy a pure term plan (₹1 crore cover often costs ₹10–15k a year at 30) and invest the difference in an index SIP.' },
      { h: 'Already have a policy?', p: 'Don’t surrender in a hurry — check the surrender value and remaining premiums. Sometimes making it "paid-up" is better.' },
      { h: 'Health cover', p: 'Medical inflation is 10–14% a year. A ₹5–10L family floater with a ₹25–50L super top-up is affordable and essential.' },
    ],
  },
  {
    id: 'tax',
    icon: '🧾',
    title: 'Old vs new tax regime (FY 2026-27)',
    minutes: 2,
    body: [
      { p: 'The new regime has no tax up to ₹12 lakh income (₹12.75 lakh for salaried with the ₹75k standard deduction) and lower slabs. Most deductions (80C, 80D, HRA, home loan interest) are not allowed.' },
      { h: 'Who should still pick old?', p: 'Usually people with large deductions — home loan interest + HRA + full 80C + 80D + NPS. Use Dhan’s tax calculator; it shows your break-even.' },
      { h: 'NPS trick that works in both', p: 'Employer NPS contribution (80CCD(2)) up to 14% of basic is deductible even in the new regime. Ask HR to restructure.' },
    ],
    tryTool: { label: 'Compare regimes', route: '/tools/tax' },
  },
  {
    id: 'lifestyle',
    icon: '🎈',
    title: 'Beating lifestyle inflation',
    minutes: 2,
    body: [
      { p: 'Each raise brings a bigger phone, car or flat — and savings stay flat. That’s lifestyle inflation, the main reason many middle-class families feel stuck despite rising salaries.' },
      { h: 'The 50% rule for raises', p: 'Save at least half of every increment by stepping up SIPs the month the raise arrives. Enjoy the other half guilt-free.' },
      { h: 'Avoid EMI for wants', p: 'No-cost EMIs and BNPL make wants feel cheap. Keep total EMIs under 30–40% of income, and avoid EMIs for gadgets and vacations.' },
      { h: 'Celebrate milestones', p: 'Track net worth monthly — watching it grow is more motivating than watching what you didn’t buy.' },
    ],
  },
];
