import { NativeModules, Platform } from 'react-native';

export interface HomeWidgetSnapshot {
  walletName: string;
  balanceText: string;
  badgeText: string;
  leftLabel: string;
  leftValue: string;
  rightLabel: string;
  rightValue: string;
}

interface SpendlyWidgetNative {
  updateWidget: (
    walletName: string,
    balanceText: string,
    badgeText: string,
    leftLabel: string,
    leftValue: string,
    rightLabel: string,
    rightValue: string
  ) => void;
}

/** Always send a generic redacted snapshot until native launcher privacy has
 * been verified. Also overwrites any snapshot in older native builds. */
export function refreshPrivateHomeWidget(): void {
  if (Platform.OS !== 'android') return;
  const nativeMod = NativeModules.SpendlyWidget as SpendlyWidgetNative | undefined;
  if (!nativeMod || typeof nativeMod.updateWidget !== 'function') return;
  try {
    nativeMod.updateWidget('Spendivity','••••','Private','SPENT TODAY','••••','DAILY BUDGET','••••');
  } catch {
    // Never interrupt the app when the optional native module is unavailable.
  }
}
