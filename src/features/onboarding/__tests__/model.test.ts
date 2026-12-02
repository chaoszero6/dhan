import { draftToCommit, emptyDraft, riskFromAnswers } from '../model';

describe('onboarding → tables', () => {
  test('maps a typical household into profile, holdings, liabilities, insurance, goals, budgets', () => {
    const d = emptyDraft();
    d.name = '  Ravi ';
    d.age = 32;
    d.maritalStatus = 'married';
    d.kids = [4];
    d.monthlyTakeHome = 120000;
    d.fixedCosts = { rent: 25000, school: 6000, electricity: 2500, transport: 0 };
    d.holdings = [
      { type: 'sip', name: 'Nifty 50 SIP', investedAmount: 0, currentValue: 0, meta: { monthlyAmount: 10000, stepUpPct: 10 } },
      { type: 'stock', name: 'Empty', investedAmount: 0, currentValue: 0, meta: {} },
    ];
    d.liabilities = [{ type: 'home', name: 'Home loan', principal: 0, outstanding: 4000000, ratePct: 8.5, emi: 38000, monthsLeft: 200 }];
    d.term = { has: true, cover: 15000000, premium: 18000 };
    d.health = { has: true, cover: 1000000, premium: 22000, family: true };
    d.emergencySavings = 200000;
    d.goals = [{ kind: 'education', name: 'Child education', targetToday: 2500000, years: 14, inflationPct: 10 }];
    d.riskAnswers = [4, 2, 2, 2, 2];

    const c = draftToCommit(d, new Date('2026-12-02'));
    expect(c.profile.name).toBe('Ravi');
    expect(c.profile.budgetSplit).toEqual({ need: 50, want: 30, save: 20 });
    expect(c.profile.riskProfile).toBe('moderate');
    expect(c.profile.riskScore).toBe(60);
    expect(c.profile.emergencyMonthsTarget).toBe(8);
    expect(c.holdings.map((h) => h.name)).toEqual(['Nifty 50 SIP', 'Emergency savings']);
    expect(c.holdings[1].isEmergency).toBe(true);
    expect(c.liabilities).toHaveLength(1);
    expect(c.insurance.map((i) => i.kind)).toEqual(['term', 'health']);
    expect(c.goals[0].targetYear).toBe(2040);
    expect(c.budgets).toEqual(
      expect.arrayContaining([
        { category: 'rent', monthlyLimit: 25000 },
        { category: 'education', monthlyLimit: 6000 },
        { category: 'utilities', monthlyLimit: 2500 },
      ]),
    );
    expect(c.budgets.find((b) => b.category === 'fuel')).toBeUndefined();
  });

  test('freelancers get a 12-month emergency target', () => {
    const d = emptyDraft();
    d.employment = 'freelancer';
    expect(draftToCommit(d).profile.emergencyMonthsTarget).toBe(12);
  });

  test('risk scoring', () => {
    expect(riskFromAnswers([0, 0, 0, 0, 0]).profile).toBe('conservative');
    expect(riskFromAnswers([4, 4, 4, 4, 4])).toEqual({ score: 100, profile: 'aggressive' });
    expect(riskFromAnswers([null, null, null, null, null]).profile).toBe('moderate');
  });

  test('resume mode deletes records the user removed', () => {
    const d = emptyDraft();
    d.holdings = [{ id: 'keep', type: 'fd', name: 'FD', investedAmount: 100000, currentValue: 100000, meta: {} }];
    d.origIds = { holdings: ['keep', 'gone'], liabilities: ['l1'], goals: [] };
    const c = draftToCommit(d);
    expect(c.remove).toEqual({ holdings: ['gone'], liabilities: ['l1'], goals: [] });
  });
});
