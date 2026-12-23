import {catalogKey,recategorize} from '@/domain/categories';
import {additions,checkPlans,hasChanges,restoreKey,validateRollback,writePlans,type Bundle} from '@/domain/restore';
import {Periods} from '@/domain/periods';
import {mapGuestCopy} from './commit';
import {csvCommitIntent,csvReceiptResult,checkCsvRevision,type CsvCommitResult} from './csvCommit';
import type {CsvImportBatch} from '@/domain/csvImport';
import type {PlanWrite} from './commit';
import { checkDuplicate, validateGuestImport, validateDestination, verifyRetry, verifyTransferRetry } from './commit';
import { assertTransferPair, linkedTransferRows, LINKED_TRANSFER_EDIT_MESSAGE, transferCompanionId, transferFeeDraftId } from '@/domain/transfer';
import * as SQLite from 'expo-sqlite';
import type { SyncStatus, Transaction, Wallet } from '@/domain/types';

interface WalletRow {
  id: string;
  user_id: string | null;
  name: string;
  kind: Wallet['kind'];
  currency_code: string;
  archived:string|null;
  sort_rank:string|null;
  prior_periods:string|null;
  time_zone: string|null;
  budget_start_date: string;
  budget_end_date: string;
  is_default: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: SyncStatus;
}

interface TransactionRow {
  id: string;
  user_id: string | null;
  wallet_id: string;
  transfer_wallet_id: string | null;
  type: Transaction['type'];
  amount_minor: number;
  expression: string | null;
  category: string;
  note: string;
  effective_date: string|null;
  occurred_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: SyncStatus;
}

export interface SyncVersionRef {
  id: string;
  updatedAt: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('spendly.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS wallets (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NULL,
          name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 60),
          kind TEXT NOT NULL CHECK (kind IN ('main', 'cash', 'bank', 'bkash', 'nagad', 'custom')),
          currency_code TEXT NOT NULL DEFAULT 'BDT' CHECK (length(currency_code) = 3),
          budget_start_date TEXT NOT NULL,
          budget_end_date TEXT NOT NULL,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT NULL,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          CHECK (budget_end_date >= budget_start_date)
        );

        CREATE TABLE IF NOT EXISTS transactions (
          id TEXT PRIMARY KEY NOT NULL,
          user_id TEXT NULL,
          wallet_id TEXT NOT NULL REFERENCES wallets(id),
          transfer_wallet_id TEXT NULL REFERENCES wallets(id),
          type TEXT NOT NULL CHECK (type IN ('expense', 'income', 'transfer')),
          amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
          expression TEXT NULL,
          category TEXT NOT NULL DEFAULT 'General' CHECK (length(trim(category)) BETWEEN 1 AND 40),
          note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 240),
          occurred_at TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          deleted_at TEXT NULL,
          sync_status TEXT NOT NULL DEFAULT 'pending'
        );

        CREATE TABLE IF NOT EXISTS sync_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tx_owner_date ON transactions (user_id, occurred_at DESC);
        CREATE INDEX IF NOT EXISTS idx_tx_category ON transactions (user_id, category);
        CREATE INDEX IF NOT EXISTS idx_tx_wallet_occurred
          ON transactions (wallet_id, occurred_at DESC);
        CREATE INDEX IF NOT EXISTS idx_tx_sync_status
          ON transactions (sync_status);
        CREATE INDEX IF NOT EXISTS idx_wallets_sync_status
          ON wallets (sync_status);
      `);
      // A retry after a partial upgrade only adds the missing column.
      for (const [table,column] of [['wallets','time_zone'],['wallets','archived'],['wallets','sort_rank'],['wallets','prior_periods'],['transactions','effective_date']] as const){
        const columns=await db.getAllAsync<{name:string}>('PRAGMA table_info('+table+')');
        if (!columns.some(c=>c.name===column)) await db.execAsync('ALTER TABLE '+table+' ADD COLUMN '+column+' TEXT');
      }
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_transfer_dest ON transactions (transfer_wallet_id);
        CREATE INDEX IF NOT EXISTS idx_wallet_effective_day ON transactions(wallet_id,effective_date) WHERE deleted_at IS NULL;
      `);
      for(const event of ['INSERT','UPDATE OF amount_minor,wallet_id,transfer_wallet_id,deleted_at,type'] as const){
        const suffix=event==='INSERT'?'insert':'update';
        await db.execAsync(`
          CREATE TRIGGER IF NOT EXISTS tx_safe_${suffix} BEFORE ${event} ON transactions
          WHEN NEW.deleted_at IS NULL BEGIN
            SELECT RAISE(ABORT,'Invalid amount') WHERE typeof(NEW.amount_minor)<>'integer' OR NEW.amount_minor NOT BETWEEN 1 AND 9000000000000000;
            SELECT RAISE(ABORT,'Wallet total out of range') WHERE
              (SELECT coalesce(sum(amount_minor),0) FROM transactions
                WHERE deleted_at IS NULL AND id<>NEW.id AND (
                 (wallet_id=NEW.wallet_id AND (type='income')=(NEW.type='income')) OR
                 (NEW.type='income' AND transfer_wallet_id=NEW.wallet_id)
                ))>9007199254740991-NEW.amount_minor;
            SELECT RAISE(ABORT,'Destination total out of range') WHERE NEW.transfer_wallet_id IS NOT NULL AND
              (SELECT coalesce(sum(amount_minor),0) FROM transactions
                WHERE deleted_at IS NULL AND id<>NEW.id AND ((wallet_id=NEW.transfer_wallet_id AND type='income')
                  OR transfer_wallet_id=NEW.transfer_wallet_id))>9007199254740991-NEW.amount_minor;
          END;
        `);
      }
      return db;
    })().catch(error=>{dbPromise=null;throw error});
  }
  return dbPromise;
}

