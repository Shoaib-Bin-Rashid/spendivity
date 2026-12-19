import { useEffect, useState } from 'react';
import { AccessibilityInfo, Easing } from 'react-native';
import { usePreferences } from '@/components/Preferences';

/**
 * Spendly Balanced Motion System
 * - Calculator input & local saving stay instant (never blocked by animations)
 * - Transform & opacity only (UI-thread GPU accelerated)
 * - Always degrades cleanly with OS + in-app reduced motion
 */
export const MOTION = {
  buttonPressMs: 100,
  txFeedbackMs: 150,
  dialogMs: 200,
  screenTransitionMs: 250,
  walletSwipeMs: 250,
  bottomSheetMs: 280,
  easeOut: Easing.bezier(0.22, 1, 0.36, 1),
  easeInOut: Easing.bezier(0.4, 0, 0.2, 1),
} as const;

export function useReducedMotion(): boolean {
  const {
    value: { reducedMotion },
  } = usePreferences();
  const [osReduced, setOsReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (typeof AccessibilityInfo?.isReduceMotionEnabled !== 'function') return;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setOsReduced(Boolean(enabled));
      })
      .catch(() => undefined);

    const sub =
      typeof AccessibilityInfo.addEventListener === 'function'
        ? AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
            if (mounted) setOsReduced(Boolean(enabled));
          })
        : null;

    return () => {
      mounted = false;
      sub?.remove();
    };
  }, []);

  return Boolean(reducedMotion || osReduced);
}
