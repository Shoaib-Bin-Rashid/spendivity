import {checkLedgerTotals} from '@/domain/money';
import {catalogKey,recategorize} from '@/domain/categories';
import {additions,checkPlans,hasChanges,restoreKey,validateRollback,writePlans,type Bundle} from '@/domain/restore';
import {mapGuestCopy} from './commit';
import {csvCommitIntent,csvReceiptResult,checkCsvRevision,type CsvCommitResult} from './csvCommit';
import type {CsvImportBatch} from '@/domain/csvImport';
import type {PlanWrite} from './commit';
import { z } from 'zod';
import { TransactionSchema, WalletSchema, type Transaction, type Wallet } from '@/domain/types';
import { checkDuplicate, validateGuestImport, validateDestination, verifyRetry, verifyTransferRetry } from './commit';
import { assertTransferPair, linkedTransferRows, LINKED_TRANSFER_EDIT_MESSAGE, transferCompanionId, transferFeeDraftId } from '@/domain/transfer';

export interface SyncVersionRef { id: string; updatedAt: string }
type Table = 'wallets' | 'transactions';
let opening: Promise<IDBDatabase> | undefined;

function database(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('spendly', 1);
    req.onupgradeneeded = () => {
      try {
        const wallets = req.result.createObjectStore('wallets', { keyPath: 'id' });
        const txs = req.result.createObjectStore('transactions', { keyPath: 'id' });
        const meta = req.result.createObjectStore('meta');
        txs.createIndex('wallet_date', ['walletId', 'occurredAt']);
        txs.createIndex('destination', 'transferWalletId');
        txs.createIndex('category', 'category');
        // Keep legacy keys untouched. A failed upgrade rolls back all three stores.
        const read = (key: string, empty: string): unknown =>
          JSON.parse(localStorage.getItem('spendly_web_' + key + '_v1') ?? empty);
        for (const row of WalletSchema.array().parse(read('wallets', '[]'))) wallets.add(row);
        const rows=TransactionSchema.array().parse(read('txs', '[]'));
        checkLedgerTotals(rows);
        for (const row of rows) txs.add(row);
        const entries = z.record(z.string(), z.string()).parse(read('meta', '{}'));
        for (const [key, value] of Object.entries(entries)) meta.add(value, key);
      } catch (error) {
        req.transaction?.abort();
        reject(error);
      }
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); opening = undefined; };
      resolve(db);
    };
  });
  opening.catch(() => { opening = undefined; });
  return opening;
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Callbacks may await only requests on the same IndexedDB transaction.
// Resolve only after oncomplete, including for writes that fail late on quota.
async function run<T>(mode: IDBTransactionMode, execute: (db: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await database();
  const tx = db.transaction(['wallets', 'transactions', 'meta'], mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('Storage write aborted.'));
  });
  try {
    const [result] = await Promise.all([execute(tx), done]);
    if (mode === 'readwrite' && 'BroadcastChannel' in globalThis) {
      const channel = new BroadcastChannel('spendly-ledger');
      channel.postMessage('refresh');
      channel.close();
    }
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* transaction already closed */ }
    throw error;
  }
}

export function listAllLocalWalletsIncludingDeleted(): Promise<Wallet[]> {
  return run('readonly', db => read(db.objectStore('wallets').getAll()));
}

export function listAllLocalTransactionsIncludingDeleted(): Promise<Transaction[]> {
  return run('readonly', db => read(db.objectStore('transactions').getAll()));
}

export async function listLocalWallets(owner: string | null = null) {
  return (await listAllLocalWalletsIncludingDeleted())
    .filter(w => w.userId === owner && !w.deletedAt)
    .sort((a,b) => Number(b.isDefault) - Number(a.isDefault) || Date.parse(a.createdAt) - Date.parse(b.createdAt));
}

