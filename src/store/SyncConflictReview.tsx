import {resolutionKey} from '@/data/sync';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { formatMinor } from '@/domain/money';
import { z } from 'zod';
import { TransactionSchema, WalletSchema } from '@/domain/types';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import { useSpendlyTheme } from '@/theme/tokens';
import { useSpendly } from './SpendlyContext';

const record = z.union([WalletSchema, TransactionSchema]);
const schema = z.object({ revision: z.number().int().positive(), local: record, remote: record });

export function SyncConflictReview() {
  const { user, syncError, syncNow, wallets } = useSpendly();
  const palette = useSpendlyTheme();
  const [raw, setRaw] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setRaw('');
    setFailed(false);
    if (!user || !syncError?.startsWith('Sync conflict.')) return;
    let active = true;
    void getSyncMeta('conflict_' + user.id).then(value => {
      if (active && value) {JSON.parse(value);setRaw(value)}
    }).catch(() => setFailed(true));
    return () => { active = false; };
  }, [user, syncError]);
  if (!user || !syncError?.startsWith('Sync conflict.')) return null;
  if (failed) return <Text style={{ color: palette.expense }}>Cannot read conflict. Retry sync.</Text>;
  if (!raw) return null;
  const parsed = schema.safeParse(JSON.parse(raw));
  if (!parsed.success || parsed.data.local.userId !== user.id || parsed.data.remote.userId !== user.id) return null;
  const pair = parsed.data;
  const key=resolutionKey(user.id,pair.local);
  const name = (id: string) => wallets.find(w => w.id === id)?.name ?? id;
  return <View style={{ gap: 8 }}>
    <Text style={{ color: palette.textPrimary }}>Choose the version to keep on all devices.</Text>
    {(['local', 'remote'] as const).map(side => {
      const row = pair[side];
      const description = 'walletId' in row
        ? [name(row.walletId), row.transferWalletId && name(row.transferWalletId), row.type,
           formatMinor(row.amountMinor, wallets.find(w => w.id === row.walletId)?.currencyCode ?? ''), row.category, row.note, row.occurredAt]
        : [row.name, row.currencyCode, row.kind, row.budgetStartDate, row.budgetEndDate];
      return <Pressable key={side} accessibilityRole="button"
        style={{ minHeight: 48, padding: 12, backgroundColor: palette.surfaceElevated }}
        onPress={() => {
          setRaw('');
          void setSyncMeta(key, side + raw).then(syncNow).catch(() => setFailed(true));
        }}>
        <Text style={{ color: palette.textPrimary }}>Keep {side === 'local' ? 'this device' : 'cloud'} · {row.deletedAt ? 'Deleted' : 'Active'}</Text>
        <Text style={{ color: palette.textSecondary }}>{description.filter(Boolean).join(' · ')}</Text>
      </Pressable>;
    })}
  </View>;
}
