import { z } from 'zod';
import { isReserved } from './effects';
import { addDaysToIsoDate, isValidCalendarIsoDate, MAX_SAFE_MINOR } from './money';

function daysInclusive(startIso: string, endIso: string): number {
  const s = Date.UTC(Number(startIso.slice(0, 4)), Number(startIso.slice(5, 7)) - 1, Number(startIso.slice(8, 10)));
  const e = Date.UTC(Number(endIso.slice(0, 4)), Number(endIso.slice(5, 7)) - 1, Number(endIso.slice(8, 10)));
  return Math.floor((e - s) / 86_400_000) + 1;
}
import type { Transaction, Wallet } from './types';

export const REFUND_CATEGORY = 'Refund';
export const TRANSFER_FEE_CATEGORY = 'Transfer Fee';

export function isRefundTransaction(row: Pick<Transaction, 'type' | 'category'>): boolean {
  return row.type === 'income' && row.category.trim().toLowerCase() === REFUND_CATEGORY.toLowerCase();
}

export function isTransferFeeTransaction(row: Pick<Transaction, 'type' | 'category'>): boolean {
  return row.type === 'expense' && row.category.trim().toLowerCase() === TRANSFER_FEE_CATEGORY.toLowerCase();
}

/** SP-ADJ-01: Signed delta for an adjustment (0 means no-op). */
export function adjustmentDelta(currentBalanceMinor: number, targetBalanceMinor: number): {
  deltaMinor: number;
  direction: 'none' | 'increase' | 'decrease';
  category: 'Balance adjustment · Increase' | 'Balance adjustment · Decrease' | null;
} {
  if (!Number.isSafeInteger(currentBalanceMinor) || !Number.isSafeInteger(targetBalanceMinor)) {
    throw new Error('Balances must be integer minor units.');
  }
  const deltaMinor = targetBalanceMinor - currentBalanceMinor;
  if (deltaMinor === 0) return { deltaMinor: 0, direction: 'none', category: null };
  return deltaMinor > 0
    ? { deltaMinor, direction: 'increase', category: 'Balance adjustment · Increase' }
    : { deltaMinor, direction: 'decrease', category: 'Balance adjustment · Decrease' };
}

/** SP-TRF-01: Compute exact per-wallet deltas for Transfer with optional fee. */
export const TransferWithFeeSchema = z.object({
  fromWallet: z.object({ id: z.string().min(1), currencyCode: z.string().length(3), archived: z.boolean().default(false) }),
  toWallet: z.object({ id: z.string().min(1), currencyCode: z.string().length(3), archived: z.boolean().default(false) }),
  feeWallet: z.object({ id: z.string().min(1), currencyCode: z.string().length(3), archived: z.boolean().default(false) }).nullable(),
  amountMinor: z.number().int().positive().max(MAX_SAFE_MINOR),
  feeMinor: z.number().int().nonnegative().max(MAX_SAFE_MINOR).default(0),
});

export interface TransferDeltaPlan {
  deltas: Record<string, number>;
  expenseMinor: number;
  earningsMinor: 0;
  effectiveFeeWalletId: string | null;
}

export function computeTransferDeltas(input: z.input<typeof TransferWithFeeSchema>): TransferDeltaPlan {
  const parsed = TransferWithFeeSchema.parse(input);
  const { fromWallet, toWallet, feeWallet, amountMinor, feeMinor } = parsed;

  if (fromWallet.id === toWallet.id) {
    throw new Error('Source and destination wallets must be different.');
  }
  if (fromWallet.archived || toWallet.archived) {
    throw new Error('Archived wallets cannot receive or send transfers.');
  }
  if (fromWallet.currencyCode !== toWallet.currencyCode) {
    throw new Error('Transfer wallets must share the same currency.');
  }

  const deltas: Record<string, number> = {
    [fromWallet.id]: -amountMinor,
    [toWallet.id]: amountMinor,
  };

  if (feeMinor === 0) {
    return { deltas, expenseMinor: 0, earningsMinor: 0, effectiveFeeWalletId: null };
  }

  const chargedWallet = feeWallet ?? fromWallet;
  if (chargedWallet.archived) {
    throw new Error('Fee wallet cannot be archived.');
  }
  if (chargedWallet.currencyCode !== fromWallet.currencyCode) {
    throw new Error('Fee wallet must match transfer currency.');
  }
  deltas[chargedWallet.id] = (deltas[chargedWallet.id] ?? 0) - feeMinor;

  return {
    deltas,
    expenseMinor: feeMinor,
    earningsMinor: 0,
    effectiveFeeWalletId: chargedWallet.id,
  };
}

