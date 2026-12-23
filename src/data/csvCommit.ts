import {z} from 'zod';
import {dayInZone,deviceZone} from '@/domain/calendar';
import {CSV_IMPORT_MAX_ROWS,isUnsupportedCsvMovement,type CsvImportBatch} from '@/domain/csvImport';
import {checkLedgerTotals,MAX_SAFE_MINOR} from '@/domain/money';
import {TransactionSchema,type Transaction,type Wallet} from '@/domain/types';

export type CsvCommitResult={count:number;alreadyCommitted:boolean};
export function csvReceiptKey(owner:string|null,sessionId:string){
 if(owner!==null)z.string().uuid().parse(owner);
 return 'csv_import_v1_'+(owner??'guest')+'_'+z.string().uuid().parse(sessionId).toLowerCase();
}
function sameRevision(a:CsvImportBatch['expectedTransactions'],b:CsvImportBatch['expectedTransactions']){
 const normalize=(rows:CsvImportBatch['expectedTransactions'])=>JSON.stringify([...rows].sort((x,y)=>x.id.localeCompare(y.id)).map(({id,updatedAt,deletedAt})=>[id,updatedAt,deletedAt]));
 return normalize(a)===normalize(b);
}
/** Validate and canonicalize the immutable reviewed batch before either storage engine writes.
 * Existing receipts prove historical completion, even if imported rows were subsequently edited/deleted. */
export function csvCommitIntent(batch:CsvImportBatch,owner:string|null){
 if(batch.owner!==owner)throw Error('Import owner changed. Reopen the preview.');
 const key=csvReceiptKey(owner,batch.sessionId);
 if(!batch.transactions.length||batch.transactions.length>CSV_IMPORT_MAX_ROWS)throw Error('Invalid CSV batch size.');
 const rows=batch.transactions.map(row=>TransactionSchema.parse(row));
 const seen=new Set<string>();
 for(const row of rows){
   const session=batch.sessionId.toLowerCase();
   const suffix=(Number.parseInt(session.slice(-8),16)^Number.parseInt(row.id.slice(-8),16))>>>0;
   if(row.userId!==owner||row.deletedAt||row.syncStatus!=='pending'||row.amountMinor>MAX_SAFE_MINOR||
      row.transferWalletId||isUnsupportedCsvMovement(row.type,row.category,'')||seen.has(row.id)||
      row.id.toLowerCase().slice(0,-8)!==session.slice(0,-8)||suffix<2||suffix>CSV_IMPORT_MAX_ROWS+1)throw Error('Invalid CSV transaction.');
   seen.add(row.id);
 }
 const ids=new Set(rows.map(row=>row.walletId));
 if(ids.size>100)throw Error('Import into at most 100 wallets at a time.');
 if(batch.expectedWallets.length!==ids.size||new Set(batch.expectedWallets.map(w=>w.id)).size!==ids.size||batch.expectedWallets.some(w=>!ids.has(w.id)))throw Error('Invalid CSV wallet mapping.');
 if(new Set(batch.expectedTransactions.map(r=>r.id)).size!==batch.expectedTransactions.length)throw Error('Invalid CSV revision.');
 const value=JSON.stringify({
   rows:[...rows].sort((a,b)=>a.id.localeCompare(b.id)),
   wallets:[...batch.expectedWallets].sort((a,b)=>a.id.localeCompare(b.id)).map(({id,updatedAt,currencyCode})=>[id,updatedAt,currencyCode]),
   revisions:[...batch.expectedTransactions].sort((a,b)=>a.id.localeCompare(b.id)).map(({id,updatedAt,deletedAt})=>[id,updatedAt,deletedAt]),
 });
 return {key,value,rows,ids};
}
export function csvReceiptResult(receipt:string|undefined|null,value:string,count:number):CsvCommitResult|null{
 if(receipt==null)return null;
 if(receipt!==value)throw Error('This import already completed with different choices. Review a new import.');
 return {count,alreadyCommitted:true};
}
export function checkCsvRevision(batch:CsvImportBatch,rows:Transaction[],wallets:Wallet[],existing:Transaction[],now=Date.now()){
 const ids=new Set(rows.map(row=>row.walletId));
 for(const exp of batch.expectedWallets){
   const wallet=wallets.find(w=>w.id===exp.id);
   if(!wallet||wallet.userId!==batch.owner||wallet.archived||wallet.deletedAt||wallet.updatedAt!==exp.updatedAt||wallet.currencyCode!==exp.currencyCode)
     throw Error('Wallet changed. Review the CSV again.');
 }
 const relevant=existing.filter(tx=>tx.userId===batch.owner&&(ids.has(tx.walletId)||Boolean(tx.transferWalletId&&ids.has(tx.transferWalletId))));
 if(!sameRevision(batch.expectedTransactions,relevant))throw Error('History changed. Review possible duplicates again.');
 for(const row of rows){
   const wallet=wallets.find(w=>w.id===row.walletId)!;
   const instant=Date.parse(row.occurredAt),created=Date.parse(wallet.createdAt),zone=wallet.timeZone??deviceZone();
   if(!Number.isFinite(instant)||instant>now||!Number.isFinite(created)||instant<created||!row.effectiveDate||row.effectiveDate!==dayInZone(row.occurredAt,zone))
      throw Error('CSV date changed or is outside the wallet history.');
 }
 checkLedgerTotals([...relevant,...rows]);
}
