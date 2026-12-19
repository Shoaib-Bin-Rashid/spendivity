import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import {isCashMovement} from './effects';
import { addDaysToIsoDate, isoTimestampToLocalDate, toLocalIsoDate } from './money';
import type { Transaction, Wallet } from './types';

export interface StreakResult {
  days: number;
  todayUnderBudget: boolean;
}

/**
 * Computes consecutive days (ending today, up to 60 days back) within the wallet's
 * active budget period [budgetStartDate, budgetEndDate] where daily spending stayed
 * at or below the daily budget threshold.
 * Uses `todayAllowanceMinor` for today and `historicalDailyBudgetMinor` for prior days
 * so end-of-period allowance spikes never retroactively rewrite past overspend days.
 */
export function computeUnderBudgetStreak(
  wallet: Wallet,
  transactions: readonly Transaction[],
  todayAllowanceMinor: number,
  todayIso: string = toLocalIsoDate(),
  historicalDailyBudgetMinor?: number
): StreakResult {
  if (
    todayAllowanceMinor <= 0 ||
    todayIso < wallet.budgetStartDate ||
    todayIso > wallet.budgetEndDate
  ) {
    return { days: 0, todayUnderBudget: false };
  }

  const pastLimit =
    historicalDailyBudgetMinor !== undefined && historicalDailyBudgetMinor > 0
      ? historicalDailyBudgetMinor
      : todayAllowanceMinor;

  const dailySpend = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.deletedAt !== null || isCashMovement(tx) || tx.type !== 'expense' || tx.walletId !== wallet.id) {
      continue;
    }
    const d = localDay(tx);
    dailySpend.set(d, (dailySpend.get(d) ?? 0) + tx.amountMinor);
  }

  const todaySpend = dailySpend.get(todayIso) ?? 0;
  const todayUnderBudget = todaySpend <= todayAllowanceMinor;
  if (!todayUnderBudget) {
    return { days: 0, todayUnderBudget: false };
  }

  let streak = 1; // Today passed
  for (let offset = 1; offset < 60; offset += 1) {
    const checkDate = addDaysToIsoDate(todayIso, -offset);
    if (checkDate < wallet.budgetStartDate) {
      break;
    }
    const spent = dailySpend.get(checkDate) ?? 0;
    if (spent <= pastLimit) {
      streak += 1;
    } else {
      break;
    }
  }

  return { days: streak, todayUnderBudget: true };
}

/**
 * Smart Category Memory: predicts the most likely category for a given amount
 * based on the user's non-deleted expense history (ignores generic 'General').
 */
export function inferCategoryForAmount(
  amountMinor: number,
  transactions: readonly Transaction[],
  walletId?: string
): string | null {
  if (amountMinor <= 0) return null;

  const counts = new Map<string, { count: number; latestAt: string }>();
  for (const tx of transactions) {
    if (
      tx.deletedAt !== null ||
      isCashMovement(tx) || tx.type !== 'expense' ||
      tx.amountMinor !== amountMinor ||
      tx.category === 'General'
    ) {
      continue;
    }
    if (walletId && tx.walletId !== walletId) {
      continue;
    }
    const prev = counts.get(tx.category);
    if (!prev) {
      counts.set(tx.category, { count: 1, latestAt: tx.occurredAt });
    } else {
      counts.set(tx.category, {
        count: prev.count + 1,
        latestAt: Date.parse(tx.occurredAt) > Date.parse(prev.latestAt) ? tx.occurredAt : prev.latestAt,
      });
    }
  }

  let bestCat: string | null = null;
  let bestCount = 0;
  let bestLatest = '';

  for (const [cat, info] of counts.entries()) {
    if (
      info.count > bestCount ||
      (info.count === bestCount && info.latestAt > bestLatest)
    ) {
      bestCat = cat;
      bestCount = info.count;
      bestLatest = info.latestAt;
    }
  }

  return bestCat;
}