/** SP-BUD-01: Next money-in estimate with optional unpaid Fixed Costs reserves. */
export interface ReserveObligation {
  id: string;
  amountMinor: number;
  dueDate: string | null; // null = undated reserve assigned to current period
  paid: boolean;
}

/** Stable IDs prevent counting a reserve twice. Undated fixed costs remain
 * reserved until their actual payment is recorded, regardless of horizon. */
export function unpaidReserveMinor(obligations:readonly ReserveObligation[],exclusiveEnd?:string|null){
 const seen=new Set<string>();
 let reservedMinor=0;
 for(const ob of obligations){
   if(ob.paid||seen.has(ob.id))continue;
   seen.add(ob.id);
   if(ob.dueDate===null||!exclusiveEnd||ob.dueDate<exclusiveEnd)reservedMinor+=ob.amountMinor;
 }
 return reservedMinor;
}

export interface UsableCashEstimate {
  status: 'ok' | 'missing_date' | 'date_reached';
  daysUntilMoneyIn: number;
  grossCashMinor: number;
  reservedMinor: number;
  usableCashMinor: number;
  dailyBudgetMinor: number;
  shortfallMinor: number;
  showSecondaryLine: boolean;
}

export function computeUsableCashEstimate(params: {
  todayIso: string;
  nextMoneyInDate: string | null;
  eligibleBalanceMinor: number;
  obligations: readonly ReserveObligation[];
}): UsableCashEstimate {
  const { todayIso, nextMoneyInDate, eligibleBalanceMinor, obligations } = params;
  if (!nextMoneyInDate || !isValidCalendarIsoDate(nextMoneyInDate)) {
    return {
      status: 'missing_date',
      daysUntilMoneyIn: 0,
      grossCashMinor: eligibleBalanceMinor,
      reservedMinor: 0,
      usableCashMinor: eligibleBalanceMinor,
      dailyBudgetMinor: 0,
      shortfallMinor: 0,
      showSecondaryLine: false,
    };
  }
  if (nextMoneyInDate <= todayIso) {
    return {
      status: 'date_reached',
      daysUntilMoneyIn: 0,
      grossCashMinor: eligibleBalanceMinor,
      reservedMinor: 0,
      usableCashMinor: eligibleBalanceMinor,
      dailyBudgetMinor: 0,
      shortfallMinor: 0,
      showSecondaryLine: false,
    };
  }

  // Count today inclusive and EXCLUDE expected money-in date
  const dayBefore = addDaysToIsoDate(nextMoneyInDate, -1);
  const days = daysInclusive(todayIso, dayBefore);

  const reservedMinor = unpaidReserveMinor(obligations,nextMoneyInDate);

  const usableCashMinor = eligibleBalanceMinor - reservedMinor;
  const shortfallMinor = usableCashMinor < 0 ? -usableCashMinor : 0;
  const dailyBudgetMinor = usableCashMinor > 0 && days > 0 ? Math.floor(usableCashMinor / days) : 0;

  return {
    status: 'ok',
    daysUntilMoneyIn: days,
    grossCashMinor: eligibleBalanceMinor,
    reservedMinor,
    usableCashMinor,
    dailyBudgetMinor,
    shortfallMinor,
    showSecondaryLine: reservedMinor > 0,
  };
}

/** SP-REC-01: Three newest eligible local Personal entries matching mode & owner. */
export function selectRecentEligibleEntries(params: {
  transactions: readonly Transaction[];
  wallets: readonly Wallet[];
  mode: 'expense' | 'income';
  limit?: number;
}): Transaction[] {
  const { transactions, wallets, mode, limit = 3 } = params;
  const activeOwners = new Map(wallets.filter((w) => !w.deletedAt && !w.archived).map((w) => [w.id,w.userId]));

  return transactions
    .filter((tx) => {
      if (tx.deletedAt !== null) return false;
      if (tx.type !== mode) return false;
      if (!activeOwners.has(tx.walletId) || activeOwners.get(tx.walletId)!==tx.userId) return false;
      if (isReserved(tx.category)) return false;
      if (isTransferFeeTransaction(tx)) return false;
      if (isRefundTransaction(tx)) return false;
      return true;
    })
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id))
    .slice(0, limit);
}

/** SP-REM-01: Goal threshold fires ONCE when crossing until explicitly re-armed. */
export function shouldFireGoalThreshold(params: {
  beforeMinor: number;
  afterMinor: number;
  thresholdMinor: number;
  alreadyFired: boolean;
}): boolean {
  const { beforeMinor, afterMinor, thresholdMinor, alreadyFired } = params;
  if (alreadyFired || thresholdMinor <= 0) return false;
  return beforeMinor < thresholdMinor && afterMinor >= thresholdMinor;
}