function mapWalletRow(row: WalletRow): Wallet {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    kind: row.kind,
    currencyCode: row.currency_code,
    ...(row.archived?{archived:row.archived==='1'}:{}),
    ...(row.sort_rank?{sortRank:Number(row.sort_rank)}:{}),
    ...(row.prior_periods?{periods:Periods.parse(JSON.parse(row.prior_periods))}:{}),
    ...(row.time_zone?{timeZone:row.time_zone}:{}),
    budgetStartDate: row.budget_start_date,
    budgetEndDate: row.budget_end_date,
    isDefault: row.is_default === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    syncStatus: row.sync_status,
  };
}

function mapTransactionRow(row: TransactionRow): Transaction {
  return {
    id: row.id,
    userId: row.user_id,
    walletId: row.wallet_id,
    transferWalletId: row.transfer_wallet_id,
    type: row.type,
    amountMinor: row.amount_minor,
    expression: row.expression,
    category: row.category,
    note: row.note,
    ...(row.effective_date?{effectiveDate:row.effective_date}:{}),
    occurredAt: row.occurred_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    syncStatus: row.sync_status,
  };
}

export async function listLocalWallets(owner: string | null = null): Promise<Wallet[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<WalletRow>(
    `SELECT * FROM wallets WHERE user_id IS ? AND deleted_at IS NULL ORDER BY is_default DESC, created_at ASC`, [owner]
  );
  return rows.map(mapWalletRow);
}

export async function listAllLocalWalletsIncludingDeleted(): Promise<Wallet[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<WalletRow>(`SELECT * FROM wallets`);
  return rows.map(mapWalletRow);
}

