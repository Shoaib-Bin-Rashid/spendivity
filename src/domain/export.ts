import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import { isoTimestampToLocalDate } from './money';
import type { Transaction, Wallet } from './types';

// Neutralizes formula injection even when preceded by spaces, NBSP, tabs, or newlines
const FORMULA_TRIGGER_RE = /^[\s\u00A0]*[=+\-@]|^[\t\r\n]/;

/**
 * Escapes a single CSV cell per RFC 4180 and neutralizes spreadsheet
 * formula injection (OWASP CSV Injection), including whitespace-prefixed payloads.
 */
export function escapeCsvCell(raw: string): string {
  const safe = FORMULA_TRIGGER_RE.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function minorToDecimalString(minor: number): string {
  const abs = Math.abs(Math.trunc(minor));
  const major = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return minor < 0 ? `-${major}.${frac}` : `${major}.${frac}`;
}

/**
 * Serializes non-deleted transactions into a portable, formula-safe CSV string.
 * Separates raw Amount from NetCashflow so spreadsheet SUM(NetCashflow) does not
 * double-count internal wallet transfers as income.
 */
export function serializeTransactionsToCsv(
  transactions: readonly Transaction[],
  wallets: readonly Wallet[]
): string {
  const walletMap = new Map(wallets.map((w) => [w.id, w]));
  const headers = [
    'Date',
    'Type',
    'Wallet',
    'TransferTo',
    'Category',
    'Amount',
    'NetCashflow',
    'Currency',
    'Expression',
    'Note',
  ];

  const lines: string[] = [headers.join(',')];

  for (const tx of transactions) {
    if (tx.deletedAt !== null) continue;
    const wallet = walletMap.get(tx.walletId);
    const targetWallet = tx.transferWalletId ? walletMap.get(tx.transferWalletId) : null;
    const netMinor =
      tx.type === 'expense'
        ? -tx.amountMinor
        : tx.type === 'income'
          ? tx.amountMinor
          : 0;

    const row = [
      localDay(tx),
      tx.type,
      wallet?.name ?? 'Unknown',
      targetWallet?.name ?? '',
      tx.category,
      minorToDecimalString(tx.amountMinor),
      minorToDecimalString(netMinor),
      wallet?.currencyCode ?? 'BDT',
      tx.expression ?? '',
      tx.note,
    ];

    // Numeric columns (indices 5 and 6) are strictly formatted decimal literals
    const escaped = row.map((cell, idx) => (idx === 5 || idx === 6 ? cell : escapeCsvCell(cell)));
    lines.push(escaped.join(','));
  }

  return `${lines.join('\r\n')}\r\n`;
}
