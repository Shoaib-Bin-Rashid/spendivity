/// <reference types="node" />
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll,expect,it,vi} from 'vitest';
import fixture from '../../docs/Spendly-Codex/acceptance.json';
import {evaluatePost} from './calculator';
import {computeWalletMetrics} from './ledger';
import {generateUuidV4,type Transaction,type Wallet} from './types';

const dir=mkdtempSync(join(tmpdir(),'spendly-restart-'));
let db:DatabaseSync|undefined;
vi.mock('expo-sqlite',()=>({
 openDatabaseAsync:async()=>{
   db=new DatabaseSync(join(dir,'synthetic.db'));
   const conn=db;
   const api={
     execAsync:(sql:string)=>conn.exec(sql),
     runAsync:(sql:string,args:string[]=[])=>conn.prepare(sql).run(...args),
     getAllAsync:(sql:string,args:string[]=[])=>conn.prepare(sql).all(...args),
     getFirstAsync:(sql:string,args:string[]=[])=>conn.prepare(sql).get(...args),
     async withExclusiveTransactionAsync(run:(tx:unknown)=>Promise<void>){
       conn.exec('BEGIN IMMEDIATE');
       try{await run(api);conn.exec('COMMIT')}catch(error){conn.exec('ROLLBACK');throw error}
     }
   };
   return api;
 }
}));
afterAll(()=>{db?.close();rmSync(dir,{recursive:true,force:true})});
async function reopen(){
 db?.close();db=undefined;
 vi.resetModules();
 return import('@/data/sqlite');
}
const stamp='2026-12-18T06:00:00.000Z';
const wallet:Wallet={id:generateUuidV4(),name:'Cash',userId:null,currencyCode:'BDT',kind:'cash',budgetStartDate:fixture.initial.localDate,budgetEndDate:fixture.initial.inclusiveEnd,createdAt:stamp,updatedAt:stamp,deletedAt:null,syncStatus:'pending',isDefault:true};
function tx(amountMinor:number,type:Transaction['type'],expression:string|null):Transaction{
 return {id:generateUuidV4(),walletId:wallet.id,userId:null,amountMinor,type,expression,note:'',category:expression?'General':'Opening Balance',occurredAt:stamp,createdAt:stamp,updatedAt:stamp,deletedAt:null,transferWalletId:null,syncStatus:'pending'};
}
it('reopens a disk SQLite ledger after every golden action and lost acknowledgement',async()=>{
 let local=await reopen();
 await local.createWalletAtomically(wallet,tx(+fixture.initial.openingMinor,'income',null));
 local=await reopen();
 const posted:Transaction[]=[];
 let today=wallet.budgetStartDate;
 for(const step of fixture.sequence){
   if(step.input){
     const result=evaluatePost(step.input);
     if(!result.ok)throw Error(result.error);
     if(step.action==='replaceStep3'){
       const original=posted[2];
       if(!original)throw Error('Missing step three');
       expect(await local.updateLocalTransactionIfActive({...original,amountMinor:result.minor,expression:step.input,updatedAt:'2026-12-18T07:01:00Z'},original.updatedAt)).toBe(true);
     }else{
       const item=tx(result.minor,step.action==='income'?'income':'expense',step.input);
       posted.push(await local.commitTransaction(item));
       local=await reopen();
       expect(await local.commitTransaction(item)).toEqual(item);
     }
   }else if(step.action==='undoStep4'){
     const income=posted[3];
     if(!income) throw Error('Missing step four');
     await local.softDeleteLocalTransaction(income.id,'2026-12-18T07:00:00Z',null);
   }else today='2026-12-19';
   local=await reopen();
   const saved=await local.listLocalTransactions();
   expect(computeWalletMetrics(wallet,saved,today)).toMatchObject({balanceMinor:+step.balanceMinor,todayExpenseMinor:+step.spentTodayMinor,remainingDays:step.days,avgDailyBudgetLeftMinor:+step.avgMinor});
   expect(await local.countPendingRecords()).toBe(posted.length+2);
 }
});

it('commits principal with loan state and rolls both back on a competing payment',async()=>{
 const local=await reopen();
 const key='plans_v1_guest_'+wallet.id+'_BDT_debt';
 const borrowed={...tx(100000,'income',null),category:'Principal · Borrow'};
 const repayment={...tx(40000,'expense',null),category:'Principal · Repay'};
 await local.commitTransaction(borrowed,{key,value:'1000',expected:null});
 await local.commitTransaction(repayment,{key,value:'600',expected:'1000'});
 await expect(local.commitTransaction({...repayment,id:generateUuidV4()},{key,value:'600',expected:'1000'})).rejects.toThrow();
 const rows=(await local.listLocalTransactions()).filter(t=>t.category.startsWith('Principal · '));
 expect(await local.getSyncMeta(key)).toBe('600');
 expect(computeWalletMetrics(wallet,rows,fixture.initial.localDate)).toMatchObject({balanceMinor:60000,todayIncomeMinor:0,todayExpenseMinor:0});
 const {summarize}=await import('./reports');
 expect(summarize(rows,wallet.id,wallet.budgetStartDate,wallet.budgetEndDate)).toMatchObject({earnedIncome:0,totalExpense:0});
});

it.runIf(process.env.SPENDLY_BENCH==='1')('profiles synthetic durable SQLite commit and reread over 10000 entries',async()=>{
 const local=await reopen();
 const other={...wallet,id:generateUuidV4(),name:'Bank'};
 await local.createWalletAtomically(other,null);
 const conn=db;
 if(!conn)throw Error('Database not ready');
 const insert=conn.prepare("INSERT INTO transactions(id,wallet_id,type,amount_minor,category,note,occurred_at,created_at,updated_at) VALUES (?,?,'expense',100,'Food','',?,?,?)");
 conn.exec('BEGIN');
 for(let i=0;i<10000;i++)insert.run(generateUuidV4(),i%2?other.id:wallet.id,stamp,stamp,stamp);
 conn.exec('COMMIT');
 const samples:number[]=[];
 const reload:number[]=[];
 const rss:number[]=[];
 for(let i=-5;i<100;i++){
   const item=tx(500,'expense','5');
   const start=performance.now();
   await local.commitTransaction(item);
   const committed=performance.now();
   const rows=await local.listLocalTransactions();
   computeWalletMetrics(wallet,rows,wallet.budgetStartDate);
   if(i>=0){
     samples.push(committed-start);
     reload.push(performance.now()-start);
     if(i%10===0)rss.push(Math.round(process.memoryUsage().rss/1048576));
   }
 }
 const launch:number[]=[];
 for(let i=0;i<10;i++){
   const start=performance.now();
   const reopened=await reopen();
   await reopened.listLocalWallets();
   await reopened.listLocalTransactions();
   launch.push(performance.now()-start);
 }
 function stats(list:number[]){
   const sorted=list.toSorted((a,b)=>a-b);
   return {p50:sorted[Math.ceil(sorted.length*.5)-1],p95:sorted[Math.ceil(sorted.length*.95)-1]};
 }
 expect(samples).toHaveLength(100);
 console.log(JSON.stringify({node:process.version,arch:process.arch,platform:process.platform,commitMs:stats(samples),commitReadMetricsMs:stats(reload),openAndReadMs:stats(launch),rssMiB:rss}));
},90000);