export async function listLocalTransactions(owner: string | null = null): Promise<Transaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions WHERE user_id IS ? AND deleted_at IS NULL ORDER BY occurred_at DESC, created_at DESC`, [owner]
  );
  return rows.map(mapTransactionRow);
}

export async function listAllLocalTransactionsIncludingDeleted(): Promise<Transaction[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TransactionRow>(`SELECT * FROM transactions`);
  return rows.map(mapTransactionRow);
}

async function upsertWalletInDb(db: SQLite.SQLiteDatabase, wallet: Wallet, expected?: string): Promise<void> {
  const result = await db.runAsync(
    `INSERT INTO wallets (
      id, user_id, name, kind, time_zone, archived, sort_rank, prior_periods, currency_code, budget_start_date, budget_end_date,
      is_default, created_at, updated_at, deleted_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = excluded.user_id,
      name = excluded.name,
      kind = excluded.kind,
      time_zone = excluded.time_zone, archived=excluded.archived, sort_rank=excluded.sort_rank, prior_periods=excluded.prior_periods,
      currency_code = excluded.currency_code,
      budget_start_date = excluded.budget_start_date,
      budget_end_date = excluded.budget_end_date,
      is_default = excluded.is_default,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      sync_status = excluded.sync_status
    WHERE user_id IS excluded.user_id AND ((? IS NULL AND sync_status = 'synced') OR updated_at = ?)`,
    [
      wallet.id,
      wallet.userId,
      wallet.name,
      wallet.kind,
      wallet.timeZone??null,
      wallet.archived===undefined?null:String(Number(wallet.archived)),wallet.sortRank??null,wallet.periods?JSON.stringify(wallet.periods):null,
      wallet.currencyCode,
      wallet.budgetStartDate,
      wallet.budgetEndDate,
      wallet.isDefault ? 1 : 0,
      wallet.createdAt,
      wallet.updatedAt,
      wallet.deletedAt,
      wallet.syncStatus, expected ?? null, expected ?? null,
    ]
  );
  if (!result.changes) throw new Error('Local record changed during sync. Retry.');
}

async function upsertTransactionInDb(db: SQLite.SQLiteDatabase, tx: Transaction, expected?: string): Promise<void> {
  const result = await db.runAsync(
    `INSERT INTO transactions (
      id, user_id, wallet_id, transfer_wallet_id, type, amount_minor, expression,
      category, note, effective_date, occurred_at, created_at, updated_at, deleted_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      user_id = excluded.user_id,
      wallet_id = excluded.wallet_id,
      transfer_wallet_id = excluded.transfer_wallet_id,
      type = excluded.type,
      amount_minor = excluded.amount_minor,
      expression = excluded.expression,
      category = excluded.category,
      note = excluded.note,
      effective_date = excluded.effective_date,
      occurred_at = excluded.occurred_at,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      sync_status = excluded.sync_status
    WHERE user_id IS excluded.user_id AND ((? IS NULL AND sync_status = 'synced') OR updated_at = ?)`,
    [
      tx.id,
      tx.userId,
      tx.walletId,
      tx.transferWalletId,
      tx.type,
      tx.amountMinor,
      tx.expression,
      tx.category,
      tx.note,
      tx.effectiveDate??null,
      tx.occurredAt,
      tx.createdAt,
      tx.updatedAt,
      tx.deletedAt,
      tx.syncStatus, expected ?? null, expected ?? null,
    ]
  );
  if (!result.changes) throw new Error('Local record changed during sync. Retry.');
}

export async function upsertLocalWallet(wallet: Wallet, expected?: string): Promise<void> {
  const db = await getDb();
  await upsertWalletInDb(db, wallet, expected);
}

/**
 * Updates an existing active wallet only if it has not been soft-deleted,
 * preventing concurrent edits from resurrecting a deleted wallet.
 */
export async function updateLocalWalletIfActive(wallet: Wallet, expected: string): Promise<boolean> {
  const db = await getDb();
  const res = await db.runAsync(
    `UPDATE wallets
     SET name = ?, kind = ?, currency_code = ?, budget_start_date = ?, budget_end_date = ?,
         archived=?,sort_rank=?,prior_periods=?,updated_at = ?, sync_status = 'pending'
     WHERE id = ? AND deleted_at IS NULL AND user_id IS ? AND updated_at = ?
       AND (? = 0 OR EXISTS (SELECT 1 FROM wallets WHERE user_id IS ? AND id<>? AND deleted_at IS NULL AND coalesce(archived,'0')<>'1'))
       AND (currency_code=? OR NOT EXISTS(SELECT 1 FROM transactions WHERE wallet_id=? OR transfer_wallet_id=?))`,
    [
      wallet.name,
      wallet.kind,
      wallet.currencyCode,
      wallet.budgetStartDate,
      wallet.budgetEndDate,
      wallet.archived===undefined?null:String(Number(wallet.archived)),wallet.sortRank??null,wallet.periods?JSON.stringify(wallet.periods):null,
      wallet.updatedAt,
      wallet.id, wallet.userId, expected, Number(wallet.archived??false),wallet.userId,wallet.id,wallet.currencyCode,wallet.id,wallet.id,
    ]
  );
  return res.changes > 0;
}

export async function upsertLocalTransaction(tx: Transaction, expected?: string): Promise<void> {
  const db = await getDb();
  await upsertTransactionInDb(db, tx, expected);
}

async function checkWallets(db: SQLite.SQLiteDatabase, tx: Transaction,historical=false) {
  const rows = (await db.getAllAsync<WalletRow>(
    'SELECT * FROM wallets WHERE id IN (?, ?)', [tx.walletId, tx.transferWalletId]
  )).map(mapWalletRow);
  const source=rows.find(w => w.id === tx.walletId);
  validateDestination(tx, source, rows.find(w => w.id === tx.transferWalletId),historical);
  return source;
}

async function transferRowsInDb(db:SQLite.SQLiteDatabase,row:Transaction){
 const companionId=transferCompanionId(row);
 if(!companionId)return [row];
 const companion=await db.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id=?',[companionId]);
 return linkedTransferRows(row,companion?mapTransactionRow(companion):undefined);
}

export async function commitTransaction(tx: Transaction, plan?:PlanWrite): Promise<Transaction> {
  const db = await getDb();
  let saved = tx;
  await db.withExclusiveTransactionAsync(async conn => {
    const previous = await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [tx.id]);
    if (previous) {
      saved = verifyRetry(mapTransactionRow(previous), tx);
      return;
    }
    await checkWallets(conn, tx);
    await upsertTransactionInDb(conn, tx);
    if(plan) await writeMeta(conn,plan.key,plan.value,plan.expected);
  });
  return saved;
}

/** Explicit reviewed batch; receipt and every row commit or roll back together. */
export async function commitCsvImport(batch:CsvImportBatch,owner:string|null):Promise<CsvCommitResult>{
 const {key,value,rows,ids}=csvCommitIntent(batch,owner);
 const db=await getDb();let result:CsvCommitResult={count:rows.length,alreadyCommitted:false};
 await db.withExclusiveTransactionAsync(async conn=>{
   const receipt=await conn.getFirstAsync<{value:string}>('SELECT value FROM sync_meta WHERE key=?',[key]);
   const retry=csvReceiptResult(receipt?.value,value,rows.length);
   if(retry){result=retry;return;}
   const marks=[...ids].map(()=>'?').join(',');
   const touches=[...ids];
   const wallets=(await conn.getAllAsync<WalletRow>('SELECT * FROM wallets WHERE id IN ('+marks+')',touches)).map(mapWalletRow);
   const current=(await conn.getAllAsync<TransactionRow>('SELECT * FROM transactions WHERE user_id IS ? AND (wallet_id IN ('+marks+') OR transfer_wallet_id IN ('+marks+'))',[owner,...touches,...touches])).map(mapTransactionRow);
   checkCsvRevision(batch,rows,wallets,current);
   for(const row of rows){
     // Never use upsert as the conflict decision; it could overwrite a synced row.
     if(await conn.getFirstAsync<{id:string}>('SELECT id FROM transactions WHERE id=?',[row.id]))throw Error('CSV entry ID conflict. No changes saved.');
     await upsertTransactionInDb(conn,row);
   }
   await writeMeta(conn,key,value,null);
 });
 return result;
}

/** Write transfer principal and charge in the same exclusive SQLite transaction. */
export async function commitTransferTransaction(tx:Transaction,fee:Transaction|null):Promise<Transaction>{
 assertTransferPair(tx,fee);
 const db=await getDb();
 let saved=tx;
 await db.withExclusiveTransactionAsync(async conn=>{
   const prior=await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?',[tx.id]);
   const priorFee=await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?',[transferFeeDraftId(tx.id)]);
   if(prior||priorFee){saved=verifyTransferRetry(prior?mapTransactionRow(prior):undefined,priorFee?mapTransactionRow(priorFee):undefined,tx,fee);return;}
   const source=await checkWallets(conn,tx);
   if(fee){
     const charged=await checkWallets(conn,fee);
     if(!source||!charged||source.currencyCode!==charged.currencyCode)throw Error('Fee wallet must match transfer currency.');
   }
   await upsertTransactionInDb(conn,tx);
   if(fee)await upsertTransactionInDb(conn,fee);
 });
 return saved;
}

export async function updateLocalTransactionIfActive(tx: Transaction, expected: string): Promise<boolean> {
  const db = await getDb();
  let changed = false;
  await db.withExclusiveTransactionAsync(async conn => {
    const old=await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id=?',[tx.id]);
    if(old&&(await transferRowsInDb(conn,mapTransactionRow(old))).length>1)throw Error(LINKED_TRANSFER_EDIT_MESSAGE);
    await checkWallets(conn, tx);
    const result = await conn.runAsync(
      `UPDATE transactions
       SET wallet_id = ?, amount_minor = ?, expression = ?, category = ?, note = ?, effective_date = ?, occurred_at = ?,
           updated_at = ?, sync_status = 'pending'
       WHERE id = ? AND deleted_at IS NULL AND user_id IS ? AND updated_at = ?`,
      [tx.walletId, tx.amountMinor, tx.expression, tx.category, tx.note, tx.effectiveDate??null, tx.occurredAt,
       tx.updatedAt, tx.id, tx.userId, expected]
    );
    changed = result.changes > 0;
  });
  return changed;
}

/**
 * Atomically creates a wallet and its optional opening balance transaction.
 */
export async function createWalletAtomically(
  wallet: Wallet,
  openingTx: Transaction | null
): Promise<void> {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (db) => {
    await upsertWalletInDb(db, wallet);
    if (openingTx) {
      await upsertTransactionInDb(db, openingTx);
    }
  });
}

export async function softDeleteLocalWallet(
  id: string, timestamp: string, owner: string | null = null
): Promise<void> {
  const db = await getDb();
  const result = await db.runAsync(
    `UPDATE wallets SET deleted_at = ?, updated_at = ?, sync_status = 'pending'
     WHERE id = ? AND user_id IS ? AND deleted_at IS NULL
       AND EXISTS (SELECT 1 FROM wallets WHERE id != ? AND user_id IS ? AND deleted_at IS NULL AND coalesce(archived,'0')<>'1')
       AND NOT EXISTS (SELECT 1 FROM transactions WHERE wallet_id = ? OR transfer_wallet_id = ?)`,
    [timestamp, timestamp, id, owner, id, owner, id, id]
  );
  if (!result.changes) throw new Error('Keep one wallet. Only empty wallets without history can be removed.');
}

/** A linked transfer is deleted/restored together with its charge. */
async function tombstoneTransaction(id:string,timestampIso:string,owner:string|null,restore:boolean,expected?:string){
 const db=await getDb();
 await db.withExclusiveTransactionAsync(async conn=>{
   const found=await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id=?',[id]);
   const current=found?mapTransactionRow(found):undefined;
   if(!current||current.userId!==owner||Boolean(current.deletedAt)!==restore||(expected&&current.updatedAt!==expected))throw Error('Transaction changed. Refresh History.');
   const rows=await transferRowsInDb(conn,current);
   if(rows.some(row=>Boolean(row.deletedAt)!==restore))throw Error('Linked transfer is out of sync. Refresh History.');
   const timestamp=rows.length>1?new Date(Math.max(Date.parse(timestampIso),...rows.map(row=>Date.parse(row.updatedAt)+1))).toISOString():timestampIso;
   for(const row of rows){
     if(restore)await checkWallets(conn,{...row,deletedAt:null},true);
     const changed=await conn.runAsync("UPDATE transactions SET deleted_at=?,updated_at=?,sync_status='pending' WHERE id=? AND user_id IS ? AND updated_at=?",[restore?null:timestamp,timestamp,row.id,owner,row.updatedAt]);
     if(!changed.changes)throw Error('Transaction changed. Refresh History.');
   }
 });
}
export async function softDeleteLocalTransaction(id:string,timestampIso:string,owner:string|null,expected?:string):Promise<void>{
 await tombstoneTransaction(id,timestampIso,owner,false,expected);
}
export async function restoreLocalTransaction(id:string,timestampIso:string,owner:string|null):Promise<void>{
 await tombstoneTransaction(id,timestampIso,owner,true);
}

export async function listPendingWalletsForUser(
  userId: string,
  includeErrors = false
): Promise<Wallet[]> {
  const db = await getDb();
  const statusClause = includeErrors ? `sync_status != 'synced'` : `sync_status = 'pending'`;
  const rows = await db.getAllAsync<WalletRow>(
    `SELECT * FROM wallets WHERE ${statusClause} AND user_id = ?`,
    [userId]
  );
  return rows.map(mapWalletRow);
}

export async function listPendingTransactionsForUser(
  userId: string,
  includeErrors = false
): Promise<Transaction[]> {
  const db = await getDb();
  const statusClause = includeErrors ? `sync_status != 'synced'` : `sync_status = 'pending'`;
  const rows = await db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions WHERE ${statusClause} AND user_id = ?`,
    [userId]
  );
  return rows.map(mapTransactionRow);
}

