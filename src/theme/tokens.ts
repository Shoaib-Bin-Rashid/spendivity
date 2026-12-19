import React, { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';

export type ThemePreference = 'system' | 'dark' | 'light';

export interface SpendlyPalette {
  bg: string;
  surface: string;
  surfaceElevated: string;
  walletBg: string;
  keyBg: string;
  keyOpBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  income: string;
  incomeBg: string;
  expense: string;
  expenseBg: string;
  warning: string;
  warningBg: string;
  isDark: boolean;
}

export const DARK_PALETTE: SpendlyPalette = {
  bg: '#000000',
  surface: '#16171A',
  surfaceElevated: '#222429',
  walletBg: '#16181C',
  keyBg: '#23252A',
  keyOpBg: '#14291F',
  border: 'rgba(255, 255, 255, 0.09)',
  textPrimary: '#F5F7FA',
  textSecondary: 'rgba(235, 235, 245, 0.65)',
  textMuted: 'rgba(235, 235, 245, 0.45)',
  accent: '#10B981',
  income: '#30D158',
  incomeBg: 'rgba(48, 209, 88, 0.14)',
  expense: '#FF6B6B',
  expenseBg: 'rgba(255, 107, 107, 0.14)',
  warning: '#F59E0B',
  warningBg: 'rgba(245, 158, 11, 0.14)',
  isDark: true,
};

export const LIGHT_PALETTE: SpendlyPalette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceElevated: '#EEF2F6',
  walletBg: '#E1F8E9',
  keyBg: '#EFEFEF',
  keyOpBg: '#D0F7E0',
  border: '#DDE3EC',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#596676',
  accent: '#08754B',
  income: '#059669',
  incomeBg: 'rgba(5, 150, 105, 0.12)',
  expense: '#E11D48',
  expenseBg: 'rgba(225, 29, 72, 0.12)',
  warning: '#D97706',
  warningBg: 'rgba(217, 119, 6, 0.12)',
  isDark: false,
};

interface ThemePreferenceContextValue {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
}

export const ThemePreferenceContext = createContext<ThemePreferenceContextValue>({
  preference: 'system',
  setPreference: () => {},
});

export function useThemePreference(): ThemePreferenceContextValue {
  return useContext(ThemePreferenceContext);
}

export function useSpendlyTheme(): SpendlyPalette {
  const systemScheme = useColorScheme();
  const { preference } = useContext(ThemePreferenceContext);

  if (preference === 'light') return LIGHT_PALETTE;
  if (preference === 'dark') return DARK_PALETTE;
  return systemScheme === 'light' ? LIGHT_PALETTE : DARK_PALETTE;
}
