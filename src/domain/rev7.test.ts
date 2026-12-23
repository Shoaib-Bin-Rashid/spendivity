import { describe, expect, it } from 'vitest';
import {
  adjustmentDelta,
  computeTransferDeltas,
  computeUsableCashEstimate,
  isRefundTransaction,
  REFUND_CATEGORY,
  selectRecentEligibleEntries,
  shouldFireGoalThreshold,
} from './rev7';
import type { Transaction, Wallet } from './types';

const bkash = { id: 'w-bkash', currencyCode: 'BDT', archived: false };
const cash = { id: 'w-cash', currencyCode: 'BDT', archived: false };
const bank = { id: 'w-bank', currencyCode: 'BDT', archived: false };
const usd = { id: 'w-usd', currencyCode: 'USD', archived: false };

function makeTx(overrides: Partial<Transaction> & Pick<Transaction, 'id' | 'walletId' | 'type' | 'amountMinor'>): Transaction {
  return {
    userId: null,
    transferWalletId: null,
    expression: null,
    category: 'Food',
    note: '',
    occurredAt: '2026-12-23T06:00:00.000Z',
    effectiveDate: '2026-12-23',
    createdAt: '2026-12-23T06:00:00.000Z',
    updatedAt: '2026-12-23T06:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
    ...overrides,
  };
}

function makeWallet(id: string, archived = false): Wallet {
  return {
    id,
    userId: null,
    name: id,
    kind: 'cash',
    currencyCode: 'BDT',
    budgetStartDate: '2026-12-01',
    budgetEndDate: '2026-12-31',
    timeZone: 'Asia/Dhaka',
    isDefault: false,
    archived,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
  };
}

