/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { generateUuidV4, type Transaction, type Wallet } from '@/domain/types';
import * as storage from './sqlite';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    const db = new DatabaseSync(':memory:');
    const api = {
      execAsync: (sql: string) => db.exec(sql),
      runAsync: (sql: string, args: string[] = []) => db.prepare(sql).run(...args),
      getAllAsync: (sql: string, args: string[] = []) => db.prepare(sql).all(...args),
      getFirstAsync: (sql: string, args: string[] = []) => db.prepare(sql).get(...args),
      async withExclusiveTransactionAsync(work: (db: unknown) => Promise<void>) {
        db.exec('BEGIN');
        try { await work(api); db.exec('COMMIT'); }
        catch (error) { db.exec('ROLLBACK'); throw error; }
      },
    };
    return api;
  },
}));

const now = new Date().toISOString();
const cash: Wallet = {
  id: generateUuidV4(), userId: null, name: 'Cash', currencyCode: 'BDT', kind: 'cash',
  budgetStartDate: '2026-12-18', budgetEndDate: '2026-12-27', isDefault: true,
  createdAt: now, updatedAt: now, deletedAt: null, syncStatus: 'pending',
};
const tx: Transaction = {
  id: generateUuidV4(), userId: null, walletId: cash.id, transferWalletId: null, type: 'expense',
  amountMinor: 50000, expression: '500', category: 'Food', note: '', occurredAt: now,
  createdAt: now, updatedAt: now, deletedAt: null, syncStatus: 'pending',
};

it('rolls back an invalid opening transaction and retries a draft without duplicates', async () => {
  await expect(storage.createWalletAtomically(cash, { ...tx, amountMinor: -1 })).rejects.toThrow();
  expect(await storage.listLocalWallets()).toEqual([]);
  await storage.createWalletAtomically(cash, null);
  await storage.commitTransaction(tx);
  await storage.commitTransaction(tx);
  expect(await storage.listLocalTransactions()).toEqual([tx]);
  await expect(storage.commitTransaction({ ...tx, amountMinor: 1 })).rejects.toThrow();
  await expect(storage.softDeleteLocalWallet(cash.id, now)).rejects.toThrow();
  await storage.softDeleteLocalTransaction(tx.id, now, null);
  await expect(storage.commitTransaction(tx)).rejects.toThrow();
  await storage.restoreLocalTransaction(tx.id, now, null);
  expect(await storage.listLocalTransactions()).toEqual([tx]);
});

it('isolates owners and guards stale edits and cross-owner transfers', async () => {
  const owner = generateUuidV4();
  const bank = { ...cash, id: generateUuidV4(), userId: owner };
  await storage.createWalletAtomically(bank, null);
  expect(await storage.listLocalWallets(owner)).toEqual([bank]);
  expect(await storage.listLocalWallets(generateUuidV4())).toEqual([]);
  const item = { ...tx, id: generateUuidV4(), userId: owner, walletId: bank.id };
  await expect(storage.commitTransaction({ ...item, type: 'transfer', transferWalletId: cash.id })).rejects.toThrow();
  await storage.commitTransaction(item);
  expect(await storage.updateLocalTransactionIfActive(item, 'stale')).toBe(false);
  expect(await storage.countPendingRecords(owner)).toBe(2);
  expect(await storage.listLocalTransactions(owner)).toEqual([item]);
});

it('restores once and rolls back an import if a later ID conflicts', async () => {
  const source = { ...cash, id: generateUuidV4() };
  const item = { ...tx, id: generateUuidV4(), walletId: source.id };
  await storage.importGuest([source], [item]);
  await storage.importGuest([source], [item]);
  const next = { ...source, id: generateUuidV4() };
  await expect(storage.importGuest([next, source], [{ ...item, amountMinor: 10 }])).rejects.toThrow();
  expect(await storage.listLocalWallets()).not.toContainEqual(next);
  expect((await storage.listLocalTransactions()).filter(t => t.id === item.id)).toEqual([item]);
});

