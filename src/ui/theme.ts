import { useColorScheme } from 'react-native';

import type { AssetClass } from '@/engine/types';
import { useApp } from '@/store';

const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#F5F6FA',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF0F6',
  surfacePressed: '#E4E7F0',
  text: '#16172B',
  textDim: '#5F6378',
  textFaint: '#8C90A4',
  border: 'rgba(11,11,11,0.08)',
  grid: '#E7E7E7',
  axis: '#C2C2C2',
  primary: '#4B44D6',
  primaryText: '#FFFFFF',
  primarySoft: '#ECEBFF',
  accent: '#0E9F6E',
  good: '#0AAC23',
  goodText: '#006C10',
  warning: '#FBB315',
  serious: '#F18A59',
  critical: '#DC3C3D',
  criticalText: '#B42324',
  overlay: 'rgba(14,15,30,0.45)',
  heroFrom: '#4B44D6',
  heroTo: '#7B4FE0',
  shadow: 'rgba(30,32,70,0.10)',
};

const dark: typeof light = {
  scheme: 'dark',
  bg: '#0E0F14',
  surface: '#191A21',
  surfaceAlt: '#22232C',
  surfacePressed: '#2B2C37',
  text: '#EFEFF4',
  textDim: '#A3A6B8',
  textFaint: '#73768A',
  border: 'rgba(255,255,255,0.08)',
  grid: '#303030',
  axis: '#474747',
  primary: '#8D87F5',
  primaryText: '#0E0F14',
  primarySoft: '#26254A',
  accent: '#34D399',
  good: '#0AAC23',
  goodText: '#53C556',
  warning: '#FBB315',
  serious: '#F18A59',
  critical: '#DC3C3D',
  criticalText: '#F07A7A',
  overlay: 'rgba(0,0,0,0.6)',
  heroFrom: '#3A34B8',
  heroTo: '#5E37B5',
  shadow: 'rgba(0,0,0,0.4)',
};

export type Theme = typeof light & { series: Record<AssetClass, string>; seriesList: string[] };

/**
 * Categorical slots, validated with the dataviz validator (adjacent + donut wrap-around) in both modes.
 * Order: equity, realEstate, cash, gold, alternatives, debt — do not reorder without re-validating.
 */
const SERIES_LIGHT = ['#257DE0', '#F47230', '#00B894', '#F2A600', '#EE7FAC', '#008A17', '#6A4CE2', '#EC4647'];
const SERIES_DARK = ['#338CED', '#E76624', '#00A888', '#D28E05', '#E24D8B', '#0AAC23', '#9887EF', '#EB6263'];

function withSeries(base: typeof light, list: string[]): Theme {
  return {
    ...base,
    seriesList: list,
    series: { equity: list[0], realEstate: list[1], cash: list[2], gold: list[3], alternatives: list[4], debt: list[5] },
  };
}

export const LIGHT = withSeries(light, SERIES_LIGHT);
export const DARK = withSeries(dark, SERIES_DARK);

export function useTheme(): Theme {
  const sys = useColorScheme();
  const pref = useApp((s) => s.settings.theme);
  const mode = pref === 'system' ? (sys ?? 'light') : pref;
  return mode === 'dark' ? DARK : LIGHT;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

export const font = {
  hero: { fontSize: 34, fontWeight: '700' as const, letterSpacing: -0.5 },
  h1: { fontSize: 26, fontWeight: '700' as const, letterSpacing: -0.3 },
  h2: { fontSize: 20, fontWeight: '700' as const },
  h3: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  small: { fontSize: 13, fontWeight: '400' as const },
  tiny: { fontSize: 11, fontWeight: '500' as const, letterSpacing: 0.3 },
  num: { fontVariant: ['tabular-nums' as const] },
};
