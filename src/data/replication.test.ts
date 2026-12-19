/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { generateUuidV4, type Transaction, type Wallet } from '@/domain/types';
import {computeWalletBalanceMinor} from '@/domain/ledger';
const owner=generateUuidV4();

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
  id: generateUuidV4(), userId: owner, name: 'Cash', currencyCode: 'BDT', kind: 'cash',
  budgetStartDate: '2026-12-18', budgetEndDate: '2026-12-27', isDefault: true,
  createdAt: now, updatedAt: now, deletedAt: null, syncStatus: 'pending',
};
const tx: Transaction = {
  id: generateUuidV4(), userId: owner, walletId: cash.id, transferWalletId: null, type: 'expense',
  amountMinor: 50000, expression: '500', category: 'Food', note: '', occurredAt: now,
  createdAt: now, updatedAt: now, deletedAt: null, syncStatus: 'pending',
};

type Row=Record<string,unknown>&{id:string;revision:number;user_id:string};
type Table='transactions'|'wallets';
const tables={wallets:new Map<string,Row>(),transactions:new Map<string,Row>()};
let revision=0,lost=false,cutoff=1000;
const remote={
 from(table:Table){
  const rows=tables[table];
  let cursor=0;
  const query={
   eq:()=>query,gt:(_key:string,value:number)=>{cursor=value;return query},
   order:()=>query,
   range:async(_:number,end:number)=>({data:Array.from(rows.values()).filter(r=>r.revision>cursor).sort((a,b)=>a.revision-b.revision).slice(0,Math.min(end+1,cutoff)),error:null})
  };
  return {select:()=>query,upsert:([item]:[Row])=>({select:()=>({single:async()=>{
   const previous=rows.get(item.id);
   if(previous&&previous.revision!==item.base_revision)return {error:{code:'40001'}};
   const next={...item,updated_at:new Date(Date.parse(now)+ ++revision).toISOString(),revision};
   rows.set(item.id,next);
   if(lost){lost=false;throw Error('Acknowledgement lost')}
   return {data:{id:item.id,revision},error:null};
  }})})};
 }
};
vi.mock('./supabase',()=>({getSupabaseClient:()=>remote}));
async function device(){
 vi.resetModules();
 const db=await import('./sqlite');
 const sync=await import('./sync');
 return {db,run:()=>sync.syncWithSupabase(owner),key:sync.resolutionKey};
}
async function pair(){
 tables.wallets.clear();tables.transactions.clear();cutoff=1000;lost=false;
 const a=await device(),b=await device();
 await a.db.createWalletAtomically(cash,null);
 await a.run();await b.run();
 return {a,b};
}
it.each([true,false])('T24 preserves both identical purchases with reversed reconnect %s',async reverse=>{
 const {a,b}=await pair();
 await a.db.commitTransaction(tx);
 await b.db.commitTransaction({...tx,id:generateUuidV4()});
 for(const d of reverse?[b,a,b]:[a,b,a])await d.run();
 for(const d of [a,b]){
  const rows=await d.db.listLocalTransactions(owner);
  expect(rows).toHaveLength(2);
  expect(computeWalletBalanceMinor(cash.id,rows)).toBe(-100000);
 }
});
it('T25 resumes shortened pages, offline undo and lost acknowledgement',async()=>{
 const {a,b}=await pair();
 await a.db.commitTransaction(tx);
 lost=true;
 await expect(a.run()).rejects.toThrow('lost');
 await a.run();
 expect(await a.db.countPendingRecords(owner)).toBe(0);
 await a.db.softDeleteLocalTransaction(tx.id,new Date(Date.now()+100).toISOString(),owner);
 for(let i=0;i<6;i++)await a.db.commitTransaction({...tx,id:generateUuidV4()});
 await a.run();
 cutoff=2;
 await b.run();
 expect(await b.db.listLocalTransactions(owner)).toHaveLength(6);
 expect(await b.db.listAllLocalTransactionsIncludingDeleted()).toHaveLength(7);
});
it.each(['local','remote'])('T26 preserves both versions until %s choice',async choice=>{
 const {a,b}=await pair();
 await a.db.commitTransaction(tx);await a.run();await b.run();
 for(const [d,n] of [[a,100],[b,200]] as const){
   const [entry]=await d.db.listLocalTransactions(owner);
   if(!entry)throw Error('Entry missing');
   await d.db.updateLocalTransactionIfActive({...entry,amountMinor:n,updatedAt:new Date(Date.now()+1000).toISOString()},entry.updatedAt);
 }
 await a.run();
 await expect(b.run()).rejects.toThrow('Sync conflict');
 const raw=await b.db.getSyncMeta('conflict_'+owner);
 expect(raw).toContain('"amountMinor":100');
 expect(raw).toContain('"amountMinor":200');
 await b.db.setSyncMeta(b.key(owner,tx),choice+raw);
 await b.run();await a.run();
 for(const d of [a,b])expect((await d.db.listLocalTransactions(owner))[0]?.amountMinor).toBe(choice==='local'?200:100);
});
it('T27 retries a single transfer after lost acknowledgement',async()=>{
 const {a,b}=await pair();
 const bank={...cash,id:generateUuidV4(),name:'Bank'};
 await a.db.createWalletAtomically(bank,null);await a.run();
 await a.db.commitTransaction({...tx,type:'transfer',transferWalletId:bank.id});
 lost=true;await expect(a.run()).rejects.toThrow();
 await b.run();await a.run();
 for(const device of [a,b]){
   const rows=await device.db.listLocalTransactions(owner);
   expect(rows).toHaveLength(1);
   expect(computeWalletBalanceMinor(bank.id,rows)).toBe(50000);
   expect(computeWalletBalanceMinor(cash.id,rows)).toBe(-50000);
 }
});
