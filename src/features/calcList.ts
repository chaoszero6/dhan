export const CALCS: { group: string; items: { id: string; title: string; icon: string; sub: string }[] }[] = [
  {
    group: 'Grow',
    items: [
      { id: 'sip', title: 'SIP', icon: '📈', sub: 'Monthly investing' },
      { id: 'stepup', title: 'Step-up SIP', icon: '🪜', sub: 'Increase every year' },
      { id: 'lumpsum', title: 'Lumpsum', icon: '💰', sub: 'One-time investment' },
      { id: 'goal', title: 'Goal planner', icon: '🎯', sub: 'SIP needed for a goal' },
      { id: 'swp', title: 'SWP', icon: '🚰', sub: 'Monthly withdrawals' },
      { id: 'cagr', title: 'CAGR / Returns', icon: '📐', sub: 'What did I earn?' },
    ],
  },
  {
    group: 'Borrow',
    items: [
      { id: 'loan', title: 'Home loan', icon: '🏠', sub: 'EMI, prepayment, tax' },
      { id: 'car', title: 'Car loan', icon: '🚗', sub: 'EMI & total cost' },
      { id: 'personal', title: 'Personal loan', icon: '💳', sub: 'EMI & true cost' },
      { id: 'compare', title: 'Compare loans', icon: '⚖️', sub: 'Two offers side by side' },
      { id: 'rentbuy', title: 'Rent vs Buy', icon: '🔑', sub: 'Which builds more wealth' },
    ],
  },
  {
    group: 'Indian savings',
    items: [
      { id: 'gold', title: 'Gold scheme', icon: '🪙', sub: '11+1 jeweller schemes' },
      { id: 'chit', title: 'Chit fund', icon: '🤝', sub: 'Real return of a chit' },
      { id: 'nps', title: 'NPS pension', icon: '👴', sub: 'Corpus & pension' },
      { id: 'ppf', title: 'PPF', icon: '🏛️', sub: '15-year tax-free' },
      { id: 'ssy', title: 'Sukanya Samriddhi', icon: '👧', sub: 'For your daughter' },
      { id: 'epf', title: 'EPF', icon: '🧑‍💼', sub: 'Provident fund' },
      { id: 'fd', title: 'FD', icon: '🔒', sub: 'Fixed deposit' },
      { id: 'rd', title: 'RD', icon: '🗓️', sub: 'Recurring deposit' },
    ],
  },
  {
    group: 'Plan',
    items: [
      { id: 'retirement', title: 'Retirement', icon: '🏖️', sub: 'How much is enough' },
      { id: 'emergency', title: 'Emergency fund', icon: '🛟', sub: 'Your safety net' },
      { id: 'tax', title: 'Income tax', icon: '🧾', sub: 'Old vs New FY26-27' },
      { id: 'inflation', title: 'Inflation', icon: '🎈', sub: 'Future cost of things' },
    ],
  },
];
