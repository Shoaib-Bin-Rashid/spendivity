import {describe,expect,it} from 'vitest';
import {csvRowId,prepareCsvImport,reviewCsvImport} from './csvImport';
import {serializeTransactionsToCsv} from './export';
import type {Wallet,Transaction} from './types';
const sessionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const nowIso='2027-01-31T04:00:00.000Z';
const wallet:Wallet={id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',userId:null,name:'Cash',currencyCode:'BDT',kind:'cash',timeZone:'Asia/Dhaka',budgetStartDate:'2027-01-01',budgetEndDate:'2027-02-01',isDefault:true,createdAt:'2027-01-01T02:00:00.000Z',updatedAt:nowIso,deletedAt:null,syncStatus:'pending'};
const tx:Transaction={id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',userId:null,walletId:wallet.id,transferWalletId:null,type:'expense',amountMinor:43100,category:'Transport',note:'\u09b0\u09bf\u0995\u09b6\u09be, \u09ac\u09be\u09b8\n\u0996\u09b0\u099a',expression:'431',occurredAt:'2027-01-30T04:00:00.000Z',effectiveDate:'2027-01-30',createdAt:nowIso,updatedAt:nowIso,deletedAt:null,syncStatus:'pending'};
const entry=(data:Partial<Transaction>={})=>({...tx,...data});
const review=(rows:Transaction[],existing:Transaction[]=[],target:Wallet=wallet)=>reviewCsvImport({source:serializeTransactionsToCsv(rows,[wallet]),sessionId,owner:null,nowIso,wallets:[target],existing,mapping:[{sourceWallet:'Cash',currencyCode:'BDT',walletId:target.id}]});
describe('reviewed CSV import',()=>{
 it('preserves Bangla and multiline notes, generates stable row IDs and requires explicit duplicate decisions',()=>{
   const r=review([tx,entry({id:sessionId})],[tx]);
   expect(r.rows.map(x=>x.transaction?.id)).toEqual([csvRowId(sessionId,2),csvRowId(sessionId,3)]);
   expect(r.rows[0]).toMatchObject({duplicateIds:[tx.id],duplicateLines:[3],transaction:{note:tx.note,amountMinor:43100}});
   expect(()=>prepareCsvImport(r,{2:'import'})).toThrow('duplicates');
   const batch=prepareCsvImport(r,{2:'import-duplicate',3:'import-duplicate'});
   expect(batch.transactions).toHaveLength(2);
   expect(batch.transactions[0]?.id).not.toBe(batch.transactions[1]?.id);
   expect(batch.expectedTransactions).toEqual([{id:tx.id,deletedAt:null,updatedAt:tx.updatedAt}]);
   expect(prepareCsvImport(r,{2:'import-duplicate',3:'skip'}).transactions).toHaveLength(1);
   expect(()=>prepareCsvImport(r,{2:'skip',3:'skip'})).toThrow('Select');
 });
 it('blocks linked movements, reserved categories, future dates, archived and wrong-currency wallets',()=>{
   const r=review([entry({category:'Principal · Lend'}),entry({category:'Transfer Fee'}),entry({category:'Opening Balance',type:'income'}),entry({effectiveDate:'2027-02-01'}),tx]);
   expect(r.rows.map(row=>row.issue)).toEqual(['unsupported-movement','unsupported-movement','unsupported-movement','date-outside-wallet',null]);
   expect(()=>prepareCsvImport(r,{2:'import'})).toThrow();
   expect(review([tx],[],{...wallet,archived:true}).rows[0]?.issue).toBe('invalid-wallet');
   expect(review([tx],[],{...wallet,currencyCode:'USD'}).rows[0]?.issue).toBe('currency-mismatch');
   expect(review([tx],[],{...wallet,userId:sessionId}).rows[0]?.issue).toBe('invalid-wallet');
 });
 it('requires mapping and omits broken calculation without changing the amount',()=>{
   const source=serializeTransactionsToCsv([entry({expression:'40+1'})],[wallet]);
   expect(reviewCsvImport({source,sessionId,owner:null,nowIso,wallets:[wallet],existing:[],mapping:[]}).rows[0]?.issue).toBe('unmapped-wallet');
   const r=review([entry({expression:'40+1'})],[entry({userId:sessionId})]);
   expect(r.rows[0]).toMatchObject({duplicateIds:[],transaction:{amountMinor:43100,expression:null},warnings:['Calculation omitted; imported amount is authoritative.']});
 });
});
