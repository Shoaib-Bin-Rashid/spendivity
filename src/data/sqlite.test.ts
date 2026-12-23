/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { generateUuidV4, type Transaction, type Wallet } from '@/domain/types';
import * as storage from './sqlite';
import {csvRowId,prepareCsvImport,reviewCsvImport} from '@/domain/csvImport';
import {serializeTransactionsToCsv} from '@/domain/export';
import {csvReceiptKey} from './csvCommit';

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


it('atomic charged transfers roll back on a second-write failure and retry together without duplicates',async()=>{
 const {buildTransferFee}=await import('@/domain/transfer');
 const owner=generateUuidV4(),a={...cash,id:generateUuidV4(),userId:owner},b={...a,id:generateUuidV4(),name:'Bank'};
 await storage.createWalletAtomically(a,null);await storage.createWalletAtomically(b,null);
 const principal:Transaction={...tx,id:generateUuidV4(),userId:owner,type:'transfer',walletId:a.id,transferWalletId:b.id,amountMinor:100000,expression:'1000',category:'Transfer',note:'Test'};
 const charge=buildTransferFee(principal,a,b,a,2000,'20');
 const saved=await storage.commitTransferTransaction(principal,charge);
 expect(saved.id).toBe(principal.id);
 expect((await storage.commitTransferTransaction(principal,charge)).id).toBe(principal.id);
 expect((await storage.listLocalTransactions(owner)).map(r=>r.id).sort()).toEqual([principal.id,charge.id].sort());
 await expect(storage.commitTransferTransaction(principal,null)).rejects.toThrow();
 await expect(storage.commitTransferTransaction(principal,{...charge,amountMinor:2500})).rejects.toThrow();
 expect((await storage.listLocalTransactions(owner))).toHaveLength(2);

 const crowded={...a,id:generateUuidV4(),name:'Crowded'};
 await storage.createWalletAtomically(crowded,null);
 const large:Transaction={...tx,id:generateUuidV4(),userId:owner,walletId:crowded.id,amountMinor:9000000000000000};
 const almostFull:Transaction={...large,id:generateUuidV4(),amountMinor:7199254740000};
 await storage.commitTransaction(large);await storage.commitTransaction(almostFull);
 const nearLimit:Transaction={...principal,id:generateUuidV4(),walletId:crowded.id,amountMinor:900,expression:'9'};
 const failingFee=buildTransferFee(nearLimit,crowded,b,crowded,100,'1');
 await expect(storage.commitTransferTransaction(nearLimit,failingFee)).rejects.toThrow();
 const rows=await storage.listLocalTransactions(owner);
 expect(rows.some(row=>row.id===nearLimit.id||row.id===failingFee.id)).toBe(false);
 expect(rows).toHaveLength(4);
});


it('linked charged transfer delete and restore are atomic from either side and edits cannot detach the charge',async()=>{
 const {buildTransferFee}=await import('@/domain/transfer');
 const owner=generateUuidV4(),a={...cash,id:generateUuidV4(),userId:owner},b={...a,id:generateUuidV4(),name:'Bank'};
 await storage.createWalletAtomically(a,null);await storage.createWalletAtomically(b,null);
 const principal:Transaction={...tx,id:generateUuidV4(),userId:owner,type:'transfer',walletId:a.id,transferWalletId:b.id,amountMinor:100000,expression:'1000',category:'Transfer'};
 const fee=buildTransferFee(principal,a,b,a,2000,'20');
 await storage.commitTransferTransaction(principal,fee);
 await expect(storage.updateLocalTransactionIfActive({...principal,amountMinor:200000},principal.updatedAt)).rejects.toThrow('must stay together');
 await expect(storage.updateLocalTransactionIfActive({...fee,amountMinor:5000},fee.updatedAt)).rejects.toThrow('must stay together');
 await expect(storage.assignCategory(owner,new Map([[fee.id,fee.updatedAt]]),'Food')).rejects.toThrow('must stay together');
 await storage.softDeleteLocalTransaction(fee.id,new Date().toISOString(),owner,fee.updatedAt);
 expect(await storage.listLocalTransactions(owner)).toEqual([]);
 await storage.restoreLocalTransaction(principal.id,new Date().toISOString(),owner);
 const restored=await storage.listLocalTransactions(owner);
 expect(restored.map(row=>row.id).sort()).toEqual([principal.id,fee.id].sort());
 const current=restored.find(row=>row.id===principal.id)!;
 await storage.softDeleteLocalTransaction(principal.id,new Date().toISOString(),owner,current.updatedAt);
 expect(await storage.listLocalTransactions(owner)).toEqual([]);
 await storage.restoreLocalTransaction(fee.id,new Date().toISOString(),owner);
 expect(await storage.listLocalTransactions(owner)).toHaveLength(2);
});

