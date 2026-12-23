import {checkLedgerTotals} from './money';
import {PlanBundle,type Bundle} from './restore';
import {validatePeriods} from './periods';
import {dayInZone} from './calendar';
import { z } from 'zod';
import { parseAmountToMinor, isValidCalendarIsoDate, MAX_SAFE_MINOR } from './money';
import { TransactionSchema, WalletSchema, type Transaction, type Wallet } from './types';

// Bound restore work before schema validation allocates per-record results.
export const BACKUP_MAX_CHARS = 16_000_000; // UTF-16 units, not bytes.
export const BACKUP_MAX_TRANSACTIONS = 50_000;
export const BACKUP_MAX_WALLETS = 1_000;
export const BACKUP_MAX_PLAN_RECORDS = 50_000; // plans, payments and prior periods.
export class BackupLimitError extends Error {
  constructor() {
    super('Backup is too large to validate safely on this device. No records were restored.');
    this.name = 'BackupLimitError';
  }
}
export function checkBackupTextSize(raw: string) {
  if (raw.length > BACKUP_MAX_CHARS) throw new BackupLimitError();
}
function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}
function checkBackupRecordCounts(raw: unknown) {
  const root = record(raw);
  if (!root) return;
  const { wallets, transactions, plans } = root;
  if ((Array.isArray(wallets) && wallets.length > BACKUP_MAX_WALLETS) ||
      (Array.isArray(transactions) && transactions.length > BACKUP_MAX_TRANSACTIONS) ||
      (Array.isArray(plans) && plans.length > BACKUP_MAX_WALLETS)) throw new BackupLimitError();
  let count = 0;
  const add = (value: unknown) => {
    if (!Array.isArray(value)) return [];
    count += value.length;
    if (count > BACKUP_MAX_PLAN_RECORDS) throw new BackupLimitError();
    return value as unknown[];
  };
  if (Array.isArray(wallets)) for (const wallet of wallets) add(record(wallet)?.periods);
  if (Array.isArray(plans)) for (const plan of plans) {
    for (const item of add(record(plan)?.items)) add(record(item)?.payments);
  }
}

