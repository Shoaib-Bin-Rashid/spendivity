/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect,it,vi } from 'vitest';
const db=new DatabaseSync(':memory:');
let interrupted=false;
vi.mock('expo-sqlite',()=>({openDatabaseAsync:async()=>({
 execAsync:(sql:string)=>{
   if(!interrupted&&sql.includes('ADD COLUMN sort_rank')){
     interrupted=true;
     throw Error('Simulated interruption');
   }
   db.exec(sql);
 },
 getAllAsync:(sql:string,args:string[]=[])=>db.prepare(sql).all(...args),
})}));
it('T20 retries a partially applied additive upgrade on populated previous schema',async()=>{
 db.exec(`
 CREATE TABLE wallets(id TEXT PRIMARY KEY,user_id TEXT,name TEXT,kind TEXT,currency_code TEXT,budget_start_date TEXT,budget_end_date TEXT,is_default INTEGER,created_at TEXT,updated_at TEXT,deleted_at TEXT,sync_status TEXT);
 CREATE TABLE transactions(id TEXT PRIMARY KEY,user_id TEXT,wallet_id TEXT,transfer_wallet_id TEXT,type TEXT,amount_minor INTEGER,expression TEXT,category TEXT,note TEXT,occurred_at TEXT,created_at TEXT,updated_at TEXT,deleted_at TEXT,sync_status TEXT);
 INSERT INTO wallets VALUES ('cash',null,'Cash','cash','BDT','2026-12-01','2026-12-31',1,'2026-12-01','2026-12-01',null,'pending');
 INSERT INTO transactions VALUES ('old',null,'cash',null,'expense',99000,'350+300+300+40','Food','note','2026-12-18T06:00:00Z','2026-12-18','2026-12-19',null,'pending');
 `);
 const store=await import('./sqlite');
 await expect(store.listLocalWallets()).rejects.toThrow('interruption');
 expect(await store.listLocalWallets()).toMatchObject([{id:'cash',budgetEndDate:'2026-12-31'}]);
 expect(await store.listLocalTransactions()).toMatchObject([{id:'old',amountMinor:99000,expression:'350+300+300+40',syncStatus:'pending',occurredAt:'2026-12-18T06:00:00Z'}]);
 expect(db.prepare('PRAGMA integrity_check').get()).toMatchObject({integrity_check:'ok'});
 db.close();
});
