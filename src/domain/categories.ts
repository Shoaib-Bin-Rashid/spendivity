import {z} from 'zod';
import {isReserved} from './effects';
import {EXPENSE_CATEGORIES,INCOME_CATEGORIES,type Transaction} from './types';
export const category=z.string().trim().min(1).max(40).refine(c=>!isReserved(c));
export const Categories=z.object({custom:category.array(),archived:category.array()});
export type Catalog=z.infer<typeof Categories>;
export const catalogKey=(userId:string|null)=>'categories_'+(userId??'guest');
export function availableCategories(rows:readonly Transaction[],catalog:Catalog){
 return [...new Set([...catalog.custom,...EXPENSE_CATEGORIES,...INCOME_CATEGORIES,...rows.filter(row=>row.type!=='transfer'&&!row.deletedAt).map(t=>t.category)])].filter(c=>!isReserved(c)&&!catalog.archived.includes(c));
}
export function recategorize(row:Transaction|undefined,owner:string|null,expected:string,next:string):Transaction{
 if(!row||row.deletedAt||row.type==='transfer'||row.userId!==owner||row.updatedAt!==expected||isReserved(row.category))throw Error('Entry changed. Refresh your selection.');
 return {...row,category:category.parse(next),updatedAt:new Date(Math.max(Date.now(),Date.parse(expected)+1)).toISOString(),syncStatus:'pending'};
}
export function suggestCategory(rows:readonly Transaction[],walletId:string,note:string,amount:number){
 const text=note.trim().toLowerCase();
 if(!text||!amount)return;
 const matches=new Set(rows.filter(t=>t.walletId===walletId&&!t.deletedAt&&t.amountMinor===amount&&t.type==='expense'&&t.note.trim().toLowerCase()===text&& !isReserved(t.category)&&!['General','Uncategorized'].includes(t.category)).map(t=>t.category));
 if(matches.size===1)return [...matches][0];
}
