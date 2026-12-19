import { describe, expect, it } from 'vitest';
import { computeUnderBudgetStreak, inferCategoryForAmount } from './habits';
import type { Transaction, Wallet } from './types';

const WALLET: Wallet = {
  id: '11111111-1111-4111-8111-111111111111',
  userId: null,
  name: 'Main Wallet',
  kind: 'main',
  currencyCode: 'BDT',
  budgetStartDate: '2026-05-01',
  budgetEndDate: '2026-05-30',
  isDefault: true,
  createdAt: '2026-05-01T00:00:00.000Z',
  updatedAt: '2026-05-01T00:00:00.000Z',
  deletedAt: null,
  syncStatus: 'synced',
};

function makeExpense(id: string, occurredAt: string, amountMinor: number, category = 'Food'): Transaction {
  return {
    id,
    userId: null,
    walletId: WALLET.id,
    transferWalletId: null,
    type: 'expense',
    amountMinor,
    expression: null,
    category,
    note: '',
    occurredAt,
    createdAt: occurredAt,
    updatedAt: occurredAt,
    deletedAt: null,
    syncStatus: 'synced',
  };
}

describe('habit loop & smart category memory', () => {
  it('computes consecutive under-budget streak bounded by budgetStartDate', () => {
    const txs: Transaction[] = [
      makeExpense('a1', '2026-05-02T10:00:00.000Z', 70_000), // over 50_000 limit
      makeExpense('a2', '2026-05-03T10:00:00.000Z', 40_000), // under
      makeExpense('a3', '2026-05-04T10:00:00.000Z', 30_000), // under
      makeExpense('a4', '2026-05-05T10:00:00.000Z', 20_000), // under (today)
    ];

    // Days 05, 04, 03 are all <= 50,000; day 02 broke streak -> 3 days
    expect(computeUnderBudgetStreak(WALLET, txs, 50_000, '2026-05-05')).toEqual({
      days: 3,
      todayUnderBudget: true,
    });

    // If today exceeds limit -> 0 days
    const overToday = [
      ...txs,
      makeExpense('a5', '2026-05-05T14:00:00.000Z', 40_000),
    ];
    expect(computeUnderBudgetStreak(WALLET, overToday, 50_000, '2026-05-05', 50_000)).toEqual({
      days: 0,
      todayUnderBudget: false,
    });

    // After budgetEndDate -> 0 days (never inflates post-period)
    expect(computeUnderBudgetStreak(WALLET, txs, 50_000, '2026-06-05', 50_000)).toEqual({
      days: 0,
      todayUnderBudget: false,
    });

    // End-of-period allowance spike must not retroactively rewrite past overspend days
    expect(computeUnderBudgetStreak(WALLET, txs, 200_000, '2026-05-05', 50_000)).toEqual({
      days: 3,
      todayUnderBudget: true,
    });
  });

  it('infers the most frequent non-General category for repeated amounts', () => {
    const txs: Transaction[] = [
      makeExpense('c1', '2026-05-01T08:00:00.000Z', 8_000, 'Coffee'),
      makeExpense('c2', '2026-05-02T08:00:00.000Z', 8_000, 'Coffee'),
      makeExpense('c3', '2026-05-03T08:00:00.000Z', 8_000, 'Transport'),
      makeExpense('c4', '2026-05-04T08:00:00.000Z', 5_000, 'General'),
    ];

    expect(inferCategoryForAmount(8_000, txs, WALLET.id)).toBe('Coffee');
    expect(inferCategoryForAmount(5_000, txs, WALLET.id)).toBeNull();
    expect(inferCategoryForAmount(99_900, txs, WALLET.id)).toBeNull();
  });
});