it('rejects stale plan edits on both creation and update', async () => {
  await storage.setSyncMeta('plan', 'initial', null);
  await expect(storage.setSyncMeta('plan', 'newer', null)).rejects.toThrow();
  await expect(storage.setSyncMeta('plan', 'newer', 'stale')).rejects.toThrow();
  await storage.setSyncMeta('plan', 'newer', 'initial');
  expect(await storage.getSyncMeta('plan')).toBe('newer');
});

it('copies guest data only on request, preserves sources and maps both transfer endpoints once',async()=>{
 const owner=generateUuidV4();
 const source={...cash,id:generateUuidV4()},target={...source,id:generateUuidV4(),name:'Bank'};
 const item:Transaction={...tx,id:generateUuidV4(),type:'transfer',walletId:source.id,transferWalletId:target.id};
 const guest=[source,target];
 await storage.importGuest(guest,[item]);
 await storage.importGuest(guest,[item],owner);
 await storage.importGuest(guest,[item],owner);
 const imported=await storage.listLocalWallets(owner);
 const rows=await storage.listLocalTransactions(owner);
 expect(rows).toHaveLength(1);
 expect(rows[0]?.walletId).toEqual(imported.find(w=>w.name===source.name)?.id);
 expect(rows[0]?.transferWalletId).toEqual(imported.find(w=>w.name==='Bank')?.id);
 expect(rows[0]?.id).not.toBe(item.id);
 expect(await storage.listLocalTransactions()).toContainEqual(item);
});

it('rejects a stale delete and a second undo without affecting the edited entry',async()=>{
 const entry={...tx,id:generateUuidV4()};
 await storage.commitTransaction(entry);
 const stamp=new Date(Date.now()+50).toISOString();
 expect(await storage.updateLocalTransactionIfActive({...entry,amountMinor:1234,updatedAt:stamp},entry.updatedAt)).toBe(true);
 await expect(storage.softDeleteLocalTransaction(entry.id,stamp,null,entry.updatedAt)).rejects.toThrow();
 await storage.softDeleteLocalTransaction(entry.id,stamp,null,stamp);
 await expect(storage.softDeleteLocalTransaction(entry.id,stamp,null)).rejects.toThrow();
 await storage.restoreLocalTransaction(entry.id,stamp,null);
 await expect(storage.restoreLocalTransaction(entry.id,stamp,null)).rejects.toThrow();
 expect((await storage.listLocalTransactions()).find(t=>t.id===entry.id)?.amountMinor).toBe(1234);
});

it('preserves archived wallet history, rejects postings to it, restores and protects the last wallet',async()=>{
 const userId=generateUuidV4();
 const a={...cash,id:generateUuidV4(),userId},b={...a,id:generateUuidV4()};
 await storage.createWalletAtomically(a,null);
 await storage.createWalletAtomically(b,null);
 const entry={...tx,id:generateUuidV4(),walletId:a.id,userId};
 await storage.commitTransaction(entry);
 const archived={...a,archived:true,sortRank:-1,periods:[{start:'2025-01-01',end:'2025-01-07'}]};
 expect(await storage.updateLocalWalletIfActive(archived,a.updatedAt)).toBe(true);
 expect(await storage.listLocalWallets(userId)).toContainEqual(archived);
 expect(await storage.listLocalTransactions(userId)).toContainEqual(entry);
 await expect(storage.commitTransaction({...entry,id:generateUuidV4()})).rejects.toThrow();
 expect(await storage.updateLocalWalletIfActive({...b,archived:true},b.updatedAt)).toBe(false);
 await expect(storage.softDeleteLocalWallet(b.id,now,userId)).rejects.toThrow();
 expect(await storage.updateLocalWalletIfActive({...archived,archived:false},a.updatedAt)).toBe(true);
 await storage.commitTransaction({...entry,id:generateUuidV4()});
});