it('keeps both sides linked when guest charged transfer is copied into an account',async()=>{
 const {buildTransferFee,transferFeeDraftId}=await import('@/domain/transfer');
 const owner=generateUuidV4(),a={...cash,id:generateUuidV4()},b={...a,id:generateUuidV4(),name:'Bank'};
 const principal:Transaction={...tx,id:generateUuidV4(),type:'transfer',walletId:a.id,transferWalletId:b.id,amountMinor:100000,category:'Transfer'};
 const fee=buildTransferFee(principal,a,b,a,2000,'20');
 // Both orders and repeated login/copy must preserve the relationship.
 await storage.importGuest([a,b],[fee,principal],owner);
 await storage.importGuest([a,b],[principal,fee],owner);
 const copied=await storage.listLocalTransactions(owner);
 expect(copied).toHaveLength(2);
 const copiedPrincipal=copied.find(row=>row.type==='transfer')!;
 expect(copied.find(row=>row.type==='expense')?.id).toBe(transferFeeDraftId(copiedPrincipal.id));
 await storage.softDeleteLocalTransaction(copiedPrincipal.id,new Date().toISOString(),owner,copiedPrincipal.updatedAt);
 expect(await storage.listLocalTransactions(owner)).toHaveLength(0);
});


it('fixed-cost metadata persists per wallet and repeated settlement/undo never double deducts',async()=>{
 const {fixedCostKey,fixedCostPayment,fixedCostRows,newFixedCost,readFixedCosts,walletCashWithReserves}=await import('@/domain/fixedCosts');
 const {computeWalletBalanceMinor}=await import('@/domain/ledger');
 const owner=generateUuidV4(),a={...cash,userId:owner,id:generateUuidV4()},b={...a,id:generateUuidV4()};
 await storage.createWalletAtomically(a,null);await storage.createWalletAtomically(b,null);
 const opening:Transaction={...tx,type:'income',category:'Opening Balance',walletId:a.id,userId:owner,id:generateUuidV4(),amountMinor:295000};
 await storage.commitTransaction(opening);
 const rent=newFixedCost('Rent','950');
 const settings={nextDate:'2027-01-02',costs:[rent]};
 await storage.setSyncMeta(fixedCostKey(a),JSON.stringify(settings),null);
 expect(await storage.getSyncMeta(fixedCostKey(b))).toBeNull();
 const persisted=readFixedCosts(await storage.getSyncMeta(fixedCostKey(a)));
 const project=async()=>{const rows=await storage.listLocalTransactions(owner);return walletCashWithReserves(computeWalletBalanceMinor(a.id,rows),30,false,fixedCostRows(persisted,rows,a.id));};
 expect(await project()).toMatchObject({grossCashMinor:295000,usableCashMinor:200000,reservedMinor:95000});
 const draft=fixedCostPayment(rent,a.id);
 const payment:Transaction={...tx,id:draft.draftId,userId:owner,walletId:a.id,type:draft.type,category:draft.category,note:draft.note,amountMinor:draft.amountMinor,expression:null};
 await storage.commitTransaction(payment);await storage.commitTransaction(payment);
 expect((await storage.listLocalTransactions(owner))).toHaveLength(2);
 expect(await project()).toMatchObject({grossCashMinor:200000,usableCashMinor:200000,reservedMinor:0});
 await storage.softDeleteLocalTransaction(payment.id,new Date().toISOString(),owner,payment.updatedAt);
 expect(await project()).toMatchObject({grossCashMinor:295000,usableCashMinor:200000,reservedMinor:95000});
 await storage.restoreLocalTransaction(payment.id,new Date().toISOString(),owner);
 expect(await project()).toMatchObject({grossCashMinor:200000,usableCashMinor:200000,reservedMinor:0});
 expect(readFixedCosts(await storage.getSyncMeta(fixedCostKey(a)))).toEqual(settings);
});

