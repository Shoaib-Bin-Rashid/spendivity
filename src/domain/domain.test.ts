import { describe, expect, it } from 'vitest';
import {
  appendCalculatorToken,
  evaluateExpressionToMinor,
  formatExpressionForDisplay,
} from './calculator';
import {
  computeExpenseCategoryBreakdown,
  computeWalletBalanceMinor,
  computeWalletMetrics,
} from './ledger';
import {
  addDaysToIsoDate,
  daysBetweenIsoDates,
  formatMinor,
  isValidCalendarIsoDate,
  parseAmountToMinor,
} from './money';
import type { Transaction, Wallet } from './types';

describe('money utilities (zero floating-point)', () => {
  it('parses decimal amounts including leading decimals without float drift', () => {
    expect(parseAmountToMinor('0.10')).toBe(10);
    expect(parseAmountToMinor('.5')).toBe(50);
    expect(parseAmountToMinor('.50')).toBe(50);
    expect(parseAmountToMinor('.05')).toBe(5);
    expect(parseAmountToMinor('19.99')).toBe(1999);
    expect(parseAmountToMinor('12450')).toBe(1_245_000);
    expect(parseAmountToMinor('80.5')).toBe(8050);
    expect(parseAmountToMinor('12.345')).toBeNull();
    expect(parseAmountToMinor('.')).toBeNull();
    expect(parseAmountToMinor('abc')).toBeNull();
  });

  it('formats minor units using ASCII Tk prefix', () => {
    expect(formatMinor(1_245_000)).toBe('Tk 12,450.00');
    expect(formatMinor(8000, 'BDT', { hideZeroDecimals: true })).toBe('Tk 80');
    expect(formatMinor(-8050, 'BDT')).toBe('-Tk 80.50');
    expect(formatMinor(5000, 'BDT', { showSign: true, hideZeroDecimals: true })).toBe('+Tk 50');
  });

  it('handles calendar date math and rejects impossible calendar dates', () => {
    expect(addDaysToIsoDate('2026-01-01', 29)).toBe('2026-01-30');
    expect(daysBetweenIsoDates('2026-01-01', '2026-01-30')).toBe(29);
    expect(isValidCalendarIsoDate('2026-02-28')).toBe(true);
    expect(isValidCalendarIsoDate('2024-02-29')).toBe(true);
    expect(isValidCalendarIsoDate('2026-02-29')).toBe(false);
    expect(isValidCalendarIsoDate('2026-02-31')).toBe(false);
    expect(isValidCalendarIsoDate('2026-13-01')).toBe(false);
  });
});

describe('calculator engine (exact BigInt rationals)', () => {
  it('evaluates Shoaib quick-entry example 60+20 = 80 with cleanedExpression', () => {
    expect(evaluateExpressionToMinor('60+20')).toEqual({
      ok: true,
      minor: 8000,
      hasOperator: true,
      cleanedExpression: '60+20',
    });
  });

  it('respects operator precedence and decimals', () => {
    expect(evaluateExpressionToMinor('60+20*3')).toEqual({
      ok: true,
      minor: 12000,
      hasOperator: true,
      cleanedExpression: '60+20*3',
    });
    expect(evaluateExpressionToMinor('100/4+12.50')).toEqual({
      ok: true,
      minor: 3750,
      hasOperator: true,
      cleanedExpression: '100/4+12.50',
    });
  });

  it('preserves exact rational precision on chained * and / (1/3*3 = 1.00)', () => {
    expect(evaluateExpressionToMinor('1/3*3')).toEqual({
      ok: true,
      minor: 100,
      hasOperator: true,
      cleanedExpression: '1/3*3',
    });
    expect(evaluateExpressionToMinor('0.01/3*3')).toEqual({
      ok: true,
      minor: 1,
      hasOperator: true,
      cleanedExpression: '0.01/3*3',
    });
  });

  it('tolerates and strips trailing operators for live preview and DB persistence', () => {
    expect(evaluateExpressionToMinor('60+')).toEqual({
      ok: true,
      minor: 6000,
      hasOperator: false,
      cleanedExpression: '60',
    });
    expect(evaluateExpressionToMinor('60+20+')).toEqual({
      ok: true,
      minor: 8000,
      hasOperator: true,
      cleanedExpression: '60+20',
    });
  });

  it('rejects divide-by-zero, non-positive, and overflow results', () => {
    expect(evaluateExpressionToMinor('100/0')).toEqual({
      ok: false,
      error: 'divide_by_zero',
    });
    expect(evaluateExpressionToMinor('50-80')).toEqual({
      ok: false,
      error: 'non_positive',
    });
    expect(evaluateExpressionToMinor('60-20*3')).toEqual({
      ok: false,
      error: 'non_positive',
    });
    expect(evaluateExpressionToMinor('999999999*9999')).toEqual({
      ok: false,
      error: 'overflow',
    });
  });

  it('enforces clean keypad state transitions', () => {
    let expr = '';
    for (const token of ['6', '0', '+', '+', '2', '0', '.', '5', '5', '9'] as const) {
      expr = appendCalculatorToken(expr, token);
    }
    expect(expr).toBe('60+20.55');
    expect(formatExpressionForDisplay(expr)).toBe('60 + 20.55');
  });
});

