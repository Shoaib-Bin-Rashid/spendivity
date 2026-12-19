/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect,it,vi } from 'vitest';
import { computeWalletBalanceMinor } from './ledger';
import { generateUuidV4,type Transaction,type Wallet } from './types';
import { dayInZone } from './calendar';

let db:DatabaseSync;
vi.mock('expo-sqlite',()=>({
 openDatabaseAsync:async()=>{
   const file=process.env.SPENDLY_SOAK;
   if(!file||!/^\/private\/tmp\/spendly-soak-[a-zA-Z0-9_]+\/test\.db$/.test(file))throw Error('Synthetic path only');
   db=new DatabaseSync(file);
   const api={
     execAsync:(sql:string)=>db.exec(sql),
     runAsync:(sql:string,args:string[]=[])=>db.prepare(sql).run(...args),
     getAllAsync:(sql:string,args:string[]=[])=>db.prepare(sql).all(...args),
     getFirstAsync:(sql:string,args:string[]=[])=>db.prepare(sql).get(...args),
     async withExclusiveTransactionAsync(run:(tx:unknown)=>Promise<void>){
       db.exec('BEGIN IMMEDIATE');
       try{await run(api);db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
     }
   };
   return api;
 }
}));
it.runIf(Boolean(process.env.SPENDLY_SOAK))('reopens a synthetic offline wallet in a fresh process, verifies receipts and posts once',async()=>{
  const store=await import('@/data/sqlite');
  const stamp=new Date().toISOString();
  const day=dayInZone(stamp,'Asia/Dhaka');
  const wallets=await store.listLocalWallets();
  const index=Number(process.env.SPENDLY_STEP);
  const w:Wallet=wallets[0]??{id:generateUuidV4(),userId:null,name:'Soak',kind:'cash',currencyCode:'BDT',timeZone:'Asia/Dhaka',budgetStartDate:day,budgetEndDate:day,isDefault:true,createdAt:stamp,updatedAt:stamp,deletedAt:null,syncStatus:'pending'};
  if(!index) await store.createWalletAtomically(w,null);
  expect(w.timeZone).toBe('Asia/Dhaka');
  const rows=await store.listLocalTransactions();
  expect(rows.length).toBe(index);
  for(const row of rows){
    expect(row.effectiveDate).toBe(dayInZone(row.occurredAt,w.timeZone));
    expect(row.syncStatus).toBe('pending');
  }
  const row:Transaction={id:generateUuidV4(),userId:null,walletId:w.id,transferWalletId:null,type:index%2?'expense':'income',amountMinor:100+index,category:'Test',expression:null,note:'',effectiveDate:day,occurredAt:stamp,createdAt:stamp,updatedAt:stamp,deletedAt:null,syncStatus:'pending'};
  await store.commitTransaction(row);
  await store.commitTransaction(row);
  const expected=index%2?-Math.ceil(index/2):100+index/2;
  expect(computeWalletBalanceMinor(w.id,await store.listLocalTransactions())).toBe(expected);
  expect(await store.countPendingRecords()).toBe(index+2);
  db.close();
});
