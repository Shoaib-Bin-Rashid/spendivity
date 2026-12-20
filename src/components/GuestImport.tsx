import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { GuestMergeModal } from '@/components/GuestMergeModal';
import { listLocalTransactions, listLocalWallets } from '@/data/sqlite';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

export function GuestImport() {
  const { user, lastSyncedAt } = useSpendly();
  const [open, setOpen] = useState(false);
  const [guestInfo, setGuestInfo] = useState<{ wallets: number; txs: number } | null>(null);
  const t = useSpendlyTheme();

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void Promise.all([listLocalWallets(null), listLocalTransactions(null)])
      .then(([gw, gt]) => {
        if (cancelled) return;
        const activeW = gw.filter((w) => !w.deletedAt && !w.archived).length;
        const activeT = gt.filter((x) => !x.deletedAt).length;
        setGuestInfo({ wallets: activeW, txs: activeT });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, lastSyncedAt, open]);

  if (!user) return null;

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        style={{ minHeight: 48, justifyContent: 'center' }}
        onPress={() => setOpen(true)}
      >
        <Text style={{ color: t.accent, fontWeight: '700', fontSize: 13.5 }}>
          {guestInfo && guestInfo.wallets > 0
            ? `Sync / merge offline device wallets (${guestInfo.wallets} wallet${guestInfo.wallets === 1 ? '' : 's'} · ${guestInfo.txs} entries)`
            : 'Review & merge offline guest data'}
        </Text>
      </Pressable>
      <GuestMergeModal manualOpen={open} onManualClose={() => setOpen(false)} />
    </View>
  );
}