/**
 * Version-checked markSynced: only marks a row synced if its local updated_at
 * still matches the exact snapshot that was uploaded, preventing concurrent
 * local edits/deletes from being clobbered.
 */
export async function markWalletsSynced(items: readonly SyncVersionRef[]): Promise<void> {
  if (items.length === 0) return;
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (db) => {
    for (const item of items) {
      await db.runAsync(
        `UPDATE wallets SET sync_status = 'synced' WHERE id = ? AND updated_at = ?`,
        [item.id, item.updatedAt]
      );
    }
  });
}

export async function markTransactionsSynced(items: readonly SyncVersionRef[]): Promise<void> {
  if (items.length === 0) return;
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (db) => {
    for (const item of items) {
      await db.runAsync(
        `UPDATE transactions SET sync_status = 'synced' WHERE id = ? AND updated_at = ?`,
        [item.id, item.updatedAt]
      );
    }
  });
}

export async function markWalletSyncError(id: string,updatedAt:string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE wallets SET sync_status = 'error' WHERE id = ? AND updated_at = ? AND sync_status='pending'`, [id,updatedAt]);
}

export async function markTransactionSyncError(id: string,updatedAt:string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE transactions SET sync_status = 'error' WHERE id = ? AND updated_at = ? AND sync_status='pending'`, [id,updatedAt]);
}

