import { z } from 'zod';
import { evaluatePost } from './calculator';
import { isValidCalendarIsoDate, MAX_SAFE_MINOR, roundedShare } from './money';
import { unpaidReserveMinor, type ReserveObligation } from './rev7';
import { generateUuidV4, type Transaction, type Wallet } from './types';

const date=z.string().refine(isValidCalendarIsoDate);
export const FixedCostSchema=z.object({id:z.string().uuid(),label:z.string().trim().min(1).max(80),amountMinor:z.number().int().positive().max(MAX_SAFE_MINOR),dueDate:date.nullable()});
export const FixedCostSettingsSchema=z.object({nextDate:date.nullable(),costs:z.array(FixedCostSchema)}).refine(v=>new Set(v.costs.map(row=>row.id)).size===v.costs.length,'Duplicate fixed cost');
export type FixedCost=z.infer<typeof FixedCostSchema>;
export type FixedCostSettings=z.infer<typeof FixedCostSettingsSchema>;
export type FixedCostRow=FixedCost&ReserveObligation;
export const EMPTY_FIXED_COSTS:FixedCostSettings={nextDate:null,costs:[]};

/** Per-account, wallet and currency, never across owners or currencies. */
export function fixedCostKey(wallet:Pick<Wallet,'userId'|'id'|'currencyCode'>){
 return ['fixed_costs_v1',wallet.userId??'guest',wallet.id,wallet.currencyCode].join('_');
}
export function readFixedCosts(raw:string|null){return raw===null?EMPTY_FIXED_COSTS:FixedCostSettingsSchema.parse(JSON.parse(raw));}
export function newFixedCost(label:string,rawAmount:string){
 const amount=evaluatePost(rawAmount.trim());
 if(!amount.ok)throw Error('Enter a valid amount greater than zero.');
 return FixedCostSchema.parse({id:generateUuidV4(),label,amountMinor:amount.minor,dueDate:null});
}

/** The settlement transaction ID is the obligation UUID. No separately
 * persisted paid flag: an expense and its reserve release happen in the
 * same ledger refresh, and deleting or undoing the expense reverses both. */
export function fixedCostRows(settings:FixedCostSettings,transactions:readonly Transaction[],walletId:string):FixedCostRow[]{
 const paid=new Set(transactions.filter(t=>!t.deletedAt&&t.type==='expense'&&t.walletId===walletId).map(t=>t.id));
 return settings.costs.map(cost=>({...cost,paid:paid.has(cost.id)}));
}
export function fixedCostPayment(cost:FixedCost,walletId:string){
 return {draftId:cost.id,walletId,type:'expense' as const,amountMinor:cost.amountMinor,category:'Bills',note:cost.label};
}

/** Home keeps its existing configured remaining-day horizon and rounding. */
export function walletCashWithReserves(balanceMinor:number,remainingDays:number,periodEnded:boolean,obligations:readonly ReserveObligation[],spendMinor=0){
 const reservedMinor=unpaidReserveMinor(obligations);
 const grossCashMinor=balanceMinor-spendMinor;
 const usableCashMinor=grossCashMinor-reservedMinor;
 return {grossCashMinor,reservedMinor,usableCashMinor,showSecondaryLine:reservedMinor>0,shortfallMinor:Math.max(0,-usableCashMinor),dailyBudgetMinor:periodEnded?0:roundedShare(Math.max(0,usableCashMinor),Math.max(1,remainingDays))};
}
