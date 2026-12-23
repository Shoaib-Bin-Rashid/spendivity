import {Periods} from './periods';
import {validZone} from './calendar';
import {isValidCalendarIsoDate} from './money';
import { z } from 'zod';

export const WalletKindSchema = z.enum([
  'main',
  'cash',
  'bank',
  'bkash',
  'nagad',
  'custom',
]);
export type WalletKind = z.infer<typeof WalletKindSchema>;

export const TransactionTypeSchema = z.enum(['expense', 'income', 'transfer']);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const SyncStatusSchema = z.enum(['pending', 'synced', 'error']);
export type SyncStatus = z.infer<typeof SyncStatusSchema>;

export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const WalletSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  name: z.string().trim().min(1).max(60),
  kind: WalletKindSchema,
  currencyCode: z.string().length(3).default('BDT'),
  archived:z.boolean().optional(),
  sortRank:z.number().int().optional(),
  periods:Periods.optional(),
  timeZone: z.string().max(80).refine(validZone).optional(),
  budgetStartDate: IsoDateSchema,
  budgetEndDate: IsoDateSchema,
  isDefault: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
  syncStatus: SyncStatusSchema,
});
export type Wallet = z.infer<typeof WalletSchema>;

export const TransactionSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  walletId: z.string().uuid(),
  transferWalletId: z.string().uuid().nullable(),
  type: TransactionTypeSchema,
  amountMinor: z.number().int().positive(),
  expression: z.string().max(120).nullable(),
  category: z.string().trim().min(1).max(40),
  note: z.string().max(240),
  effectiveDate: IsoDateSchema.refine(isValidCalendarIsoDate).optional(),
  occurredAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
  syncStatus: SyncStatusSchema,
});
export type Transaction = z.infer<typeof TransactionSchema>;

export type PaceStatus = 'on_track' | 'tight' | 'over';

export interface WalletMetrics {
  balanceMinor: number;
  todayExpenseMinor: number;
  todayIncomeMinor: number;
  totalDurationDays: number;
  remainingDays: number;
  isPeriodEnded: boolean;
  avgDailyBudgetMinor: number;
  avgDailyBudgetLeftMinor: number;
  status: PaceStatus;
}

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Shopping',
  'Bills',
  'Personal',
  'Housing',
  'Health',
  'Education',
  'Entertainment',
  'Subscriptions',
  'Travel',
  'Family',
  'Gifts',
  'Business',
  'Pets',
  'Donation',
  'Fees & Taxes',
  'Repairs',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelancing',
  'Business',
  'Family Support',
  'Gifts',
  'Scholarship',
  'Investment Returns',
  'Sale',
  'Refund',
  'Other Income',
  'Opening Balance',
] as const;

export const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  main: 'Main',
  cash: 'Cash',
  bank: 'Bank',
  bkash: 'bKash',
  nagad: 'Nagad',
  custom: 'Custom',
};

/**
 * RFC 4122 v4 UUID generator preferring CSPRNG (globalThis.crypto)
 * with graceful fallback if unavailable.
 */
export function generateUuidV4(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
