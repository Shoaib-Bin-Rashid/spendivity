import {z} from 'zod';
import {WalletSchema,TransactionSchema,type Wallet,type Transaction} from '@/domain/types';
import {PlanningSchema,type Plan} from '@/domain/planning';

export const restoreKey='guest_restore_v1';
export const kinds=['goal','debt','rule','template'] as const;
export const PlanBundle=z.object({walletId:z.string().uuid(),items:PlanningSchema});
export type Bundle=z.infer<typeof PlanBundle>;
const journal=z.object({
 wallets:z.array(WalletSchema),transactions:z.array(TransactionSchema),
 plans:z.array(z.object({key:z.string().startsWith('plans_v1_guest_'),value:z.string()}))
});
export type Addition=z.infer<typeof journal>;
export function additions():Addition{return {wallets:[],transactions:[],plans:[]}}
export function hasChanges(a:Addition){return a.wallets.length+a.transactions.length+a.plans.length>0}
export function planKey(w:Wallet,kind:Plan['kind']){
 return ['plans_v1',w.userId??'guest',w.id,w.currencyCode,kind].join('_');
}
export async function readPlans(wallets:readonly Wallet[],get:(key:string)=>Promise<string|null>){
 const bundles:Bundle[]=[];
 for(const w of wallets){
   const items:Plan[]=[];
   for(const kind of kinds){
     const raw=await get(planKey(w,kind));
     if(raw)items.push(...PlanningSchema.parse(JSON.parse(raw)));
   }
   if(items.length)bundles.push({walletId:w.id,items});
 }
 return bundles;
}
export async function writePlans(wallets:Wallet[],bundles:Bundle[],added:Addition,get:(key:string)=>Promise<string|null>,insert:(key:string,value:string)=>Promise<void>){
 for(const bundle of bundles){
   const w=wallets.find(w=>w.id===bundle.walletId&&!w.userId);
   if(!w)throw Error('Unknown guest wallet');
   for(const kind of kinds){
     const rows=bundle.items.filter(p=>p.kind===kind);
     if(!rows.length)continue;
     const key=planKey(w,kind),value=JSON.stringify(rows);
     const existing=await get(key);
     if(existing===value)continue;
     if(existing!==null)throw Error('Plan conflict');
     await insert(key,value);
     added.plans.push({key,value});
   }
 }
}
export function validateRollback(raw:string|null,wallets:Wallet[],txs:Transaction[]){
 const saved=journal.parse(JSON.parse(raw??'null'));
 if(!hasChanges(saved))throw Error('Nothing to undo');
 const ids=new Set(saved.wallets.map(w=>w.id));
 const entries=new Set(saved.transactions.map(t=>t.id));
 for(const w of saved.wallets){
   const current=wallets.find(v=>v.id===w.id);
   if(!current||current.userId||JSON.stringify(WalletSchema.parse(current))!==JSON.stringify(w))throw Error('Wallet changed');
 }
 for(const t of saved.transactions){
   const current=txs.find(v=>v.id===t.id);
   if(!current||current.userId||JSON.stringify(TransactionSchema.parse(current))!==JSON.stringify(t))throw Error('Entry changed');
 }
 if(txs.some(t=>!entries.has(t.id)&&(ids.has(t.walletId)||ids.has(t.transferWalletId??''))))throw Error('Wallet now in use');
 return saved;
}
export async function checkPlans(saved:Addition,get:(key:string)=>Promise<string|null>){
 for(const p of saved.plans)if(await get(p.key)!==p.value)throw Error('Plan changed');
 for(const w of saved.wallets)for(const kind of kinds){
   const key=planKey(w,kind);
   if(!saved.plans.some(p=>p.key===key)&&await get(key)!==null)throw Error('Wallet contains local plans');
 }
}
