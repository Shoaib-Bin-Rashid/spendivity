export const MAX_SAFE_MINOR = 999_999_999_999; // Existing per-entry ceiling in minor units

const CURRENCY_PREFIX: Record<string, string> = {
  USD: '$',
  BDT: 'Tk ',
  EUR: 'EUR ',
  GBP: 'GBP ',
  INR: 'INR ',
  AED: 'AED ',
  SAR: 'SAR ',
  CAD: 'C$',
  AUD: 'A$',
  SGD: 'S$',
  MYR: 'RM ',
  JPY: 'JPY ',
};

/**
 * Parses a decimal string into exact integer minor units (100 minor = 1 major)
 * without floating-point rounding drift.
 */
export function parseAmountToMinor(raw: string): number | null {
  const text=raw.trim().replace(/[\u09e6-\u09ef]/g,d=>String(d.charCodeAt(0)-0x09e6));
  if(text.includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text))return null;
  const cleaned=text.replace(/,/g,'');
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) {
    return null;
  }

  const [majorPartRaw = '0', minorPart = ''] = cleaned.split('.');
  const majorPart = majorPartRaw === '' ? '0' : majorPartRaw;
  const major = Number.parseInt(majorPart, 10);
  const minor = Number.parseInt(minorPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor)) {
    return null;
  }

  const total = major * 100 + minor;
  if (!Number.isSafeInteger(total) || total > MAX_SAFE_MINOR) {
    return null;
  }
  return total;
}

export interface FormatMinorOptions {
  showSign?: boolean;
  hideZeroDecimals?: boolean;
  includeCurrency?: boolean;
}

/**
 * Formats integer minor units into a clean human-readable currency string.
 * Uses strictly ASCII/Latin prefixes (e.g. "Tk 12,450.00").
 */
export function formatMinor(
  amountMinor: number,
  currencyCode = 'BDT',
  options: FormatMinorOptions = {}
): string {
  const {
    showSign = false,
    hideZeroDecimals = false,
    includeCurrency = true,
  } = options;

  const isNegative = amountMinor < 0;
  const absMinor = Math.abs(Math.trunc(amountMinor));
  const major = Math.floor(absMinor / 100);
  const minor = absMinor % 100;

  const formattedMajor = major.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const decimalStr =
    hideZeroDecimals && minor === 0
      ? ''
      : `.${minor.toString().padStart(2, '0')}`;

  const prefix = includeCurrency
    ? (CURRENCY_PREFIX[currencyCode.toUpperCase()] ?? `${currencyCode.toUpperCase()} `)
    : '';
  const sign = isNegative ? '-' : showSign && absMinor > 0 ? '+' : '';

  return `${sign}${prefix}${formattedMajor}${decimalStr}`;
}

/**
 * Formats a Date into local YYYY-MM-DD so daily totals match the user's device day.
 */
export function toLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isoTimestampToLocalDate(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp.slice(0, 10);
  }
  return toLocalIsoDate(parsed);
}

/**
 * Adds whole calendar days to a YYYY-MM-DD date string using UTC calendar arithmetic
 * to avoid DST shifts.
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [yStr, mStr, dStr] = isoDate.split('-');
  const year = Number.parseInt(yStr ?? '1970', 10);
  const month = Number.parseInt(mStr ?? '1', 10) - 1;
  const day = Number.parseInt(dStr ?? '1', 10);
  const utc = new Date(Date.UTC(year, month, day + days));
  const outY = utc.getUTCFullYear();
  const outM = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const outD = String(utc.getUTCDate()).padStart(2, '0');
  return `${outY}-${outM}-${outD}`;
}

/**
 * Validates that a YYYY-MM-DD string represents a real calendar date
 * (rejects 2026-02-31, 2026-13-01, etc. before local write or Postgres sync).
 */
export function isValidCalendarIsoDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return false;
  }
  const [yStr, mStr, dStr] = isoDate.split('-');
  const y = Number.parseInt(yStr ?? '0', 10);
  const m = Number.parseInt(mStr ?? '0', 10);
  const d = Number.parseInt(dStr ?? '0', 10);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return (
    utc.getUTCFullYear() === y &&
    utc.getUTCMonth() === m - 1 &&
    utc.getUTCDate() === d
  );
}

/**
 * Signed whole-day difference: endIso - startIso.
 */
export function daysBetweenIsoDates(startIso: string, endIso: string): number {
  const parseUtcMs = (iso: string): number => {
    const [yStr, mStr, dStr] = iso.split('-');
    return Date.UTC(
      Number.parseInt(yStr ?? '1970', 10),
      Number.parseInt(mStr ?? '1', 10) - 1,
      Number.parseInt(dStr ?? '1', 10)
    );
  };
  return Math.round((parseUtcMs(endIso) - parseUtcMs(startIso)) / 86_400_000);
}

// Bound each side separately so every subset (including a date range)
// remains representable without losing a single minor unit.
export function checkLedgerTotals(rows:readonly import('./types').Transaction[]){
 const totals=new Map<string,number>();
 function add(key:string,n:number){
   const sum=(totals.get(key)??0)+n;
   if(!Number.isSafeInteger(sum)||!Number.isSafeInteger(n)||n<=0)throw Error('Wallet total exceeds the supported range.');
   totals.set(key,sum);
 }
 for(const row of rows){
   if(row.deletedAt)continue;
   add((row.type==='income'?'+':'-')+row.walletId,row.amountMinor);
   if(row.transferWalletId)add('+'+row.transferWalletId,row.amountMinor);
 }
}
export function roundedShare(total:number,count:number){
 if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(count)||count<1)throw Error('Invalid daily share.');
 const denominator=BigInt(count);
 return Number((BigInt(total)*2n+denominator)/(2n*denominator));
}
