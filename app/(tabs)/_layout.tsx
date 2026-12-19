import { Stack } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { OnboardingSetup } from '@/components/OnboardingSetup';
import { usePreferences } from '@/components/Preferences';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

export default function TabsLayout() {
  const theme = useSpendlyTheme();
  const {
    value: { reducedMotion },
  } = usePreferences();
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
    return <OnboardingSetup />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.bg },
        animation: reducedMotion ? 'none' : 'slide_from_bottom',
        animationDuration: 260,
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
      <Stack.Screen name="wallets" options={{ title: 'Wallets' }} />
      <Stack.Screen name="analytics" options={{ title: 'Insights' }} />
    </Stack>
  );
}
