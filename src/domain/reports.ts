import {roundedShare} from './money';
import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import {isCashMovement} from './effects';
import {
  addDaysToIsoDate,
  daysBetweenIsoDates,
  isoTimestampToLocalDate,
  parseAmountToMinor,
} from './money';
import type { Transaction, Wallet } from './types';

export const emptyFilters = { from: '', to: '', wallet: '', category: '', amount: '' };
export function categoryName(name: string) {
  return name === 'General' || !name ? 'Uncategorized' : name;
}
export function matchLedger(
  tx: Transaction,
  filters: typeof emptyFilters,
  kind: 'all' | Transaction['type'],
  query: string,
  wallets?: ReadonlyMap<string, Wallet>,
) {
  if (tx.deletedAt || (kind !== 'all' && (isCashMovement(tx) || tx.type !== kind))) return false;
  const { wallet, category, from, to, amount } = filters;
  if (wallet && wallet !== tx.walletId && wallet !== tx.transferWalletId) return false;
  if (category && categoryName(tx.category).toLowerCase() !== categoryName(category).toLowerCase())
    return false;
  if (amount && parseAmountToMinor(amount) !== tx.amountMinor) return false;
  const date = localDay(tx);
  if ((from && date < from) || (to && date > to)) return false;
  return (
    !query ||
    [
      tx.note,
      tx.category,
      categoryName(tx.category),
      tx.expression,
      wallets?.get(tx.walletId)?.name,
      wallets?.get(tx.transferWalletId ?? '')?.name,
    ].some((s) => s?.toLowerCase().includes(query.toLowerCase()))
  );
}

export function summarize(rows: readonly Transaction[], wallet: string, from: string, to: string) {
  const days = daysBetweenIsoDates(from, to) + 1;
  if (days < 1 || !Number.isInteger(days)) throw new Error('Invalid report range');
  const previous = addDaysToIsoDate(from, -days);
  const current: Transaction[] = [];
  let totalExpense = 0,
    earnedIncome = 0,
    previousExpense = 0,
    highest = 0;
  for (const tx of rows) {
    if (tx.walletId !== wallet || tx.deletedAt || isCashMovement(tx) || tx.type === 'transfer') continue;
    const date = localDay(tx);
    if (date > to || date < previous) continue;
    if (date < from) {
      if (tx.type === 'expense') previousExpense += tx.amountMinor;
      continue;
    }
    if (tx.type === 'income' && tx.category === 'Opening Balance') continue;
    current.push(tx);
    if (tx.type === 'expense') {
      totalExpense += tx.amountMinor;
      highest = Math.max(highest, tx.amountMinor);
    } else earnedIncome += tx.amountMinor;
  }
  const daily = roundedShare(totalExpense,days);
  const change = previousExpense
    ? Math.round((100 * (totalExpense - previousExpense)) / previousExpense)
    : null;
  return {
    current,
    totalExpense,
    earnedIncome,
    highest,
    net: earnedIncome - totalExpense,
    daily,
    change,
    days,
  };
}
