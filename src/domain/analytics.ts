import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import {isCashMovement} from './effects';
import {
  addDaysToIsoDate,
  daysBetweenIsoDates,
  isoTimestampToLocalDate,
  toLocalIsoDate,
} from './money';
import type { Transaction } from './types';

export type AnalyticsRange = 'today' | '7d' | '30d' | 'all';

export interface DailySpendPoint {
  dateIso: string;
  shortLabel: string;
  expenseMinor: number;
}

export interface BurnRateSummary {
  avgDailySpendMinor: number;
  projectedDaysLeft: number | null;
  windowDays: number;
}

/**
 * Filters non-deleted transactions by optional wallet and time range.
 */
export function filterTransactionsByRange(
  transactions: readonly Transaction[],
  walletId: string | undefined,
  range: AnalyticsRange,
  todayIso: string = toLocalIsoDate()
): Transaction[] {
  const minDate =
    range === 'today'
      ? todayIso
      : range === '7d'
        ? addDaysToIsoDate(todayIso, -6)
        : range === '30d'
          ? addDaysToIsoDate(todayIso, -29)
          : null;

  return transactions.filter((tx) => {
    if (tx.deletedAt !== null) return false;
    if (walletId && tx.walletId !== walletId) return false;
    if (!minDate) return true;
    const txDate = localDay(tx);
    return txDate >= minDate && txDate <= todayIso;
  });
}

/**
 * Builds an ordered daily expense series for the last `days` calendar days
 * ending on `todayIso` (for pure-RN bar trend rendering).
 */
export function computeDailySpendSeries(
  transactions: readonly Transaction[],
  walletId: string | undefined,
  days = 7,
  todayIso: string = toLocalIsoDate()
): DailySpendPoint[] {
  const safeDays = Math.max(1, Math.min(31, Math.trunc(days)));
  const startIso = addDaysToIsoDate(todayIso, -(safeDays - 1));
  const totals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.deletedAt !== null || isCashMovement(tx) || tx.type !== 'expense') continue;
    if (walletId && tx.walletId !== walletId) continue;
    const txDate = localDay(tx);
    if (txDate < startIso || txDate > todayIso) continue;
    totals.set(txDate, (totals.get(txDate) ?? 0) + tx.amountMinor);
  }

  const series: DailySpendPoint[] = [];
  for (let i = 0; i < safeDays; i += 1) {
    const dateIso = addDaysToIsoDate(startIso, i);
    const dayNum = dateIso.slice(8, 10);
    series.push({
      dateIso,
      shortLabel: dayNum,
      expenseMinor: totals.get(dateIso) ?? 0,
    });
  }
  return series;
}

/**
 * Computes rolling average daily spend and projected days until zero.
 * When `sinceDateIso` is provided (e.g., wallet start/creation date),
 * caps the divisor to actual active days so brand-new wallets do not
 * understate burn rate by 7x.
 */
export function computeBurnRate(
  balanceMinor: number,
  transactions: readonly Transaction[],
  walletId: string | undefined,
  todayIso: string = toLocalIsoDate(),
  windowDays = 7,
  sinceDateIso?: string
): BurnRateSummary {
  const safeWindow = Math.max(1, Math.trunc(windowDays));
  const effectiveWindow = sinceDateIso
    ? Math.min(safeWindow, Math.max(1, daysBetweenIsoDates(sinceDateIso, todayIso) + 1))
    : safeWindow;
  const series = computeDailySpendSeries(transactions, walletId, effectiveWindow, todayIso);
  const totalWindowSpend = series.reduce((sum, pt) => sum + pt.expenseMinor, 0);
  const avgDailySpendMinor = Math.floor(totalWindowSpend / effectiveWindow);

  if (balanceMinor <= 0) {
    return { avgDailySpendMinor, projectedDaysLeft: 0, windowDays: effectiveWindow };
  }
  if (avgDailySpendMinor <= 0) {
    return { avgDailySpendMinor: 0, projectedDaysLeft: null, windowDays: effectiveWindow };
  }

  return {
    avgDailySpendMinor,
    projectedDaysLeft: Math.floor(balanceMinor / avgDailySpendMinor),
    windowDays: effectiveWindow,
  };
}

/**
 * Derives up to `limit` most frequent non-deleted expense amounts for 1-tap
 * calculator quick-entry chips (breaks ties by most recent occurrence).
 */
export function computeFrequentExpenseAmounts(
  transactions: readonly Transaction[],
  walletId: string | undefined,
  limit = 3
): number[] {
  const stats = new Map<number, { count: number; latestAt: string }>();
  for (const tx of transactions) {
    if (tx.deletedAt !== null || isCashMovement(tx) || tx.type !== 'expense') continue;
    if (walletId && tx.walletId !== walletId) continue;
    const prev = stats.get(tx.amountMinor);
    if (!prev) {
      stats.set(tx.amountMinor, { count: 1, latestAt: tx.occurredAt });
    } else {
      stats.set(tx.amountMinor, {
        count: prev.count + 1,
        latestAt: Date.parse(tx.occurredAt) > Date.parse(prev.latestAt) ? tx.occurredAt : prev.latestAt,
      });
    }
  }

  return Array.from(stats.entries())
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      return Date.parse(b[1].latestAt)-Date.parse(a[1].latestAt);
    })
    .slice(0, Math.max(0, limit))
    .map(([amountMinor]) => amountMinor);
}
