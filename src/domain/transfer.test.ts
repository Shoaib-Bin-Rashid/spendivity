import { describe, expect, it } from 'vitest';
import { buildTransferFee, parseTransferField, prepareTransfer, transferFeeDraftId } from './transfer';
import { generateUuidV4, TransactionSchema, type Transaction, type Wallet } from './types';

const now='2026-12-23T06:00:00.000Z';
const makeWallet=(name:string,currencyCode='BDT'):Wallet=>({id:generateUuidV4(),userId:null,name,kind:'cash',currencyCode,budgetStartDate:'2026-12-01',budgetEndDate:'2026-12-31',isDefault:false,createdAt:now,updatedAt:now,deletedAt:null,syncStatus:'pending'});
const cash=makeWallet('Cash'),bank=makeWallet('Bank'),third=makeWallet('Fees'),usd=makeWallet('USD','USD');

describe('shared calculator and wallet-manager transfer contract',()=>{
 it('treats blank and explicit zero as no charge and input amounts consistently',()=>{
   for(const feeText of ['','0','0.00']){
     const p=prepareTransfer(cash,bank,cash,'1,000',feeText);
     expect(p.deltas).toEqual({[cash.id]:-100_000,[bank.id]:100_000});
     expect(p.effectiveFeeWalletId).toBeNull();
   }
   expect(parseTransferField('500+500')?.minor).toBe(100_000);
   expect(parseTransferField('-5',true)).toBeNull();
 });
 it('shows exact source default, destination and separate fee-wallet deltas',()=>{
   expect(prepareTransfer(cash,bank,undefined,'1000','20').deltas).toEqual({[cash.id]:-102_000,[bank.id]:100_000});
   expect(prepareTransfer(cash,bank,bank,'1000','20').deltas).toEqual({[cash.id]:-100_000,[bank.id]:98_000});
   expect(prepareTransfer(cash,bank,third,'1000','20').deltas).toEqual({[cash.id]:-100_000,[bank.id]:100_000,[third.id]:-2000});
 });
 it('rejects invalid currencies, same wallet and invalid charge before commit',()=>{
   expect(()=>prepareTransfer(cash,usd,cash,'1000','20')).toThrow();
   expect(()=>prepareTransfer(cash,bank,usd,'1000','20')).toThrow();
   expect(()=>prepareTransfer(cash,cash,cash,'1000','20')).toThrow();
   expect(()=>prepareTransfer(cash,bank,cash,'1000','bad')).toThrow();
   expect(()=>prepareTransfer(cash,bank,cash,'0','20')).toThrow();
 });
 it('builds a stable schema-valid linked fee UUID with the original date, note and fee wallet',()=>{
   const principal:Transaction={id:generateUuidV4(),userId:null,walletId:cash.id,transferWalletId:bank.id,type:'transfer',amountMinor:100_000,expression:'1000',category:'Transfer',note:'Payment',occurredAt:now,createdAt:now,updatedAt:now,effectiveDate:'2026-12-23',deletedAt:null,syncStatus:'pending'};
   const fee=buildTransferFee(principal,cash,bank,third,2000,'20');
   expect(TransactionSchema.safeParse(fee).success).toBe(true);
   expect(fee.id).toBe(transferFeeDraftId(principal.id));
   expect(fee.id).not.toBe(principal.id);
   expect(fee).toMatchObject({walletId:third.id,type:'expense',category:'Transfer Fee',amountMinor:2000,occurredAt:now,effectiveDate:'2026-12-23',note:'Transfer charge (Cash -> Bank) · Payment'});
   expect(buildTransferFee(principal,cash,bank,third,2000,'20')).toEqual(fee);
 });
});


it('offers Refund in the default income catalog but respects intentionally archived Refund',async()=>{
 const {getIncomeCategories,EMPTY_CATALOG,getCategoryStyle}=await import('./categories');
 expect(getIncomeCategories([],EMPTY_CATALOG)).toContain('Refund');
 expect(getIncomeCategories([],{...EMPTY_CATALOG,archived:['Refund']})).not.toContain('Refund');
 expect(getCategoryStyle('Refund','income',EMPTY_CATALOG).fullTitle).toBe('Refund');
});
