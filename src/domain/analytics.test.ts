import { describe, expect, it } from 'vitest';
import {
  computeBurnRate,
  computeDailySpendSeries,
  computeFrequentExpenseAmounts,
  filterTransactionsByRange,
} from './analytics';
import type { Transaction } from './types';

const WALLET_ID = '11111111-1111-4111-8111-111111111111';

function makeTx(id: string, occurredAt: string, amountMinor: number, type: Transaction['type'] = 'expense'): Transaction {
  return {
    id,
    userId: null,
    walletId: WALLET_ID,
    transferWalletId: null,
    type,
    amountMinor,
    expression: null,
    category: 'Food',
    note: '',
    occurredAt,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    deletedAt: null,
    syncStatus: 'synced',
  };
}

describe('analytics selectors (time ranges, trends, burn rate)', () => {
  const txs: Transaction[] = [
    makeTx('a1', '2026-05-10T10:00:00.000Z', 70_000), // today (Tk 700)
    makeTx('a2', '2026-05-08T10:00:00.000Z', 70_000), // 2 days ago (Tk 700)
    makeTx('a3', '2026-05-01T10:00:00.000Z', 50_000), // 9 days ago (in 30d, outside 7d)
    makeTx('a4', '2026-03-01T10:00:00.000Z', 90_000), // > 30d ago (only in all)
  ];

  it('filters transactions cleanly by today, 7d, 30d, and all', () => {
    expect(filterTransactionsByRange(txs, WALLET_ID, 'today', '2026-05-10')).toHaveLength(1);
    expect(filterTransactionsByRange(txs, WALLET_ID, '7d', '2026-05-10')).toHaveLength(2);
    expect(filterTransactionsByRange(txs, WALLET_ID, '30d', '2026-05-10')).toHaveLength(3);
    expect(filterTransactionsByRange(txs, WALLET_ID, 'all', '2026-05-10')).toHaveLength(4);
  });

  it('builds a 7-day daily spend trend series with zero-filled days', () => {
    const series = computeDailySpendSeries(txs, WALLET_ID, 7, '2026-05-10');
    expect(series).toHaveLength(7);
    expect(series[0]?.dateIso).toBe('2026-05-04');
    expect(series[4]?.dateIso).toBe('2026-05-08');
    expect(series[4]?.expenseMinor).toBe(70_000);
    expect(series[6]?.dateIso).toBe('2026-05-10');
    expect(series[6]?.expenseMinor).toBe(70_000);
  });

  it('computes burn rate accurately for both established and brand-new wallets', () => {
    // Established wallet (7 active days): 140,000 / 7 = 20,000/day -> 50 days left
    const burn = computeBurnRate(1_000_000, txs, WALLET_ID, '2026-05-10', 7, '2026-05-01');
    expect(burn.windowDays).toBe(7);
    expect(burn.avgDailySpendMinor).toBe(20_000);
    expect(burn.projectedDaysLeft).toBe(50);

    // 1-day-old wallet created today: 70,000 / 1 = 70,000/day -> 14 days left (NOT 7x inflated!)
    const dayOneBurn = computeBurnRate(1_000_000, txs, WALLET_ID, '2026-05-10', 7, '2026-05-10');
    expect(dayOneBurn.windowDays).toBe(1);
    expect(dayOneBurn.avgDailySpendMinor).toBe(70_000);
    expect(dayOneBurn.projectedDaysLeft).toBe(14);

    const zeroBalance = computeBurnRate(0, txs, WALLET_ID, '2026-05-10', 7);
    expect(zeroBalance.projectedDaysLeft).toBe(0);
  });

  it('derives top frequent expense amounts for 1-tap calculator chips', () => {
    const frequent = computeFrequentExpenseAmounts(txs, WALLET_ID, 2);
    // 70_000 appears twice; 50_000 is more recent than 90_000
    expect(frequent).toEqual([70_000, 50_000]);
  });
});
