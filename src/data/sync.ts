import {Periods,validatePeriods} from '@/domain/periods';
import {validZone} from '@/domain/calendar';
import {isValidCalendarIsoDate} from '@/domain/money';
import { z } from 'zod';
import {
  getSyncMeta,
  listAllLocalTransactionsIncludingDeleted,
  listAllLocalWalletsIncludingDeleted,
  listPendingTransactionsForUser,
  listPendingWalletsForUser,
  markTransactionSyncError,
  markTransactionsSynced,
  markWalletSyncError,
  markWalletsSynced,
  setSyncMeta,
  upsertLocalTransaction,
  upsertLocalWallet,
} from './sqlite';
import { getSupabaseClient } from './supabase';
import { TransactionTypeSchema, WalletKindSchema, type Transaction, type Wallet } from '@/domain/types';

const RemoteWalletSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  revision: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(60),
  kind: WalletKindSchema,
  currency_code: z.string().regex(/^[A-Z]{3}$/),
  archived:z.boolean().nullish(),sort_rank:z.number().int().nullish(),prior_periods:Periods.nullish(),
  time_zone:z.string().refine(validZone).nullish(),
  budget_start_date: z.string().refine(isValidCalendarIsoDate),
  budget_end_date: z.string().refine(isValidCalendarIsoDate),
  is_default: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: z.string().nullable(),
});

const RemoteTransactionSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  revision: z.coerce.number().int().positive(),
  wallet_id: z.string().uuid(),
  transfer_wallet_id: z.string().uuid().nullable(),
  type: TransactionTypeSchema,
  amount_minor: z.union([z.number(),z.string().regex(/^[1-9][0-9]*$/).transform(Number)]).pipe(z.number().int().positive()),
  expression: z.string().nullable(),
  category: z.string(),
  note: z.string(),
  occurred_at: z.iso.datetime({offset:true}),
  effective_date:z.string().refine(isValidCalendarIsoDate).nullish(),
  created_at: z.string(),
  updated_at: z.string(),
  deleted_at: z.string().nullable(),
});

export interface SyncResult {
  pushedWallets: number;
  pushedTransactions: number;
  pulledWallets: number;
  pulledTransactions: number;
  quarantinedErrors: number;
  syncedAt: string;
}

const ACTIVE_USER_META_KEY = 'active_user_id';
const PULL_PAGE_SIZE = 1000;
const DETERMINISTIC_DB_ERROR_RE = /^(22|23|42501|PGRST)/;

type Table = 'transactions' | 'wallets';

function baseKey(owner: string, table: Table, id: string) {
  return `base_${owner}_${table}_${id}`;
}

export function resolutionKey(owner:string,row:Wallet|Transaction){
  return 'resolution_'+baseKey(owner,'walletId' in row?'transactions':'wallets',row.id);
}

function equalContent(local: Wallet | Transaction, remote: Wallet | Transaction) {
  return Object.entries(remote).every(([key, value]) => {
    const before: unknown = Reflect.get(local, key);
    if (key === 'updatedAt' || key === 'syncStatus' || key === 'createdAt') return true;
    if ((key === 'deletedAt' || key === 'occurredAt') &&
        typeof value === 'string' && typeof before === 'string') {
      return Date.parse(value) === Date.parse(before);
    }
    if(key==='periods')return JSON.stringify(before)===JSON.stringify(value);
    return before === value;
  });
}

async function acceptRemote(
  table: Table, owner: string, revision: number,
  local: Wallet | Transaction | undefined, remote: Wallet | Transaction
) {
  const key = baseKey(owner, table, remote.id);
  if (local && local.userId !== owner) throw new Error('Conflicting workspace ID.');
  if (local && local.syncStatus !== 'synced') {
    if (equalContent(local, remote)) {
      await setSyncMeta(key, String(revision));
      const mark = table === 'wallets' ? markWalletsSynced : markTransactionsSynced;
      await mark([{ id: local.id, updatedAt: local.updatedAt }]);
      return false;
    }
    if (String(revision) === await getSyncMeta(key)) return false;
    // Neither version is overwritten. Preserve the remote snapshot for review.
    const snapshot = JSON.stringify({ revision, local, remote });
    const decision = await getSyncMeta(resolutionKey(owner,remote));
    if (decision === 'local' + snapshot) {
      await setSyncMeta(key, String(revision));
      return false;
    }
    if (decision === 'remote' + snapshot) {
      if ('walletId' in remote) await upsertLocalTransaction(remote, local.updatedAt);
      else await upsertLocalWallet(remote, local.updatedAt);
      await setSyncMeta(key, String(revision));
      return true;
    }
    await setSyncMeta('conflict_' + owner, snapshot);
    throw new Error('Sync conflict. Both versions saved. Review before retrying.');
  }
  if ('walletId' in remote) await upsertLocalTransaction(remote);
  else await upsertLocalWallet(remote);
  await setSyncMeta(key, String(revision));
  return true;
}

