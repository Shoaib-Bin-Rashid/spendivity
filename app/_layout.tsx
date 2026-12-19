import {DraftMemory} from '@/components/DraftMemory';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PinLockGate } from '@/components/PinLockGate';
import { SpendlyProvider } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

function RootNavigator() {
  const theme = useSpendlyTheme();
  return (
    <DraftMemory><PinLockGate>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" />
      </Stack>
    </PinLockGate></DraftMemory>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SpendlyProvider>
        <RootNavigator />
      </SpendlyProvider>
    </SafeAreaProvider>
  );
}
