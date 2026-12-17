import { useColorScheme } from 'react-native';
import { useSettings } from '../store/settings';

export type Palette = {
  dark: boolean;
  bg: string;
  bgElevated: string;
  card: string;
  cardBorder: string;
  text: string;
  textDim: string;
  textFaint: string;
  accent: string;
  accentSoft: string;
  green: string;
  greenSoft: string;
  red: string;
  redSoft: string;
  amber: string;
  amberSoft: string;
  blue: string;
  blueSoft: string;
  separator: string;
  input: string;
};

const dark: Palette = {
  dark: true,
  bg: '#0B0E14',
  bgElevated: '#111621',
  card: '#151B27',
  cardBorder: '#212A3B',
  text: '#ECF0F7',
  textDim: '#9AA6BC',
  textFaint: '#5F6B82',
  accent: '#3D8BFF',
  accentSoft: 'rgba(61,139,255,0.16)',
  green: '#2FD07F',
  greenSoft: 'rgba(47,208,127,0.15)',
  red: '#FF5D6C',
  redSoft: 'rgba(255,93,108,0.15)',
  amber: '#FFB547',
  amberSoft: 'rgba(255,181,71,0.15)',
  blue: '#5AC8FA',
  blueSoft: 'rgba(90,200,250,0.15)',
  separator: '#1E2635',
  input: '#0F141D',
};

const light: Palette = {
  dark: false,
  bg: '#F3F5F9',
  bgElevated: '#FFFFFF',
  card: '#FFFFFF',
  cardBorder: '#E3E8F0',
  text: '#111827',
  textDim: '#5B6478',
  textFaint: '#9AA3B5',
  accent: '#1F6FEB',
  accentSoft: 'rgba(31,111,235,0.10)',
  green: '#12A15A',
  greenSoft: 'rgba(18,161,90,0.12)',
  red: '#E0344A',
  redSoft: 'rgba(224,52,74,0.10)',
  amber: '#C77700',
  amberSoft: 'rgba(199,119,0,0.12)',
  blue: '#0A84C8',
  blueSoft: 'rgba(10,132,200,0.10)',
  separator: '#E7EBF2',
  input: '#F1F4F8',
};

export function usePalette(): Palette {
  const system = useColorScheme();
  const theme = useSettings((s) => s.theme);
  const isDark = theme === 'system' ? system !== 'light' : theme === 'dark';
  return isDark ? dark : light;
}

export const radius = { sm: 8, md: 12, lg: 16, xl: 22 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const mono = 'monospace';