/**
 * Only quarantine rows on deterministic Postgres/PostgREST validation or RLS errors.
 * Transient network, timeout, or 5xx errors MUST remain 'pending' for automatic retry.
 */
function isDeterministicValidationError(error: { code?: string | null }): boolean {
  return typeof error.code === 'string' && DETERMINISTIC_DB_ERROR_RE.test(error.code);
}

/**
 * Hardened bidirectional idempotent sync:
 * 1. Reads and writes only the authenticated partition, leaving guest records intact.
 * 2. Paginates pulls (1,000 rows/page) by server revision with per-record concurrency checks.
 * 3. Pushes pending local wallets then transactions using version-checked markSynced
 *    and deterministic-only error quarantine (never quarantining transient network blips).
 */
export async function syncWithSupabase(
  userId: string,
  options: { retryQuarantined?: boolean } = {}
): Promise<SyncResult> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured. Add keys to .env to enable cloud sync.');
  }

  await setSyncMeta(ACTIVE_USER_META_KEY, userId);

  // 1. PAGINATED PULL FIRST — wallets then transactions (FK order)
  const walletsCursor = 'revision_wallets_' + userId;
  let lastWalletsPull = Number(await getSyncMeta(walletsCursor) ?? 0);
  const localWalletsMap = new Map(
    (await listAllLocalWalletsIncludingDeleted()).map(row => [row.id, row])
  );
  let pulledWallets = 0;
  for (;;) {
    const walletsQuery = supabase
      .from('wallets').select('*').eq('user_id', userId)
      .gt('revision', lastWalletsPull).order('revision', { ascending: true })
      .range(0, PULL_PAGE_SIZE - 1);
    const { data: pageRaw, error: pullWalletsErr } = await walletsQuery;
    if (pullWalletsErr) {
      throw new Error(`Wallet sync pull failed: ${pullWalletsErr.message}`);
    }
    const page = pageRaw ?? [];
    for (const raw of page) {
      const parsed = RemoteWalletSchema.safeParse(raw);
      if (!parsed.success || parsed.data.user_id !== userId) throw new Error('Unexpected sync data.');
      const r = parsed.data;
      if (r.revision <= lastWalletsPull) throw new Error('Invalid sync cursor.');
      validatePeriods(r.prior_periods??[],r.budget_start_date);
      if(r.budget_start_date>r.budget_end_date)throw Error('Invalid remote budget.');
      const merged: Wallet = {
        id: r.id,
        userId: r.user_id,
        name: r.name,
        kind: r.kind,
        currencyCode: r.currency_code,
        ...(r.archived!=null?{archived:r.archived}:{}),
        ...(r.sort_rank!=null?{sortRank:r.sort_rank}:{}),
        ...(r.prior_periods?{periods:r.prior_periods}:{}),
        ...(r.time_zone?{timeZone:r.time_zone}:{}),
        budgetStartDate: r.budget_start_date,
        budgetEndDate: r.budget_end_date,
        isDefault: r.is_default,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        syncStatus: 'synced',
      };
      if (await acceptRemote('wallets', userId, r.revision, localWalletsMap.get(r.id), merged)) {
        pulledWallets++;
      }
      lastWalletsPull = r.revision;
    }
    if (page.length) await setSyncMeta(walletsCursor, String(lastWalletsPull));
    if (!page.length) break;
  }

  const transactionsCursor = 'revision_transactions_' + userId;
  let lastTxsPull = Number(await getSyncMeta(transactionsCursor) ?? 0);
  const localTxsMap = new Map(
    (await listAllLocalTransactionsIncludingDeleted()).map(row => [row.id, row])
  );
  let pulledTransactions = 0;
  for (;;) {
    const transactionsQuery = supabase
      .from('transactions').select('*').eq('user_id', userId)
      .gt('revision', lastTxsPull).order('revision', { ascending: true })
      .range(0, PULL_PAGE_SIZE - 1);
    const { data: pageRaw, error: pullTxsErr } = await transactionsQuery;
    if (pullTxsErr) {
      throw new Error(`Transaction sync pull failed: ${pullTxsErr.message}`);
    }
    const page = pageRaw ?? [];
    for (const raw of page) {
      const parsed = RemoteTransactionSchema.safeParse(raw);
      if (!parsed.success || parsed.data.user_id !== userId) throw new Error('Unexpected sync data.');
      const r = parsed.data;
      if (r.revision <= lastTxsPull) throw new Error('Invalid sync cursor.');
      if(r.type==='transfer' ? !r.transfer_wallet_id||r.transfer_wallet_id===r.wallet_id : r.transfer_wallet_id!==null)throw Error('Invalid remote transfer.');
      const merged: Transaction = {
        id: r.id,
        userId: r.user_id,
        walletId: r.wallet_id,
        transferWalletId: r.transfer_wallet_id,
        type: r.type,
        amountMinor: r.amount_minor,
        expression: r.expression,
        category: r.category,
        note: r.note,
        occurredAt: r.occurred_at,
        ...(r.effective_date?{effectiveDate:r.effective_date}:{}),
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        deletedAt: r.deleted_at,
        syncStatus: 'synced',
      };
      if (await acceptRemote('transactions', userId, r.revision, localTxsMap.get(r.id), merged)) {
        pulledTransactions++;
      }
      lastTxsPull = r.revision;
    }
    if (page.length) await setSyncMeta(transactionsCursor, String(lastTxsPull));
    if (!page.length) break;
  }

  let pushedWallets = 0;
  let pushedTransactions = 0;
  let quarantinedErrors = 0;
  const includeErrors = options.retryQuarantined === true;
  for (const table of ['wallets', 'transactions'] as const) {
    const rows = table === 'wallets'
      ? await listPendingWalletsForUser(userId, includeErrors)
      : await listPendingTransactionsForUser(userId, includeErrors);
    const acknowledge = table === 'wallets' ? markWalletsSynced : markTransactionsSynced;
    const quarantine = table === 'wallets' ? markWalletSyncError : markTransactionSyncError;
    for (const row of rows) {
      if (row.userId !== userId) throw new Error('Workspace changed. Retry.');
      const key = baseKey(userId, table, row.id);
      const base = await getSyncMeta(key);
      const fields = 'walletId' in row ? {
        wallet_id: row.walletId, transfer_wallet_id: row.transferWalletId, type: row.type,
        amount_minor: String(row.amountMinor), expression: row.expression,
        category: row.category, note: row.note, occurred_at: row.occurredAt, effective_date:row.effectiveDate??null,
      } : {
        name: row.name, kind: row.kind, currency_code: row.currencyCode,time_zone:row.timeZone??null, archived:row.archived??null,sort_rank:row.sortRank??null,prior_periods:row.periods??null,
        budget_start_date: row.budgetStartDate, budget_end_date: row.budgetEndDate,
        is_default: row.isDefault,
      };
      const payload = {
        ...fields, id: row.id, user_id: userId, created_at: row.createdAt,
        deleted_at: row.deletedAt, base_revision: Number(base ?? 0),
      };
      const { data, error } = await supabase.from(table).upsert([payload], { onConflict: 'id' })
        .select('id,revision').single();
      if (error) {
        if (!isDeterministicValidationError(error)) throw new Error('Sync interrupted (will retry).');
        await quarantine(row.id,row.updatedAt);
        quarantinedErrors++;
        continue;
      }
      const receipt = z.object({ id: z.literal(row.id), revision: z.coerce.number().int().positive() }).parse(data);
      await setSyncMeta(key, String(receipt.revision), base);
      await acknowledge([{ id: row.id, updatedAt: row.updatedAt }]);
      if (table === 'wallets') pushedWallets++;
      else pushedTransactions++;
    }
  }

  return {
    pushedWallets,
    pushedTransactions,
    pulledWallets,
    pulledTransactions,
    quarantinedErrors,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Subscribes to Supabase Realtime changes for wallets and transactions
 * so edits on another device trigger an immediate background pull.
 */
export function subscribeToRealtimeSync(
  userId: string,
  onRemoteChange: () => void
): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return () => {};
  }

  let wasDisconnected = false;
  const channel = supabase
    .channel(`spendly-sync-${userId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'wallets', filter: `user_id=eq.${userId}` },
      () => onRemoteChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'transactions', filter: `user_id=eq.${userId}` },
      () => onRemoteChange()
    )
    .subscribe((status) => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        wasDisconnected = true;
      } else if (status === 'SUBSCRIBED' && wasDisconnected) {
        wasDisconnected = false;
        onRemoteChange();
      }
    });

  return () => {
    void supabase.removeChannel(channel);
  };
}
