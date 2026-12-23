import {z} from 'zod';
import {previewCsv} from './reportsBackup';
import {category} from './categories';
import {specialCategories} from './effects';
import {evaluatePost} from './calculator';
import {dayInZone,deviceZone,instantInZone,localDay} from './calendar';
import {checkLedgerTotals,MAX_SAFE_MINOR} from './money';
import {TransactionSchema,type Transaction,type Wallet} from './types';

export const CSV_IMPORT_MAX_ROWS=1000;
export const CSV_IMPORT_MAX_CHARS=1_000_000;
type SourceRow=ReturnType<typeof previewCsv>[number];
export type CsvWalletMapping={sourceWallet:string;currencyCode:string;walletId:string};
export type CsvImportIssue='invalid-row'|'unsupported-movement'|'unmapped-wallet'|'invalid-wallet'|'currency-mismatch'|'date-outside-wallet'|'invalid-category'|'invalid-note'|'row-id-conflict';
export type CsvImportRow={
  source:SourceRow;
  transaction:Transaction|null;
  issue:CsvImportIssue|null;
  duplicateIds:string[];
  duplicateLines:number[];
  warnings:string[];
};
export type CsvImportInput={
 source:string;sessionId:string;owner:string|null;nowIso:string;wallets:readonly Wallet[];existing:readonly Transaction[];
 mapping:readonly CsvWalletMapping[];
};
export type CsvImportReview={
 sessionId:string;owner:string|null;nowIso:string;
 rows:CsvImportRow[];wallets:Wallet[];existing:Transaction[];
};
export type CsvImportChoice='import'|'import-duplicate'|'skip';
export type CsvImportBatch={
 sessionId:string;owner:string|null;transactions:Transaction[];
 expectedWallets:Pick<Wallet,'id'|'updatedAt'|'currencyCode'>[];
 // Includes all existing active/deleted rows touching the destination wallets.
 // The persistence layer rechecks this revision before the atomic first commit.
 expectedTransactions:{id:string;updatedAt:string;deletedAt:string|null}[];
};
export function parseImportSource(source:string){
 if(source.length>CSV_IMPORT_MAX_CHARS)throw Error('CSV is too large. Import smaller files.');
 const rows=previewCsv(source);
 if(rows.length>CSV_IMPORT_MAX_ROWS)throw Error('Import at most 1,000 rows at a time.');
 if(!rows.length)throw Error('No transaction rows found.');
 return rows;
}
export function csvRowId(sessionId:string,line:number){
 const id=z.string().uuid().parse(sessionId).toLowerCase();
 if(!Number.isInteger(line)||line<2||line>CSV_IMPORT_MAX_ROWS+1)throw Error('Invalid CSV row number.');
 // An injective transformation of the random import UUID for each row within a batch.
 // Does not derive identity from purchase amount/date, so identical purchases remain distinct.
 const suffix=(Number.parseInt(id.slice(-8),16)^line)>>>0;
 return id.slice(0,-8)+suffix.toString(16).padStart(8,'0');
}
export function isUnsupportedCsvMovement(type:string,cat:string,target:string){
 const normalized=cat.trim().toLowerCase();
 return !['expense','income'].includes(type)||Boolean(target)||
   ['opening balance','transfer','transfer fee',...specialCategories.map(s=>s.toLowerCase())].includes(normalized)||
   /^(principal|balance adjustment)\s*[·:]/.test(normalized);
}
function stampForDay(date:string,wallet:Wallet,nowIso:string){
 const zone=wallet.timeZone??deviceZone();
 const created=Date.parse(wallet.createdAt),now=Date.parse(nowIso);
 if(!Number.isFinite(created)||!Number.isFinite(now)||date<dayInZone(wallet.createdAt,zone)||date>dayInZone(nowIso,zone))return null;
 const noon=instantInZone(date+' 12:00',zone);
 if(!noon)return null;
 const stamp=new Date(Math.min(now,Math.max(created,Date.parse(noon)))).toISOString();
 return dayInZone(stamp,zone)===date?stamp:null;
}
function similar(a:Transaction,b:Transaction){
 return a.userId===b.userId&&a.walletId===b.walletId&&a.type===b.type&&a.amountMinor===b.amountMinor&&localDay(a)===localDay(b);
}
function sourceKey(wallet:string,currency:string){return JSON.stringify([wallet,currency]);}
export function reviewCsvImport(input:CsvImportInput):CsvImportReview{
 const {sessionId,owner,nowIso}=input;
 z.string().uuid().parse(sessionId);
 if(owner!==null)z.string().uuid().parse(owner);
 if(!Number.isFinite(Date.parse(nowIso)))throw Error('Invalid review date.');
 const source=parseImportSource(input.source);
 const byId=new Map(input.wallets.filter(w=>w.userId===owner).map(w=>[w.id,w]));
 const existing=input.existing.filter(tx=>tx.userId===owner);
 const existingIds=new Set(existing.map(tx=>tx.id));
 const mapping=new Map(input.mapping.map(m=>[sourceKey(m.sourceWallet,m.currencyCode),m.walletId]));
 if(mapping.size!==input.mapping.length)throw Error('Choose one destination per source wallet and currency.');
 const rows:CsvImportRow[]=source.map(row=>{
   const base:CsvImportRow={source:row,transaction:null,issue:null,duplicateIds:[],duplicateLines:[],warnings:[]};
   function block(issue:CsvImportIssue){return {...base,issue};}
   if(!row.valid||row.amountMinor===null||row.amountMinor>MAX_SAFE_MINOR)return block('invalid-row');
   if(isUnsupportedCsvMovement(row.type,row.category,row.target))return block('unsupported-movement');
   const walletId=mapping.get(sourceKey(row.wallet,row.currency));
   if(!walletId)return block('unmapped-wallet');
   const wallet=byId.get(walletId);
   if(!wallet||wallet.deletedAt||wallet.archived)return block('invalid-wallet');
   if(wallet.currencyCode!==row.currency)return block('currency-mismatch');
   const stamp=stampForDay(row.date,wallet,nowIso);
   if(!stamp)return block('date-outside-wallet');
   const cat=category.safeParse(row.category);
   if(!cat.success)return block('invalid-category');
   if(row.note.length>240)return block('invalid-note');
   const id=csvRowId(sessionId,row.line);
   if(existingIds.has(id))return block('row-id-conflict');
   const expression=evaluatePost(row.expression);
   const cleanExpression=expression.ok&&expression.minor===row.amountMinor?expression.cleanedExpression:null;
   if(row.expression&&!cleanExpression)base.warnings.push('Calculation omitted; imported amount is authoritative.');
   const transaction=TransactionSchema.parse({
      id,userId:owner,walletId:wallet.id,transferWalletId:null,type:row.type,amountMinor:row.amountMinor,
      expression:cleanExpression,category:cat.data,note:row.note,occurredAt:stamp,effectiveDate:row.date,
      createdAt:nowIso,updatedAt:nowIso,deletedAt:null,syncStatus:'pending',
   });
   base.transaction=transaction;
   base.duplicateIds=existing.filter(tx=>!tx.deletedAt&&similar(transaction,tx)).map(tx=>tx.id).sort();
   return base;
 });
 for(const row of rows){
   if(!row.transaction)continue;
   row.duplicateLines=rows.filter(other=>other!==row&&other.transaction&&similar(row.transaction!,other.transaction)).map(other=>other.source.line);
 }
 return {sessionId,owner,nowIso,rows,wallets:[...byId.values()],existing};
}
export function prepareCsvImport(review:CsvImportReview,choices:Readonly<Record<number,CsvImportChoice>>):CsvImportBatch{
 const recognized=new Set(review.rows.map(row=>row.source.line));
 if(Object.keys(choices).some(line=>!recognized.has(Number(line))))throw Error('Unknown CSV row.');
 const transactions:Transaction[]=[];
 for(const row of review.rows){
   const action=choices[row.source.line];
   if(!action||action==='skip')continue;
   if(!row.transaction||row.issue)throw Error('Invalid CSV rows must be skipped.');
   if(action!=='import'&&action!=='import-duplicate')throw Error('Unknown import choice.');
   if((row.duplicateIds.length||row.duplicateLines.length)&&action!=='import-duplicate')throw Error('Review potential duplicates explicitly.');
   transactions.push(row.transaction);
 }
 if(!transactions.length)throw Error('Select at least one valid transaction.');
 checkLedgerTotals([...review.existing,...transactions]);
 const ids=new Set(transactions.map(tx=>tx.walletId));
 const expectedWallets=review.wallets.filter(w=>ids.has(w.id)).map(({id,updatedAt,currencyCode})=>({id,updatedAt,currencyCode}));
 const expectedTransactions=review.existing.filter(tx=>ids.has(tx.walletId)||Boolean(tx.transferWalletId&&ids.has(tx.transferWalletId)))
   .map(({id,updatedAt,deletedAt})=>({id,updatedAt,deletedAt})).sort((a,b)=>a.id.localeCompare(b.id));
 return {sessionId:review.sessionId,owner:review.owner,transactions,expectedWallets,expectedTransactions};
}
