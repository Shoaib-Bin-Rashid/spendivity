import { evaluatePost } from './calculator';
import { formatMinor, parseAmountToMinor } from './money';
import { computeTransferDeltas, TRANSFER_FEE_CATEGORY } from './rev7';
import { TransactionSchema, type Transaction, type Wallet } from './types';

export function parseTransferField(raw:string,allowZero=false):{minor:number;expression:string|null}|null {
 const text=raw.trim();
 if(!text&&allowZero)return {minor:0,expression:null};
 const amount=parseAmountToMinor(text);
 if(amount!==null&&(amount>0||allowZero))return {minor:amount,expression:formatMinor(amount,'BDT',{includeCurrency:false,hideZeroDecimals:true}).replace(/,/g,'')};
 const evaluated=evaluatePost(text);
 return evaluated.ok?{minor:evaluated.minor,expression:evaluated.cleanedExpression}:null;
}

/** The wallet manager and calculator share the same amount/fee preview contract. */
export function prepareTransfer(from:Wallet|undefined,to:Wallet|undefined,feeWallet:Wallet|undefined,amountText:string,feeText:string){
 if(!from||!to)throw Error('Choose two different active wallets.');
 const amount=parseTransferField(amountText);
 if(!amount)throw Error('Enter a valid transfer amount greater than zero.');
 const fee=parseTransferField(feeText,true);
 if(!fee)throw Error('Enter a valid nonnegative charge or leave Charge blank.');
 const plan=computeTransferDeltas({fromWallet:from,toWallet:to,feeWallet:fee.minor>0?(feeWallet??from):null,amountMinor:amount.minor,feeMinor:fee.minor});
 return {...plan,amount,fee};
}

/** Deterministic valid UUID for the companion fee row, leaving the UUID's
 * version/variant bits intact. The two records can be retried as one unit. */
export function transferFeeDraftId(primaryId:string):string{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(primaryId))throw Error('Invalid transfer ID.');
 return primaryId.slice(0,-1)+(parseInt(primaryId.slice(-1),16)^1).toString(16);
}

export function buildTransferFee(primary:Transaction,from:Wallet,to:Wallet,feeWallet:Wallet,amountMinor:number,expression:string|null):Transaction{
 const plan=computeTransferDeltas({fromWallet:from,toWallet:to,feeWallet,amountMinor:primary.amountMinor,feeMinor:amountMinor});
 if(primary.type!=='transfer'||primary.walletId!==from.id||primary.transferWalletId!==to.id||!plan.effectiveFeeWalletId)throw Error('Invalid transfer charge.');
 return TransactionSchema.parse({...primary,id:transferFeeDraftId(primary.id),walletId:feeWallet.id,transferWalletId:null,type:'expense',amountMinor,expression,category:TRANSFER_FEE_CATEGORY,note:(`Transfer charge (${from.name} -> ${to.name})`+(primary.note?` · ${primary.note}`:'')).slice(0,240)});
}

export function assertTransferPair(primary:Transaction,fee:Transaction|null){
 if(primary.type!=='transfer'||!primary.transferWalletId)throw Error('Expected a wallet transfer.');
 if(fee&&(fee.id!==transferFeeDraftId(primary.id)||fee.type!=='expense'||fee.transferWalletId!==null||fee.category!==TRANSFER_FEE_CATEGORY||fee.userId!==primary.userId||fee.occurredAt!==primary.occurredAt))throw Error('Invalid linked transfer charge.');
}

export const LINKED_TRANSFER_EDIT_MESSAGE='This transfer and charge must stay together. Delete both and enter the corrected transfer.';

export function transferCompanionId(row:Transaction):string|null{
 if(row.type!=='transfer'&&(row.type!=='expense'||row.category!==TRANSFER_FEE_CATEGORY))return null;
 try{return transferFeeDraftId(row.id);}catch{return null;}
}

/** Work from either side of the link, even when one row has a tombstone. */
export function linkedTransferRows(row:Transaction,companion:Transaction|undefined):Transaction[]{
 if(!companion||companion.userId!==row.userId||transferCompanionId(row)!==companion.id)return [row];
 const primary=row.type==='transfer'?row:companion;
 const fee=row.type==='expense'?row:companion;
 return primary.type==='transfer'&&fee.type==='expense'&&fee.category===TRANSFER_FEE_CATEGORY&&transferCompanionId(primary)===fee.id?[primary,fee]:[row];
}

export function isLinkedTransferRow(row:Transaction,rows:readonly Transaction[]):boolean{
 const id=transferCompanionId(row);
 return id!==null&&linkedTransferRows(row,rows.find(candidate=>candidate.id===id)).length===2;
}
