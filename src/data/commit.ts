import {generateUuidV4} from '@/domain/types';
import type { Transaction, Wallet } from '@/domain/types';
import { linkedTransferRows, transferFeeDraftId } from '@/domain/transfer';

export function validateDestination(tx: Transaction, source?: Wallet, target?: Wallet, historical=false) {
  if ((!historical&&(source?.archived||target?.archived))||!source || source.deletedAt || source.userId !== tx.userId ||
      (tx.type === 'transfer' ? !target || target.deletedAt || target.userId !== tx.userId ||
      target.id === source.id || target.currencyCode !== source.currencyCode : tx.transferWalletId !== null)) {
    throw new Error('Choose active wallets with matching currencies.');
  }
}

export function verifyRetry(previous: Transaction, intended: Transaction) {
  if (previous.deletedAt || previous.userId !== intended.userId ||
      previous.amountMinor !== intended.amountMinor || previous.type !== intended.type ||
      previous.walletId !== intended.walletId || previous.transferWalletId !== intended.transferWalletId ||
      previous.category !== intended.category || previous.note !== intended.note ||
      previous.expression !== intended.expression) {
    throw new Error('This entry has already changed. Check History.');
  }
  return previous;
}

export function verifyTransferRetry(previous:Transaction|undefined,previousFee:Transaction|undefined,intended:Transaction,fee:Transaction|null){
 if(!previous||Boolean(previousFee)!==Boolean(fee))throw Error('Transfer or linked charge changed. Check History.');
 const saved=verifyRetry(previous,intended);
 if(previous.effectiveDate!==intended.effectiveDate)throw Error('Transfer date changed. Check History.');
 if(previousFee&&fee){
   verifyRetry(previousFee,fee);
   if(previousFee.effectiveDate!==fee.effectiveDate)throw Error('Transfer charge date changed. Check History.');
 }
 return saved;
}

export function validateGuestImport(wallets: Wallet[], entries: Transaction[]) {
  const byId = new Map(wallets.map(w => [w.id, w]));
  if (!wallets.length || byId.size !== wallets.length || wallets.some(w => w.userId || w.deletedAt) ||
      new Set(entries.map(t => t.id)).size !== entries.length) {
    throw new Error('Choose a valid guest backup with distinct IDs.');
  }
  for (const t of entries) {
    if(t.userId||t.deletedAt)throw new Error('Invalid guest entry.');
    validateDestination(t, byId.get(t.walletId), byId.get(t.transferWalletId ?? ''),true);
  }
}

export function checkDuplicate(previous: Wallet | Transaction, row: Wallet | Transaction) {
  for (const [key, value] of Object.entries(previous)) {
    if (key !== 'syncStatus' && JSON.stringify(Reflect.get(row,key)) !== JSON.stringify(value)) {
      throw new Error('Backup conflicts with an existing entry. No changes saved.');
    }
  }
}

export interface PlanWrite {key:string; value:string; expected:string|null}

// Device-local receipts prevent a second copy after loss of the UI acknowledgement.
export async function mapGuestCopy(
  wallets:Wallet[],
  entries:Transaction[],
  owner:string,
  receipt:(key:string)=>Promise<string|null>,
  save:(key:string,id:string)=>Promise<void>,
  existingWalletMap:Record<string,string>={}
){
 const ids=new Map<string,string>(Object.entries(existingWalletMap));
 const newWallets:Wallet[]=[];
 const newEntries:Transaction[]=[];
 for(const wallet of wallets){
   if(ids.has(wallet.id))continue;
   const key='copy_wallet_'+owner+'_'+wallet.id;
   const existing=await receipt(key);
   const id=existing??generateUuidV4();
   ids.set(wallet.id,id);
   if(!existing){
     await save(key,id);
     newWallets.push({...wallet,id,userId:owner,isDefault:false,syncStatus:'pending'});
   }
 }
 function mapped(id:string){
   const target=ids.get(id);
   if(!target)throw new Error('Missing wallet in preview.');
   return target;
 }
 const pairIds=new Map<string,string>();
 const byId=new Map(entries.map(entry=>[entry.id,entry]));
 for(const entry of entries){
   if(entry.type!=='transfer')continue;
   const pair=linkedTransferRows(entry,byId.get(transferFeeDraftId(entry.id)));
   const linked=pair[1];
   if(!linked)continue;
   const prior=await receipt('copy_transaction_'+owner+'_'+entry.id);
   const priorFee=await receipt('copy_transaction_'+owner+'_'+linked.id);
   // Never rewrite existing copies. When one or both are new, keep the pair ID relationship.
   const principalId=prior??(priorFee?transferFeeDraftId(priorFee):generateUuidV4());
   pairIds.set(entry.id,principalId);
   pairIds.set(linked.id,priorFee??transferFeeDraftId(principalId));
 }
 for(const entry of entries){
   const key='copy_transaction_'+owner+'_'+entry.id;
   if(await receipt(key))continue;
   const id=pairIds.get(entry.id)??generateUuidV4();
   await save(key,id);
   newEntries.push({...entry,id,userId:owner,syncStatus:'pending',walletId:mapped(entry.walletId),
     transferWalletId:entry.transferWalletId?mapped(entry.transferWalletId):null});
 }
 return {wallets:newWallets,transactions:newEntries};
}