it('rolls back only inserted guest rows, keeps original data and refuses to drop edits', async()=>{
 const w={...cash,id:generateUuidV4()};
 const item={...tx,id:generateUuidV4(),walletId:w.id};
 const original=await storage.listLocalWallets();
 await storage.importGuest([w],[item]);
 await storage.importGuest([w],[item]);
 await storage.rollbackRestore();
 expect(await storage.listLocalWallets()).toEqual(original);
 await storage.importGuest([w],[item]);
 await storage.updateLocalTransactionIfActive({...item,note:'edited'},item.updatedAt);
 await expect(storage.rollbackRestore()).rejects.toThrow();
 expect((await storage.listLocalTransactions()).find(t=>t.id===item.id)?.note).toBe('edited');
});

it('round trips plans with the ledger, aborts on conflicts, and rolls back atomically',async()=>{
 const {readLedger,exportLedger}=await import('@/domain/reportsBackup');
 const {readPlans,planKey}=await import('@/domain/restore');
 const w={...cash,id:generateUuidV4()};
 const goal={kind:'goal' as const,id:generateUuidV4(),name:'Trip',amount:15000,saved:5000,due:'2027-12-01'};
 const data=readLedger(exportLedger([w],[],[{walletId:w.id,items:[goal]}]));
 await storage.importGuest(data.wallets,[],undefined,data.plans);
 expect(await readPlans([w],storage.getSyncMeta)).toEqual(data.plans);
 const extra={...tx,id:generateUuidV4(),walletId:w.id};
 await expect(storage.importGuest([w],[extra],undefined,[{walletId:w.id,items:[{...goal,saved:9000}]}])).rejects.toThrow();
 expect((await storage.listLocalTransactions()).find(t=>t.id===extra.id)).toBeUndefined();
 await storage.rollbackRestore();
 expect(await storage.getSyncMeta(planKey(w,'goal'))).toBeNull();
});

it('renames categories as one write and rolls back if any selected version changed', async()=>{
 const owner=generateUuidV4(), w={...cash,userId:owner,id:generateUuidV4()};
 await storage.createWalletAtomically(w,null);
 const a={...tx,userId:owner,id:generateUuidV4(),walletId:w.id},b={...a,id:generateUuidV4()};
 await storage.commitTransaction(a);await storage.commitTransaction(b);
 await expect(storage.assignCategory(owner,new Map([[a.id,now],[b.id,'stale']]),'Lunch')).rejects.toThrow();
 expect((await storage.listLocalTransactions(owner)).map(t=>t.category)).toEqual(['Food','Food']);
 await storage.assignCategory(owner,new Map([[a.id,now],[b.id,now]]),'Lunch');
 expect((await storage.listLocalTransactions(owner)).map(t=>t.category)).toEqual(['Lunch','Lunch']);
 await expect(storage.assignCategory(owner,new Map([[a.id,now]]),'Opening Balance')).rejects.toThrow();
});

it('rejects unsafe wallet aggregates atomically including an inbound transfer',async()=>{
 const owner=generateUuidV4(),a={...cash,userId:owner,id:generateUuidV4()},b={...a,id:generateUuidV4()};
 await storage.createWalletAtomically(a,null);
 await storage.createWalletAtomically(b,null);
 const big:Transaction={...tx,type:'income',walletId:a.id,userId:owner,amountMinor:9000000000000000,id:generateUuidV4()};
 await storage.commitTransaction(big);
 const next:Transaction={...big,id:generateUuidV4(),amountMinor:8000000000000};
 await expect(storage.commitTransaction(next)).rejects.toThrow();
 await expect(storage.commitTransaction({...next,walletId:b.id,type:'transfer',transferWalletId:a.id})).rejects.toThrow();
 expect(await storage.listLocalTransactions(owner)).toEqual([big]);
});

it('never quarantines a newer local version after a delayed push rejection',async()=>{
 const row={...tx,id:generateUuidV4()};
 await storage.commitTransaction(row);
 const updatedAt=new Date(Date.parse(now)+500).toISOString();
 await storage.updateLocalTransactionIfActive({...row,updatedAt,note:'new'},now);
 await storage.markTransactionSyncError(row.id,now);
 expect((await storage.listLocalTransactions()).find(t=>t.id===row.id)?.syncStatus).toBe('pending');
});