export async function listLocalTransactions(owner: string | null = null) {
  return (await listAllLocalTransactionsIncludingDeleted())
    .filter(t => t.userId === owner && !t.deletedAt)
    .sort((a,b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt) || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

async function ensureTotals(db:IDBTransaction,tx:Transaction){
  if(tx.deletedAt)return;
  const store=db.objectStore('transactions');
  const wallets=[tx.walletId,...(tx.transferWalletId?[tx.transferWalletId]:[])];
  for(const id of wallets){
    const range=IDBKeyRange.bound([id],[id,[]]);
    const source:Transaction[]=await read(store.index('wallet_date').getAll(range));
    const destination:Transaction[]=await read(store.index('destination').getAll(id));
    checkLedgerTotals([...source,...destination].filter(row=>row.id!==tx.id).concat(tx));
  }
}

async function merge(table: Table, row: Transaction | Wallet, expected?: string) {
  await run('readwrite', async db => {
    const store = db.objectStore(table);
    const previous: Transaction | Wallet | undefined = await read(store.get(row.id));
    if (previous && (previous.userId !== row.userId || (expected ? previous.updatedAt !== expected : previous.syncStatus !== 'synced'))) {
      throw new Error('Local record changed during sync. Retry.');
    }
    if("walletId" in row)await ensureTotals(db,row);
    await read(store.put(row));
  });
}

export const upsertLocalWallet = (wallet: Wallet, expected?: string) => merge('wallets', wallet, expected);
export const upsertLocalTransaction = (tx: Transaction, expected?: string) => merge('transactions', tx, expected);

async function checkWallets(db: IDBTransaction, tx: Transaction,historical=false) {
  if(!historical)await ensureTotals(db,tx);
  const wallets = db.objectStore('wallets');
  const source:Wallet|undefined=await read(wallets.get(tx.walletId));
  validateDestination(tx, source,
    tx.transferWalletId ? await read(wallets.get(tx.transferWalletId)) : undefined,historical);
  return source;
}

async function transferRowsInDb(db:IDBTransaction,row:Transaction){
 const companionId=transferCompanionId(row);
 if(!companionId)return [row];
 const companion:Transaction|undefined=await read(db.objectStore('transactions').get(companionId));
 return linkedTransferRows(row,companion);
}

export function commitTransaction(tx: Transaction, plan?:PlanWrite): Promise<Transaction> {
  return run('readwrite', async db => {
    const store = db.objectStore('transactions');
    const previous: Transaction | undefined = await read(store.get(tx.id));
    if (previous) return verifyRetry(previous, tx);
    await checkWallets(db, tx);
    await read(store.add(tx));
    if(plan){
      const meta=db.objectStore('meta');
      if(((await read(meta.get(plan.key)))??null)!==plan.expected) throw new Error('Plan changed. Reopen and retry.');
      await read(meta.put(plan.value,plan.key));
    }
    return tx;
  });
}

/** Same reviewed-batch revision and receipt contract as SQLite. */
export function commitCsvImport(batch:CsvImportBatch,owner:string|null):Promise<CsvCommitResult>{
 const {key,value,rows,ids}=csvCommitIntent(batch,owner);
 return run('readwrite',async db=>{
   const meta=db.objectStore('meta'),txs=db.objectStore('transactions'),ws=db.objectStore('wallets');
   const receipt:string|undefined=await read(meta.get(key));
   const retry=csvReceiptResult(receipt,value,rows.length);
   if(retry)return retry;
   const wallets:Wallet[]=[];
   const relevant=new Map<string,Transaction>();
   for(const id of ids){
     const wallet:Wallet|undefined=await read(ws.get(id));if(wallet)wallets.push(wallet);
     const source:Transaction[]=await read(txs.index('wallet_date').getAll(IDBKeyRange.bound([id],[id,[]])));
     const destination:Transaction[]=await read(txs.index('destination').getAll(id));
     for(const row of [...source,...destination])if(row.userId===owner)relevant.set(row.id,row);
   }
   checkCsvRevision(batch,rows,wallets,[...relevant.values()]);
   for(const row of rows)await read(txs.add(row));
   await read(meta.add(value,key));
   return {count:rows.length,alreadyCommitted:false};
 });
}

/** IndexedDB write has the same atomicity and retry rules as native. */
export function commitTransferTransaction(tx:Transaction,fee:Transaction|null):Promise<Transaction>{
 assertTransferPair(tx,fee);
 return run('readwrite',async db=>{
   const store=db.objectStore('transactions');
   const prior:Transaction|undefined=await read(store.get(tx.id));
   const priorFee:Transaction|undefined=await read(store.get(transferFeeDraftId(tx.id)));
   if(prior||priorFee)return verifyTransferRetry(prior,priorFee,tx,fee);
   const source=await checkWallets(db,tx);
   await read(store.add(tx));
   if(fee){
     const charged=await checkWallets(db,fee);
     if(!source||!charged||source.currencyCode!==charged.currencyCode)throw Error('Fee wallet must match transfer currency.');
     await read(store.add(fee));
   }
   return tx;
 });
}

function update(table: Table, row: Transaction | Wallet, expected: string) {
  return run('readwrite', async db => {
    const store = db.objectStore(table);
    const previous: Transaction | Wallet | undefined = await read(store.get(row.id));
    if (!previous || previous.deletedAt || previous.updatedAt !== expected || previous.userId !== row.userId) return false;
    if ('walletId' in row) {
      if('walletId' in previous&&(await transferRowsInDb(db,previous)).length>1)throw Error(LINKED_TRANSFER_EDIT_MESSAGE);
      await checkWallets(db,row);
    }
    else {
      const wallets:Wallet[]=await read(store.getAll());
      if(row.archived&&!wallets.some(w=>w.userId===row.userId&&w.id!==row.id&&!w.archived&&!w.deletedAt))return false;
      if('currencyCode' in previous&&row.currencyCode!==previous.currencyCode){
        const txs=db.objectStore('transactions');
        if(await read(txs.index('destination').count(row.id))||await read(txs.index('wallet_date').count(IDBKeyRange.bound([row.id],[row.id,[]]))))return false;
      }
    }
    await read(store.put({ ...row, syncStatus: 'pending' }));
    return true;
  });
}

export const updateLocalWalletIfActive = (w: Wallet, expected: string) => update('wallets', w, expected);
export const updateLocalTransactionIfActive = (t: Transaction, expected: string) => update('transactions', t, expected);

export async function createWalletAtomically(wallet: Wallet, openingTx: Transaction | null) {
  await run('readwrite', async db => {
    await read(db.objectStore('wallets').add(wallet));
    if(openingTx)checkLedgerTotals([openingTx]);
    if (openingTx) await read(db.objectStore('transactions').add(openingTx));
  });
}

export async function softDeleteLocalWallet(id: string, timestamp: string, owner: string | null = null) {
  await run('readwrite', async db => {
    const wallets = db.objectStore('wallets');
    const rows: Wallet[] = await read(wallets.getAll());
    const transactions: Transaction[] = await read(db.objectStore('transactions').getAll());
    const active = rows.filter(w => w.userId === owner && !w.deletedAt&&!w.archived);
    const wallet = active.find(w => w.id === id);
    if (!wallet || active.length < 2 || transactions.some(t => t.walletId === id || t.transferWalletId === id)) {
      throw new Error('Keep one wallet. Only empty wallets without history can be removed.');
    }
    await read(wallets.put({ ...wallet, updatedAt: timestamp, deletedAt: timestamp, syncStatus: 'pending' }));
  });
}

async function tombstone(id: string, timestamp: string, owner: string | null, restore: boolean,expected?:string) {
  await run('readwrite', async db => {
    const store = db.objectStore('transactions');
    const row: Transaction | undefined = await read(store.get(id));
    if (!row || row.userId !== owner || Boolean(row.deletedAt) !== restore || (expected && row.updatedAt!==expected)) throw new Error('Entry already changed.');
    const rows=await transferRowsInDb(db,row);
    if(rows.some(entry=>Boolean(entry.deletedAt)!==restore))throw Error('Linked transfer is out of sync. Refresh History.');
    const updatedAt=rows.length>1?new Date(Math.max(Date.parse(timestamp),...rows.map(entry=>Date.parse(entry.updatedAt)+1))).toISOString():timestamp;
    for(const entry of rows){
      if(restore)await checkWallets(db,{...entry,deletedAt:null});
      await read(store.put({...entry,updatedAt,deletedAt:restore?null:updatedAt,syncStatus:'pending'}));
    }
  });
}

export const softDeleteLocalTransaction = (id: string, timestamp: string, owner: string | null,expected?:string) => tombstone(id, timestamp, owner, false,expected);
export const restoreLocalTransaction = (id: string, timestamp: string, owner: string | null) => tombstone(id, timestamp, owner, true);

export async function listPendingWalletsForUser(userId: string, includeErrors = false) {
  return (await listAllLocalWalletsIncludingDeleted()).filter(w =>
    w.userId === userId && (includeErrors ? w.syncStatus !== 'synced' : w.syncStatus === 'pending'));
}

export async function listPendingTransactionsForUser(userId: string, includeErrors = false) {
  return (await listAllLocalTransactionsIncludingDeleted()).filter(t =>
    t.userId === userId && (includeErrors ? t.syncStatus !== 'synced' : t.syncStatus === 'pending'));
}

async function mark(table: Table, items: readonly SyncVersionRef[],failed=false) {
  if (!items.length) return;
  await run('readwrite', async db => {
    const store = db.objectStore(table);
    for (const item of items) {
      const row: Wallet | Transaction | undefined = await read(store.get(item.id));
      if (row && row.updatedAt === item.updatedAt && (!failed||row.syncStatus==='pending')) {
        await read(store.put({ ...row, syncStatus: failed ? 'error' : 'synced' }));
      }
    }
  });
}

export const markWalletsSynced = (items: readonly SyncVersionRef[]) => mark('wallets', items);
export const markTransactionsSynced = (items: readonly SyncVersionRef[]) => mark('transactions', items);
export const markWalletSyncError = (id:string,updatedAt:string)=>mark('wallets',[{id,updatedAt}],true);
export const markTransactionSyncError = (id:string,updatedAt:string)=>mark('transactions',[{id,updatedAt}],true);

export async function countPendingRecords(owner: string | null = null) {
  const rows = [...await listAllLocalWalletsIncludingDeleted(), ...await listAllLocalTransactionsIncludingDeleted()];
  return rows.filter(row => row.userId === owner && row.syncStatus !== 'synced').length;
}

export function getSyncMeta(key: string): Promise<string | null> {
  return run('readonly', async db => (await read(db.objectStore('meta').get(key))) ?? null);
}

export async function setSyncMeta(key: string, value: string, expected?: string | null) {
  await run('readwrite', async db => {
    const store = db.objectStore('meta');
    if (expected !== undefined && ((await read(store.get(key))) ?? null) !== expected) {
      throw new Error('Data changed. Reopen and retry.');
    }
    await read(store.put(value, key));
  });
}

export async function importGuest(wallets: Wallet[], transactions: Transaction[],owner?:string,bundles:Bundle[]=[],walletMap:Record<string,string>={}) {
  if (!Object.keys(walletMap).length) validateGuestImport(wallets, transactions);
  const added=additions();
  await run('readwrite', async db => {
    if(owner){
      const store=db.objectStore('meta');
      const copy=await mapGuestCopy(wallets,transactions,owner,
        async key=>(await read(store.get(key)))??null,async(key,id)=>{await read(store.add(id,key))},walletMap);
      wallets=copy.wallets;transactions=copy.transactions;
    }
    for (const row of [...wallets, ...transactions]) {
      if('walletId' in row)await checkWallets(db,row,true);
      const store = db.objectStore('walletId' in row ? 'transactions' : 'wallets');
      const previous: Wallet | Transaction | undefined = await read(store.get(row.id));
      if (previous) checkDuplicate(previous, row);
      else {
        const next={...row,syncStatus:'pending'} satisfies Wallet|Transaction;
        await read(store.add(next));
        if('walletId' in next)added.transactions.push(next);else added.wallets.push(next);
      }
    }
    checkLedgerTotals(await read(db.objectStore('transactions').getAll()));
    if(!owner){
      const meta=db.objectStore('meta');
      await writePlans(wallets,bundles,added,async key=>(await read(meta.get(key)))??null,async(key,value)=>{await read(meta.add(value,key))});
      if(hasChanges(added))await read(meta.put(JSON.stringify(added),restoreKey));
    }
  });
}
export async function rollbackRestore(){
 await run('readwrite',async db=>{
   const meta=db.objectStore('meta'),wallets=db.objectStore('wallets'),entries=db.objectStore('transactions');
   const saved=validateRollback(await read(meta.get(restoreKey)),await read(wallets.getAll()),await read(entries.getAll()));
   await checkPlans(saved,async key=>(await read(meta.get(key)))??null);
   for(const t of saved.transactions)await read(entries.delete(t.id));
   for(const w of saved.wallets)await read(wallets.delete(w.id));
   for(const key of [restoreKey,...saved.plans.map(p=>p.key)])await read(meta.delete(key));
 });
}

export async function assignCategory(owner:string|null,selection:ReadonlyMap<string,string>,name:string,catalog?:{value:string;expected:string|null}){
 await run('readwrite',async db=>{
   const store=db.objectStore('transactions');
   for(const [id,expected] of selection){
     const previous:Transaction|undefined=await read(store.get(id));
     if(previous&&(await transferRowsInDb(db,previous)).length>1)throw Error(LINKED_TRANSFER_EDIT_MESSAGE);
     await read(store.put(recategorize(previous,owner,expected,name)));
   }
   if(catalog){
     const meta=db.objectStore('meta'),key=catalogKey(owner);
     if(((await read(meta.get(key)))??null)!==catalog.expected)throw Error('Categories changed. Reopen to refresh.');
     await read(meta.put(catalog.value,key));
   }
 });
}
