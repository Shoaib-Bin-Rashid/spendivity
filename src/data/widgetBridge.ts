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

let lastSnapshotKey = '';

/**
 * Pushes the active wallet balance summary to the native Android Home-Screen Widget.
 * Safe no-op on Web, iOS, Expo Go, and unit tests.
 */
export function syncHomeWidget(snapshot: HomeWidgetSnapshot): void {
  if (Platform.OS !== 'android') return;
  const nativeMod = NativeModules.SpendlyWidget as SpendlyWidgetNative | undefined;
  if (!nativeMod || typeof nativeMod.updateWidget !== 'function') return;

  const key = [
    snapshot.walletName,
    snapshot.balanceText,
    snapshot.badgeText,
    snapshot.leftLabel,
    snapshot.leftValue,
    snapshot.rightLabel,
    snapshot.rightValue,
  ].join('\u0000');

  if (key === lastSnapshotKey) return;
  lastSnapshotKey = key;

  try {
    nativeMod.updateWidget(
      snapshot.walletName,
      snapshot.balanceText,
      snapshot.badgeText,
      snapshot.leftLabel,
      snapshot.leftValue,
      snapshot.rightLabel,
      snapshot.rightValue
    );
  } catch {
    // Never interrupt wallet rendering on widget bridge errors
  }
}