it('CSV imports identical reviewed purchases once and rejects changed receipts, wallet mapping, or history',async()=>{
 const owner=generateUuidV4(),wallet={...cash,id:generateUuidV4(),userId:owner};
 await storage.createWalletAtomically(wallet,null);
 const sample={...tx,userId:owner,walletId:wallet.id};
 const session=generateUuidV4();
 async function batch(sessionId=generateUuidV4()){
   const source=serializeTransactionsToCsv([sample,{...sample,id:generateUuidV4()}],[wallet]);
   return prepareCsvImport(reviewCsvImport({source,sessionId,owner,nowIso:now,wallets:[wallet],
    existing:await storage.listAllLocalTransactionsIncludingDeleted(),mapping:[{sourceWallet:wallet.name,currencyCode:wallet.currencyCode,walletId:wallet.id}]}),{2:'import-duplicate',3:'import-duplicate'});
 }
 const first=await batch(session);
 await expect(storage.commitCsvImport(first,null)).rejects.toThrow('owner');
 await expect(storage.commitCsvImport(first,owner)).resolves.toEqual({count:2,alreadyCommitted:false});
 await expect(storage.commitCsvImport(first,owner)).resolves.toEqual({count:2,alreadyCommitted:true});
 expect((await storage.listLocalTransactions(owner)).map(row=>row.id).sort()).toEqual(first.transactions.map(row=>row.id).sort());
 await expect(storage.commitCsvImport({...first,transactions:first.transactions.slice(0,1)},owner)).rejects.toThrow('different choices');
 const stale=await batch();
 await storage.commitTransaction({...sample,id:generateUuidV4()});
 await expect(storage.commitCsvImport(stale,owner)).rejects.toThrow('History changed');
 expect(await storage.getSyncMeta(csvReceiptKey(owner,stale.sessionId))).toBeNull();
 const staleWallet=await batch();
 expect(await storage.updateLocalWalletIfActive({...wallet,name:'Renamed',updatedAt:new Date(Date.parse(now)+1000).toISOString()},wallet.updatedAt)).toBe(true);
 await expect(storage.commitCsvImport(staleWallet,owner)).rejects.toThrow('Wallet changed');
 expect(await storage.listLocalTransactions(owner)).toHaveLength(3);
});
it('CSV collision in second row rolls back first row and receipt even if collision belongs to another owner',async()=>{
 const owner=generateUuidV4(),wallet={...cash,id:generateUuidV4(),userId:owner};
 const other={...cash,id:generateUuidV4(),userId:generateUuidV4()};
 await storage.createWalletAtomically(wallet,null);
 await storage.createWalletAtomically(other,null);
 const sessionId=generateUuidV4();
 const sample={...tx,userId:owner,walletId:wallet.id};
 const collision={...sample,id:csvRowId(sessionId,3),userId:other.userId,walletId:other.id,syncStatus:'synced' as const};
 await storage.commitTransaction(collision);
 const source=serializeTransactionsToCsv([sample,{...sample,id:generateUuidV4()}],[wallet]);
 const batch=prepareCsvImport(reviewCsvImport({source,sessionId,owner,nowIso:now,wallets:[wallet],
  existing:await storage.listAllLocalTransactionsIncludingDeleted(),mapping:[{sourceWallet:wallet.name,currencyCode:wallet.currencyCode,walletId:wallet.id}]}),{2:'import-duplicate',3:'import-duplicate'});
 await expect(storage.commitCsvImport(batch,owner)).rejects.toThrow('ID conflict');
 expect(await storage.listLocalTransactions(owner)).toEqual([]);
 expect(await storage.listLocalTransactions(other.userId)).toEqual([collision]);
 expect(await storage.getSyncMeta(csvReceiptKey(owner,sessionId))).toBeNull();
});
