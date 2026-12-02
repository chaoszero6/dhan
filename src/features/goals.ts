import type { GoalKind } from '@/engine/types';

export const GOAL_KINDS: { value: GoalKind; label: string; icon: string; cost: number; years: number; inflation: number }[] = [
  { value: 'house', label: 'House down-payment', icon: '🏠', cost: 2000000, years: 5, inflation: 7 },
  { value: 'car', label: 'Car', icon: '🚗', cost: 800000, years: 3, inflation: 5 },
  { value: 'education', label: 'Child education', icon: '🎓', cost: 2500000, years: 15, inflation: 10 },
  { value: 'marriage', label: 'Marriage', icon: '💍', cost: 1500000, years: 10, inflation: 7 },
  { value: 'retirement', label: 'Retirement', icon: '🏖️', cost: 30000000, years: 25, inflation: 6 },
  { value: 'travel', label: 'Travel', icon: '✈️', cost: 200000, years: 1, inflation: 6 },
  { value: 'emergency', label: 'Emergency fund', icon: '🛟', cost: 300000, years: 1, inflation: 0 },
  { value: 'other', label: 'Something else', icon: '⭐', cost: 500000, years: 5, inflation: 6 },
];