const omitted = { userId: true, syncStatus: true, deletedAt: true } as const;
const timestamp = z.iso.datetime({ offset: true });
const calendar = z.string().refine(isValidCalendarIsoDate);
const walletFields = WalletSchema.omit(omitted);
const entryFields = TransactionSchema.omit(omitted);
const ledger = z.strictObject({
  version: z.union([z.literal(1),z.literal(2)]),
  plans:z.array(PlanBundle).optional(),
  wallets: z
    .array(
      walletFields
        .extend({
          budgetStartDate: calendar,
          budgetEndDate: calendar,
          currencyCode: z.string().regex(/^[A-Z]{3}$/),
          createdAt: timestamp,
          updatedAt: timestamp,
        })
        .strict()
        .refine((w) => w.budgetStartDate <= w.budgetEndDate),
    )
    .nonempty(),
  transactions: z.array(
    entryFields
      .extend({
        amountMinor: z
          .string()
          .regex(/^[1-9][0-9]{0,15}$/)
          .transform(Number)
          .pipe(z.number().int().positive().max(9_000_000_000_000_000)),
        occurredAt: timestamp,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
      .strict(),
  ),
});
export function exportLedger(wallets: readonly Wallet[], transactions: readonly Transaction[],plans:Bundle[]=[]) {
  return JSON.stringify({
    version:plans.length?2:1,
    ...(plans.length?{plans}:{}),
    wallets: wallets.filter((w) => !w.deletedAt).map((w) => walletFields.parse(w)),
    transactions: transactions
      .filter((t) => !t.deletedAt)
      .map((t) => ({
        ...entryFields.parse(t),
        amountMinor: String(t.amountMinor),
      })),
  });
}

export function readLedger(raw: string, now = Date.now()) {
  checkBackupTextSize(raw);
  const decoded: unknown = JSON.parse(raw);
  checkBackupRecordCounts(decoded);
  const parsed = ledger.parse(decoded);
  const guest = { userId: null, syncStatus: 'pending', deletedAt: null } as const;
  const wallets = parsed.wallets.map((w) => ({ ...w, ...guest }));
  const transactions = parsed.transactions.map((t) => ({ ...t, ...guest }));
  const byId = new Map(wallets.map((w) => [w.id, w]));
  if (
    byId.size !== wallets.length ||
    new Set(transactions.map((t) => t.id)).size !== transactions.length
  )
    throw new Error('Duplicate backup IDs.');
  if(wallets.every(w=>w.archived))throw Error('Backup has no active wallet.');
  for(const w of wallets)validatePeriods(w.periods??[],w.budgetStartDate);
  const opened = new Set<string>();
  for (const tx of transactions) {
    const wallet = byId.get(tx.walletId);
    const target = byId.get(tx.transferWalletId ?? '');
    if (
      !wallet ||
      Date.parse(tx.occurredAt) > now ||
      (tx.effectiveDate && wallet.timeZone && tx.effectiveDate!==dayInZone(tx.occurredAt,wallet.timeZone)) ||
      (tx.type === 'transfer'
        ? !target || target.id === wallet.id || wallet.currencyCode !== target.currencyCode
        : tx.transferWalletId !== null)
    )
      throw new Error('Invalid backup transaction.');
    if (tx.category === 'Opening Balance' && tx.type === 'income') {
      if (opened.has(tx.walletId)) throw new Error('Duplicate opening balance.');
      opened.add(tx.walletId);
    }
  }
  checkLedgerTotals(transactions);
  const plans=parsed.plans??[];
  if((parsed.version===2)!==Boolean(plans.length)||plans.some(p=>!byId.has(p.walletId))||new Set(plans.map(p=>p.walletId)).size!==plans.length)throw Error('Invalid planning data');
  return { wallets, transactions, plans };
}

// Reporting CSV lacks stable transaction IDs. Never insert its rows as new money.
export function previewCsv(input: string) {
  checkBackupTextSize(input);
  const raw = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let fields: string[] = [],
    value = '',
    quoted = false,
    closed = false;
  for (let i = 0; i <= raw.length; i++) {
    if (fields.length > 100 || value.length > 16_384) throw new BackupLimitError();
    const ch = raw[i] ?? '\n';
    if (quoted) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else value += ch;
    } else if (ch === ',' || ch === '\r' || ch === '\n') {
      fields.push(value);
      value = '';
      closed = false;
      if (ch !== ',') {
        if (fields.length > 1 || fields[0]) {
          rows.push(fields);
          if (rows.length > BACKUP_MAX_TRANSACTIONS + 1) throw new BackupLimitError();
        }
        if (ch === '\r' && raw[i + 1] === '\n') i++;
        fields = [];
      }
    } else if (closed || (ch === '"' && value)) throw new Error('Unexpected CSV character.');
    else if (ch === '"') quoted = true;
    else value += ch;
  }
  if (
    quoted ||
    rows.shift()?.join(',') !==
      'Date,Type,Wallet,TransferTo,Category,Amount,NetCashflow,Currency,Expression,Note'
  )
    throw new Error('Invalid Spendly CSV.');
  return rows.map((row, index) => {
    const [
      date = '',
      type = '',
      wallet = '',
      target = '',
      category = '',
      amount = '',
      net = '',
      currency = '',
      expression = '',
      note = '',
    ] = row;
    const amountMinor = /^\d+\.\d{2}$/.test(amount) ? parseAmountToMinor(amount) : null;
    const valid =
      row.length === 10 &&
      isValidCalendarIsoDate(date) &&
      !!amountMinor &&
      ['expense', 'income', 'transfer'].includes(type) &&
      !!wallet &&
      !!category &&
      /^[A-Z]{3}$/.test(currency) &&
      (type === 'transfer' ? !!target : !target) &&
      net === (type === 'expense' ? '-' + amount : type === 'income' ? amount : '0.00');
    return {
      line: index + 2,
      date,
      type,
      wallet,
      target,
      category,
      amountMinor,
      currency,
      expression,
      note,
      valid,
    };
  });
}