/**
 * Counts ALL unsynced rows including soft-deleted tombstones.
 */
export async function countPendingRecords(owner: string | null = null): Promise<number> {
  const db = await getDb();
  const wRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM wallets WHERE user_id IS ? AND sync_status != 'synced'`, [owner]
  );
  const tRow = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM transactions WHERE user_id IS ? AND sync_status != 'synced'`, [owner]
  );
  return (wRow?.cnt ?? 0) + (tRow?.cnt ?? 0);
}

export async function getSyncMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM sync_meta WHERE key = ?`,
    [key]
  );
  return row?.value ?? null;
}

export async function setSyncMeta(key: string, value: string, expected?: string | null): Promise<void> {
  return writeMeta(await getDb(),key,value,expected);
}
async function writeMeta(db:SQLite.SQLiteDatabase,key:string,value:string,expected?:string|null){
  if (expected !== undefined) {
    const res = expected === null
      ? await db.runAsync('INSERT OR IGNORE INTO sync_meta(key, value) VALUES (?, ?)', [key, value])
      : await db.runAsync('UPDATE sync_meta SET value = ? WHERE key = ? AND value = ?', [value, key, expected]);
    if (!res.changes) throw new Error('Data changed. Reopen and retry.');
    return;
  }
  await db.runAsync(
    `INSERT INTO sync_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function importGuest(wallets: Wallet[], transactions: Transaction[],owner?:string,bundles:Bundle[]=[],walletMap:Record<string,string>={}) {
  if (!Object.keys(walletMap).length) validateGuestImport(wallets, transactions);
  const added=additions();
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async conn => {
    if(owner){
      const copy=await mapGuestCopy(wallets,transactions,owner,
        async key=>(await conn.getFirstAsync<{value:string}>('SELECT value FROM sync_meta WHERE key=?',[key]))?.value??null,
        (key,id)=>writeMeta(conn,key,id,null),walletMap);
      wallets=copy.wallets;transactions=copy.transactions;
    }
    for (const w of wallets) {
      const previous = await conn.getFirstAsync<WalletRow>('SELECT * FROM wallets WHERE id = ?', [w.id]);
      if (previous) checkDuplicate(mapWalletRow(previous), w);
      else {const next={...w,syncStatus:'pending'} satisfies Wallet; await upsertWalletInDb(conn,next);added.wallets.push(next)}
    }
    for (const t of transactions) {
      await checkWallets(conn,t,true);
      const previous = await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id = ?', [t.id]);
      if (previous) checkDuplicate(mapTransactionRow(previous), t);
      else {const next={...t,syncStatus:'pending'} satisfies Transaction;await upsertTransactionInDb(conn,next);added.transactions.push(next)}
    }
    if(!owner){
      await writePlans(wallets,bundles,added,key=>metaValue(conn,key),(key,value)=>writeMeta(conn,key,value,null));
      if(hasChanges(added))await writeMeta(conn,restoreKey,JSON.stringify(added));
    }
  });
}
async function metaValue(conn:SQLite.SQLiteDatabase,key:string){
 return (await conn.getFirstAsync<{value:string}>('SELECT value FROM sync_meta WHERE key=?',[key]))?.value??null;
}
export async function rollbackRestore(){
 const db=await getDb();
 await db.withExclusiveTransactionAsync(async conn=>{
   const saved=validateRollback(await metaValue(conn,restoreKey),
     (await conn.getAllAsync<WalletRow>('SELECT * FROM wallets WHERE user_id IS NULL')).map(mapWalletRow),
     (await conn.getAllAsync<TransactionRow>('SELECT * FROM transactions WHERE user_id IS NULL')).map(mapTransactionRow));
   await checkPlans(saved,key=>metaValue(conn,key));
   for(const t of saved.transactions)await conn.runAsync('DELETE FROM transactions WHERE id=? AND user_id IS NULL',[t.id]);
   for(const w of saved.wallets)await conn.runAsync('DELETE FROM wallets WHERE id=? AND user_id IS NULL',[w.id]);
   for(const key of [restoreKey,...saved.plans.map(p=>p.key)])await conn.runAsync('DELETE FROM sync_meta WHERE key=?',[key]);
 });
}

export async function assignCategory(owner:string|null,selection:ReadonlyMap<string,string>,name:string,catalog?:{value:string;expected:string|null}){
 const db=await getDb();
 await db.withExclusiveTransactionAsync(async conn=>{
   for(const [id,expected] of selection){
     const row=await conn.getFirstAsync<TransactionRow>('SELECT * FROM transactions WHERE id=?',[id]);
     const previous=row?mapTransactionRow(row):undefined;
     if(previous&&(await transferRowsInDb(conn,previous)).length>1)throw Error(LINKED_TRANSFER_EDIT_MESSAGE);
     const changed=recategorize(previous,owner,expected,name);
     await conn.runAsync("UPDATE transactions SET category=?,updated_at=?,sync_status='pending' WHERE id=?",[changed.category,changed.updatedAt,id]);
   }
   if(catalog)await writeMeta(conn,catalogKey(owner),catalog.value,catalog.expected);
 });
}
