import { Stack } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DesktopShell } from '@/components/DesktopShell';
import { GuestMergeModal } from '@/components/GuestMergeModal';
import { OnboardingSetup } from '@/components/OnboardingSetup';
import { useSpendly } from '@/store/SpendlyContext';
import { MOTION, useReducedMotion } from '@/theme/motion';
import { useSpendlyTheme } from '@/theme/tokens';

export default function TabsLayout() {
  const theme = useSpendlyTheme();
  const reducedMotion = useReducedMotion();
  const { ready, onboardingCompleted } = useSpendly();

  if (!ready) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: theme.bg,
        }}
      >
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  if (!onboardingCompleted) {
    return (
      <>
        <OnboardingSetup />
        <GuestMergeModal />
      </>
    );
  }

  return (
    <DesktopShell>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: reducedMotion ? 'none' : 'slide_from_right',
          animationDuration: MOTION.screenTransitionMs,
          gestureEnabled: true,
        }}
      >
        <Stack.Screen
          name="index"
          options={{
            title: 'Calculator',
            animation: 'none',
          }}
        />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="groups" options={{ title: 'Groups' }} />
        <Stack.Screen name="wallets" options={{ title: 'Wallets' }} />
        <Stack.Screen name="analytics" options={{ title: 'Dashboard' }} />
      </Stack>
      <GuestMergeModal />
    </DesktopShell>
  );
}
