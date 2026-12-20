import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GuestMergeModal } from '@/components/GuestMergeModal';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

export function GuestImport() {
  const { user } = useSpendly();
  const [open, setOpen] = useState(false);
  const t = useSpendlyTheme();
  if (!user) return null;

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 48, justifyContent: 'center' }}
        onPress={() => setOpen(true)}
      >
        <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13.5 }}>
          Review &amp; merge offline guest data
        </Text>
      </Pressable>
      <GuestMergeModal manualOpen={open} onManualClose={() => setOpen(false)} />
    </View>
  );
}