describe('ledger & wallet duration metrics (EGM hardened)', () => {
  const walletA: Wallet = {
    id: '11111111-1111-4111-8111-111111111111',
    userId: null,
    name: 'Main Wallet',
    kind: 'main',
    currencyCode: 'BDT',
    budgetStartDate: '2026-05-01',
    budgetEndDate: '2026-05-20',
    isDefault: true,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
  };

  const walletBId = '22222222-2222-4222-8222-222222222222';

  const makeTx = (overrides: Partial<Transaction> & { id: string }): Transaction => ({
    userId: null,
    walletId: walletA.id,
    transferWalletId: null,
    type: 'expense',
    amountMinor: 10_000,
    expression: null,
    category: 'General',
    note: '',
    occurredAt: '2026-05-01T10:00:00.000Z',
    createdAt: '2026-05-01T10:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
    ...overrides,
  });

  const txs: Transaction[] = [
    makeTx({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      type: 'income',
      amountMinor: 1_200_000, // Tk 12,000
      category: 'Opening Balance',
      occurredAt: '2026-05-01T08:00:00.000Z',
    }),
    makeTx({
      id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      type: 'expense',
      amountMinor: 8_000, // Tk 80
      expression: '60+20',
      category: 'Food',
      note: 'Coffee',
      occurredAt: '2026-05-01T10:00:00.000Z',
    }),
    makeTx({
      id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      type: 'transfer',
      transferWalletId: walletBId,
      amountMinor: 100_000, // Tk 1,000 moved out to wallet B
      category: 'Transfer',
      note: 'To bKash',
      occurredAt: '2026-05-01T11:00:00.000Z',
    }),
    makeTx({
      id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      type: 'expense',
      amountMinor: 50_000, // Soft-deleted, must be ignored
      category: 'Shopping',
      deletedAt: '2026-05-01T12:05:00.000Z',
    }),
  ];

  it('derives balances accurately across income, expense, transfer, and soft deletes', () => {
    expect(computeWalletBalanceMinor(walletA.id, txs)).toBe(1_092_000);
    expect(computeWalletBalanceMinor(walletBId, txs)).toBe(100_000);
  });

  it('computes period-netted daily budget & remaining days accurately', () => {
    const metrics = computeWalletMetrics(walletA, txs, '2026-05-01');
    expect(metrics.totalDurationDays).toBe(20);
    expect(metrics.remainingDays).toBe(20);
    expect(metrics.todayExpenseMinor).toBe(8_000);
    // Period pool = 12,000 - 1,000 transfer out = 11,000 / 20 = Tk 550
    expect(metrics.avgDailyBudgetMinor).toBe(55_000);
    expect(metrics.avgDailyBudgetLeftMinor).toBe(54_600);
    expect(metrics.status).toBe('on_track');
  });

  it('prevents avgDailyBudgetMinor drift after resetting budget duration for a new cycle', () => {
    const month2Wallet: Wallet = {
      ...walletA,
      budgetStartDate: '2026-06-01',
      budgetEndDate: '2026-06-30',
    };
    const cycleTxs: Transaction[] = [
      // Month 1: +30,000 and -30,000 spent -> 0 carry-over
      makeTx({
        id: '10000000-0000-4000-8000-000000000001',
        type: 'income',
        amountMinor: 3_000_000,
        occurredAt: '2026-05-01T08:00:00.000Z',
      }),
      makeTx({
        id: '10000000-0000-4000-8000-000000000002',
        type: 'expense',
        amountMinor: 3_000_000,
        occurredAt: '2026-05-15T08:00:00.000Z',
      }),
      // Month 2: +30,000 salary -> avg daily budget must be Tk 1,000, NOT Tk 2,000
      makeTx({
        id: '10000000-0000-4000-8000-000000000003',
        type: 'income',
        amountMinor: 3_000_000,
        occurredAt: '2026-06-01T08:00:00.000Z',
      }),
    ];
    const metrics = computeWalletMetrics(month2Wallet, cycleTxs, '2026-06-01');
    expect(metrics.avgDailyBudgetMinor).toBe(100_000); // Tk 1,000/day
  });

  it('evaluates start-of-day pace status accurately without false tight or false on_track', () => {
    // Last day with Tk 1,000 morning balance, spending Tk 600 (60%) must still be on_track
    const lastDayTxs: Transaction[] = [
      makeTx({
        id: '20000000-0000-4000-8000-000000000001',
        type: 'income',
        amountMinor: 100_000,
        occurredAt: '2026-05-20T08:00:00.000Z',
      }),
      makeTx({
        id: '20000000-0000-4000-8000-000000000002',
        type: 'expense',
        amountMinor: 60_000,
        occurredAt: '2026-05-20T12:00:00.000Z',
      }),
    ];
    const lastDayMetrics = computeWalletMetrics(walletA, lastDayTxs, '2026-05-20');
    expect(lastDayMetrics.remainingDays).toBe(1);
    expect(lastDayMetrics.status).toBe('on_track');

    // Tiny balance (20 minor) with 20 days left after spending today -> must be 'tight', NOT 'on_track'
    const tinyBalanceTxs: Transaction[] = [
      makeTx({
        id: '20000000-0000-4000-8000-000000000003',
        type: 'income',
        amountMinor: 500_020,
        occurredAt: '2026-05-01T08:00:00.000Z',
      }),
      makeTx({
        id: '20000000-0000-4000-8000-000000000004',
        type: 'expense',
        amountMinor: 500_000,
        occurredAt: '2026-05-01T12:00:00.000Z',
      }),
    ];
    const tinyMetrics = computeWalletMetrics(walletA, tinyBalanceTxs, '2026-05-01');
    expect(tinyMetrics.balanceMinor).toBe(20);
    expect(tinyMetrics.avgDailyBudgetLeftMinor).toBe(1);
    expect(tinyMetrics.status).toBe('tight');
  });

  it('clamps remainingDays cleanly for future start dates and expired periods', () => {
    const beforeStart = computeWalletMetrics(walletA, txs, '2026-04-20');
    expect(beforeStart.remainingDays).toBe(20);
    expect(beforeStart.isPeriodEnded).toBe(false);

    const afterEnd = computeWalletMetrics(walletA, txs, '2026-05-25');
    expect(afterEnd.remainingDays).toBe(1);
    expect(afterEnd.isPeriodEnded).toBe(true);
  });

  it('aggregates category breakdown ignoring soft-deleted entries', () => {
    const breakdown = computeExpenseCategoryBreakdown(txs, walletA.id);
    expect(breakdown).toEqual([
      { category: 'Food', totalMinor: 8_000, count: 1, sharePercent: 100 },
    ]);
  });
});
