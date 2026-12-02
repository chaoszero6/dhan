import { formatINRShort } from './format';
import type { FinancialState } from './state';

export interface HealthComponent {
  key: string;
  label: string;
  score: number; // 0..100
  weight: number;
  status: 'good' | 'ok' | 'bad';
  detail: string;
}

const clamp = (x: number) => Math.max(0, Math.min(100, x));

function status(score: number): HealthComponent['status'] {
  return score >= 75 ? 'good' : score >= 40 ? 'ok' : 'bad';
}

export function healthScore(s: FinancialState): { total: number; grade: string; components: HealthComponent[] } {
  const c: HealthComponent[] = [];
  const sr = clamp((s.savingsRatePct / 25) * 100);
  c.push({ key: 'savings', label: 'Savings rate', weight: 20, score: sr, status: status(sr), detail: `${Math.round(s.savingsRatePct)}% of income saved (aim for 20–30%).` });

  const em = clamp((s.emergencyMonths / 6) * 100);
  c.push({ key: 'emergency', label: 'Emergency fund', weight: 20, score: em, status: status(em), detail: `${s.emergencyMonths.toFixed(1)} months of essentials covered (target 6).` });

  const dti = s.monthlyIncome > 0 ? (s.monthlyEmi / s.monthlyIncome) * 100 : 0;
  const dtiScore = dti <= 20 ? 100 : dti <= 30 ? 80 : dti <= 40 ? 55 : dti <= 50 ? 30 : 5;
  c.push({ key: 'debt', label: 'EMI burden', weight: 15, score: dtiScore, status: status(dtiScore), detail: `EMIs take ${Math.round(dti)}% of income (keep under 30–40%).` });

  const needTerm = s.dependents > 0;
  const termTarget = s.annualIncome * 10;
  const termScore = needTerm ? clamp((s.termCover / Math.max(1, termTarget)) * 100) : 100;
  const healthTarget = s.dependents > 1 ? 1000000 : 500000;
  const healthScoreV = clamp((s.healthCover / healthTarget) * 100);
  const ins = needTerm ? termScore * 0.55 + healthScoreV * 0.45 : healthScoreV;
  c.push({
    key: 'insurance',
    label: 'Insurance',
    weight: 15,
    score: ins,
    status: status(ins),
    detail: `${needTerm ? `Term cover ${formatINRShort(s.termCover)} of ${formatINRShort(termTarget)} needed. ` : ''}Health cover ${formatINRShort(s.healthCover)} of ${formatINRShort(healthTarget)}+.`,
  });

  const hi = s.highInterestDebt.reduce((a, d) => a + d.outstanding, 0);
  const hiScore = hi === 0 ? 100 : clamp(100 - (hi / Math.max(1, s.monthlyIncome)) * 25);
  c.push({ key: 'costly_debt', label: 'Costly debt', weight: 10, score: hiScore, status: status(hiScore), detail: hi === 0 ? 'No credit card or personal loan dues. 👍' : `₹${Math.round(hi).toLocaleString('en-IN')} in high-interest debt.` });

  const drift = s.drift.reduce((a, d) => a + Math.abs(d.drift), 0) / 2;
  const hasFin = s.drift.some((d) => d.value > 0);
  const divScore = hasFin ? clamp(100 - drift * 2) : 30;
  c.push({ key: 'allocation', label: 'Diversification', weight: 10, score: divScore, status: status(divScore), detail: hasFin ? `Portfolio is ${Math.round(drift)}% away from your target mix.` : 'Add your investments to measure diversification.' });

  const g = s.goals.filter((x) => x.goal.kind !== 'emergency');
  const goalScore = g.length ? clamp(g.reduce((a, x) => a + x.progressPct, 0) / g.length + 30) : 40;
  c.push({ key: 'goals', label: 'Goal planning', weight: 10, score: goalScore, status: status(goalScore), detail: g.length ? `${g.length} goals, ${Math.round(g.reduce((a, x) => a + x.progressPct, 0) / g.length)}% funded on average.` : 'Set goals so every rupee has a job.' });

  const total = Math.round(c.reduce((a, x) => a + (x.score * x.weight) / 100, 0));
  const grade = total >= 80 ? 'Excellent' : total >= 65 ? 'Good' : total >= 45 ? 'Needs work' : 'At risk';
  return { total, grade, components: c };
}
