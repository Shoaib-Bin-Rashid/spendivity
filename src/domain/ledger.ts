import {roundedShare} from './money';
import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import {isCashMovement} from './effects';
import { daysBetweenIsoDates, isoTimestampToLocalDate, toLocalIsoDate } from './money';
import type { PaceStatus, Transaction, Wallet, WalletMetrics } from './types';

/**
 * Pure ledger derivation: wallet balance is always the exact sum of its
 * non-deleted income, expense, and transfer transactions.
 */
export function computeWalletBalanceMinor(
  walletId: string,
  transactions: readonly Transaction[]
): number {
  let balance = 0;
  for (const tx of transactions) {
    if (tx.deletedAt !== null) {
      continue;
    }
    if (tx.walletId === walletId) {
      if (tx.type === 'income') {
        balance += tx.amountMinor;
      } else if (tx.type === 'expense' || tx.type === 'transfer') {
        balance -= tx.amountMinor;
      }
    }
    if (tx.type === 'transfer' && tx.transferWalletId === walletId) {
      balance += tx.amountMinor;
    }
  }
  return balance;
}

/**
 * Computes Spendly's core wallet + duration dashboard metrics:
 * - Balance Left (all-time ledger balance)
 * - Today's Expense & Income
 * - Days Left (inclusive of today, bounded to [1, totalDurationDays])
 * - Avg Daily Budget = floor((openingBalanceAtPeriodStart + periodNetInflows) / totalDurationDays)
 * - Avg Daily Budget Left = round(max(0, balance) / remainingDays)
 * - Pace Status compares today's spend against start-of-day daily allowance
 *   so spending 51% on the final day does not falsely flag 'tight'.
 */
export function computeWalletMetrics(
  wallet: Wallet,
  transactions: readonly Transaction[],
  todayIso: string = toLocalIsoDate()
): WalletMetrics {
  const balanceMinor = computeWalletBalanceMinor(wallet.id, transactions);

  let todayExpenseMinor = 0;
  let todayIncomeMinor = 0;
  let balanceBeforePeriodMinor = 0;
  let periodInflowMinor = 0;
  let periodTransferOutMinor = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null) {
      continue;
    }
    const txDate = localDay(tx);
    const isToday = txDate === todayIso;
    const isBeforePeriod = txDate < wallet.budgetStartDate;
    const isInPeriod =
      txDate >= wallet.budgetStartDate && txDate <= wallet.budgetEndDate;

    if (tx.walletId === wallet.id) {
      if (tx.type === 'expense') {
        if (isToday && !isCashMovement(tx)) todayExpenseMinor += tx.amountMinor;
        if (isBeforePeriod) balanceBeforePeriodMinor -= tx.amountMinor;
      } else if (tx.type === 'income') {
        if (isToday && !isCashMovement(tx) && tx.category !== 'Opening Balance') todayIncomeMinor += tx.amountMinor;
        if (isBeforePeriod) balanceBeforePeriodMinor += tx.amountMinor;
        if (isInPeriod) periodInflowMinor += tx.amountMinor;
      } else if (tx.type === 'transfer') {
        if (isBeforePeriod) balanceBeforePeriodMinor -= tx.amountMinor;
        if (isInPeriod) periodTransferOutMinor += tx.amountMinor;
      }
    }

    if (tx.type === 'transfer' && tx.transferWalletId === wallet.id) {
      if (isBeforePeriod) balanceBeforePeriodMinor += tx.amountMinor;
      if (isInPeriod) periodInflowMinor += tx.amountMinor;
    }
  }

  const totalDurationDays = Math.max(
    1,
    daysBetweenIsoDates(wallet.budgetStartDate, wallet.budgetEndDate) + 1
  );
  const effectiveToday =
    todayIso < wallet.budgetStartDate ? wallet.budgetStartDate : todayIso;
  const rawRemaining = daysBetweenIsoDates(effectiveToday, wallet.budgetEndDate) + 1;
  const isPeriodEnded = rawRemaining <= 0;
  const remainingDays = Math.min(totalDurationDays, Math.max(1, rawRemaining));

  // Period pool = carry-over balance at period start + net period inflows (prevents drift on resets/transfers)
  const openingAtStart = Math.max(0, balanceBeforePeriodMinor);
  const periodPoolMinor = Math.max(
    0,
    openingAtStart + periodInflowMinor - periodTransferOutMinor
  );

  const avgDailyBudgetMinor = Math.floor(periodPoolMinor / totalDurationDays);
  const avgDailyBudgetLeftMinor = isPeriodEnded ? 0 : roundedShare(Math.max(0, balanceMinor),remainingDays);

  // Start-of-day daily allowance before today's spending
  const startOfDayBalanceMinor = Math.max(0, balanceMinor + todayExpenseMinor);
  const todayAllowanceMinor = Math.floor(startOfDayBalanceMinor / remainingDays);

  let status: PaceStatus = 'on_track';
  if (balanceMinor <= 0) {
    status = 'over';
  } else if (todayExpenseMinor > todayAllowanceMinor) {
    status = 'tight';
  }

  return {
    balanceMinor,
    todayExpenseMinor,
    todayIncomeMinor,
    totalDurationDays,
    remainingDays,
    isPeriodEnded,
    avgDailyBudgetMinor,
    avgDailyBudgetLeftMinor,
    status,
  };
}

export interface CategoryTotal {
  category: string;
  totalMinor: number;
  count: number;
  sharePercent: number;
}

export function computeExpenseCategoryBreakdown(
  transactions: readonly Transaction[],
  walletId?: string
): CategoryTotal[] {
  const map = new Map<string, { totalMinor: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.deletedAt !== null || isCashMovement(tx) || tx.type !== 'expense') {
      continue;
    }
    if (walletId && tx.walletId !== walletId) {
      continue;
    }
    grandTotal += tx.amountMinor;
    const prev = map.get(tx.category) ?? { totalMinor: 0, count: 0 };
    map.set(tx.category, {
      totalMinor: prev.totalMinor + tx.amountMinor,
      count: prev.count + 1,
    });
  }

  return Array.from(map.entries())
    .map(([category, { totalMinor, count }]) => ({
      category,
      totalMinor,
      count,
      sharePercent: grandTotal > 0 ? Math.round((totalMinor / grandTotal) * 100) : 0,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor);
}
