import {roundedShare} from './money';
import {localDay,dayInZone,instantInZone,wallTime,deviceZone} from '@/domain/calendar';
import {isCashMovement} from './effects';
import {isRefundTransaction} from './rev7';
import {
  addDaysToIsoDate,
  daysBetweenIsoDates,
  isoTimestampToLocalDate,
  parseAmountToMinor,
  isValidCalendarIsoDate,
} from './money';
import type { Transaction, Wallet } from './types';

export const emptyFilters = { from: '', to: '', wallet: '', category: '', amount: '' };
export function ledgerDateRangeError({from,to}:Pick<typeof emptyFilters,'from'|'to'>):string|null {
  if(from&&!isValidCalendarIsoDate(from))return 'Enter a real start date (YYYY-MM-DD).';
  if(to&&!isValidCalendarIsoDate(to))return 'Enter a real end date (YYYY-MM-DD).';
  if(from&&to&&from>to)return 'Start date must be on or before end date.';
  return null;
}

// CSV/day-only entry and historical corrections can store a synthetic occurredAt
// (such as local noon). Do not present that as a purchase time. The existing
// createdAt is when the record was logged, not necessarily when money changed.
function hasFullInstant(value: string | undefined): value is string {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) &&
    isValidCalendarIsoDate(value.slice(0,10)) && Number.isFinite(Date.parse(value));
}
export function historyLoggedTime(row:Pick<Transaction,'occurredAt'|'effectiveDate'> & {createdAt?:string},walletZone?:string): string | null {
  if(!hasFullInstant(row.occurredAt)||!hasFullInstant(row.createdAt))return null;
  if(row.effectiveDate&&!isValidCalendarIsoDate(row.effectiveDate))return null;
  try {
    // Legacy rows used the device-local day. Keep that same grouping instead of
    // silently reinterpreting a missing effectiveDate using another zone.
    const zone=row.effectiveDate?(walletZone??deviceZone()):deviceZone();
    const date=localDay(row);
    const occurred=wallTime(row.occurredAt,zone);
    const logged=wallTime(row.createdAt,zone);
    if(occurred.slice(0,10)!==date||logged.slice(0,10)!==date)return null;
    const hour=Number(logged.slice(11,13));
    return `Logged ${hour % 12 || 12}:${logged.slice(14,16)} ${hour<12?'AM':'PM'}`;
  }catch{return null;}
}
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
    refundIncome = 0,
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
    } else {
      earnedIncome += tx.amountMinor;
      if(isRefundTransaction(tx))refundIncome+=tx.amountMinor;
    }
  }
  const daily = roundedShare(totalExpense,days);
  const change = previousExpense
    ? Math.round((100 * (totalExpense - previousExpense)) / previousExpense)
    : null;
  return {
    current,
    totalExpense,
    // Preserve the total-income contract; expose a separate Refund subtotal so
    // returned funds are distinguishable from ordinary earnings.
    earnedIncome,
    refundIncome,
    ordinaryIncome:earnedIncome-refundIncome,
    highest,
    net: earnedIncome - totalExpense,
    daily,
    change,
    days,
  };
}