describe('Rev 7 Personal Contracts (SP-*)', () => {
  it('SP-ADJ-01: computes signed adjustment deltas and no-op at unchanged balance', () => {
    expect(adjustmentDelta(50000, 50000)).toEqual({ deltaMinor: 0, direction: 'none', category: null });
    expect(adjustmentDelta(50000, 55000)).toEqual({
      deltaMinor: 5000,
      direction: 'increase',
      category: 'Balance adjustment · Increase',
    });
    expect(adjustmentDelta(50000, 42000)).toEqual({
      deltaMinor: -8000,
      direction: 'decrease',
      category: 'Balance adjustment · Decrease',
    });
  });

  it('SP-TRF-01: matches all four exact Tk 1,000 transfer + Tk 20 fee examples', () => {
    // 1. Blank/zero fee
    expect(computeTransferDeltas({ fromWallet: bkash, toWallet: cash, feeWallet: null, amountMinor: 100000, feeMinor: 0 })).toEqual({
      deltas: { 'w-bkash': -100000, 'w-cash': 100000 },
      expenseMinor: 0,
      earningsMinor: 0,
      effectiveFeeWalletId: null,
    });

    // 2. Fee from source (bKash)
    expect(computeTransferDeltas({ fromWallet: bkash, toWallet: cash, feeWallet: bkash, amountMinor: 100000, feeMinor: 2000 })).toEqual({
      deltas: { 'w-bkash': -102000, 'w-cash': 100000 },
      expenseMinor: 2000,
      earningsMinor: 0,
      effectiveFeeWalletId: 'w-bkash',
    });

    // 3. Fee from destination (Cash)
    expect(computeTransferDeltas({ fromWallet: bkash, toWallet: cash, feeWallet: cash, amountMinor: 100000, feeMinor: 2000 })).toEqual({
      deltas: { 'w-bkash': -100000, 'w-cash': 98000 },
      expenseMinor: 2000,
      earningsMinor: 0,
      effectiveFeeWalletId: 'w-cash',
    });

    // 4. Fee from third wallet (Bank)
    expect(computeTransferDeltas({ fromWallet: bkash, toWallet: cash, feeWallet: bank, amountMinor: 100000, feeMinor: 2000 })).toEqual({
      deltas: { 'w-bkash': -100000, 'w-cash': 100000, 'w-bank': -2000 },
      expenseMinor: 2000,
      earningsMinor: 0,
      effectiveFeeWalletId: 'w-bank',
    });

    // Rejects self transfer & cross-currency
    expect(() => computeTransferDeltas({ fromWallet: bkash, toWallet: bkash, feeWallet: null, amountMinor: 100000, feeMinor: 0 })).toThrow();
    expect(() => computeTransferDeltas({ fromWallet: bkash, toWallet: usd, feeWallet: null, amountMinor: 100000, feeMinor: 0 })).toThrow();
    expect(() => computeTransferDeltas({ fromWallet: bkash, toWallet: cash, feeWallet: usd, amountMinor: 100000, feeMinor: 2000 })).toThrow();
  });

  it('SP-BUD-01: computes usable cash, daily floor, shortfall, and settled reserve removal', () => {
    // Tk 6,000 cash, Tk 3,000 rent -> usable 3,000
    const withRent = computeUsableCashEstimate({
      todayIso: '2026-12-23',
      nextMoneyInDate: '2027-01-02',
      eligibleBalanceMinor: 600000,
      obligations: [
        { id: 'rent', amountMinor: 300000, dueDate: '2026-12-28', paid: false },
        { id: 'rent', amountMinor: 300000, dueDate: '2026-12-28', paid: false }, // deduplicated!
      ],
    });
    expect(withRent.status).toBe('ok');
    expect(withRent.daysUntilMoneyIn).toBe(10);
    expect(withRent.usableCashMinor).toBe(300000);
    expect(withRent.dailyBudgetMinor).toBe(30000);
    expect(withRent.showSecondaryLine).toBe(true);

    // Paid rent removes secondary line and keeps 300/day on remaining Tk 3,000!
    const settled = computeUsableCashEstimate({
      todayIso: '2026-12-23',
      nextMoneyInDate: '2027-01-02',
      eligibleBalanceMinor: 300000,
      obligations: [{ id: 'rent', amountMinor: 300000, dueDate: '2026-12-28', paid: true }],
    });
    expect(settled.usableCashMinor).toBe(300000);
    expect(settled.dailyBudgetMinor).toBe(30000);
    expect(settled.showSecondaryLine).toBe(false);

    // Tk 3,000 with Tk 1,200 reserved for 10 days -> Tk 180/day
    const res180 = computeUsableCashEstimate({
      todayIso: '2026-12-23',
      nextMoneyInDate: '2027-01-02',
      eligibleBalanceMinor: 300000,
      obligations: [{ id: 'bill', amountMinor: 120000, dueDate: null, paid: false }],
    });
    expect(res180.dailyBudgetMinor).toBe(18000);

    // Negative usable cash -> 0/day + shortfall
    const short = computeUsableCashEstimate({
      todayIso: '2026-12-23',
      nextMoneyInDate: '2027-01-02',
      eligibleBalanceMinor: 100000,
      obligations: [{ id: 'rent', amountMinor: 250000, dueDate: '2026-12-25', paid: false }],
    });
    expect(short.dailyBudgetMinor).toBe(0);
    expect(short.shortfallMinor).toBe(150000);

    // Same-day or missing date never divides by zero
    expect(computeUsableCashEstimate({ todayIso: '2026-12-23', nextMoneyInDate: '2026-12-23', eligibleBalanceMinor: 50000, obligations: [] }).status).toBe('date_reached');
    expect(computeUsableCashEstimate({ todayIso: '2026-12-23', nextMoneyInDate: null, eligibleBalanceMinor: 50000, obligations: [] }).status).toBe('missing_date');
  });

  it('SP-RFD-01 & SP-REC-01: separates refunds, fees, adjustments, archived wallets, and returns 3 newest eligible', () => {
    expect(isRefundTransaction({ type: 'income', category: REFUND_CATEGORY })).toBe(true);
    expect(isRefundTransaction({ type: 'expense', category: REFUND_CATEGORY })).toBe(false);

    const wallets = [makeWallet('w-1'), makeWallet('w-arch', true)];
    const txs: Transaction[] = [
      makeTx({ id: 't1', walletId: 'w-1', type: 'expense', amountMinor: 1000, occurredAt: '2026-12-20T01:00:00Z' }),
      makeTx({ id: 't2', walletId: 'w-1', type: 'expense', amountMinor: 2000, occurredAt: '2026-12-21T01:00:00Z' }),
      makeTx({ id: 't3', walletId: 'w-1', type: 'expense', amountMinor: 3000, occurredAt: '2026-12-22T01:00:00Z' }),
      makeTx({ id: 't4', walletId: 'w-1', type: 'expense', amountMinor: 4000, occurredAt: '2026-12-23T01:00:00Z' }),
      makeTx({ id: 't-arch', walletId: 'w-arch', type: 'expense', amountMinor: 5000, occurredAt: '2026-12-23T02:00:00Z' }),
      makeTx({ id: 't-fee', walletId: 'w-1', type: 'expense', amountMinor: 2000, category: 'Transfer Fee', occurredAt: '2026-12-23T03:00:00Z' }),
      makeTx({ id: 't-adj', walletId: 'w-1', type: 'expense', amountMinor: 500, category: 'Balance adjustment · Decrease', occurredAt: '2026-12-23T04:00:00Z' }),
      makeTx({ id:'wrong-owner',walletId:'w-1',userId:'other',type:'expense',amountMinor:100,occurredAt:'2026-12-24T00:00:00Z'}),
      makeTx({ id:'deleted',walletId:'w-1',type:'expense',amountMinor:100,occurredAt:'2026-12-24T00:00:00Z',deletedAt:'2026-12-24T00:00:00Z'}),
    ];
    expect(selectRecentEligibleEntries({ transactions: txs, wallets, mode: 'expense' }).map((t) => t.id)).toEqual(['t4', 't3', 't2']);
  });

  it('SP-REM-01: goal threshold fires exactly once when crossed until re-armed', () => {
    expect(shouldFireGoalThreshold({ beforeMinor: 990000, afterMinor: 1000000, thresholdMinor: 1000000, alreadyFired: false })).toBe(true);
    expect(shouldFireGoalThreshold({ beforeMinor: 990000, afterMinor: 1000000, thresholdMinor: 1000000, alreadyFired: true })).toBe(false);
    expect(shouldFireGoalThreshold({ beforeMinor: 1000000, afterMinor: 1050000, thresholdMinor: 1000000, alreadyFired: false })).toBe(false);
  });
});
