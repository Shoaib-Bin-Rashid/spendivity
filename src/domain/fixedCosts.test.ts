import { describe, expect, it } from 'vitest';
import { EMPTY_FIXED_COSTS,fixedCostKey,fixedCostPayment,fixedCostRows,newFixedCost,readFixedCosts,walletCashWithReserves } from './fixedCosts';
import { computeUsableCashEstimate } from './rev7';
import { generateUuidV4,type Transaction } from './types';

const owner=generateUuidV4(),wallet=generateUuidV4(),other=generateUuidV4();
const settings={nextDate:'2027-01-02',costs:[newFixedCost('Rent','950')]};
const rent=settings.costs[0]!;
const now='2026-12-23T06:00:00.000Z';
const payment:Transaction={id:rent.id,userId:owner,walletId:wallet,transferWalletId:null,type:'expense',amountMinor:rent.amountMinor,expression:null,category:'Bills',note:rent.label,occurredAt:now,createdAt:now,updatedAt:now,effectiveDate:'2026-12-23',deletedAt:null,syncStatus:'pending'};

describe('SP-BUD-01 fixed-cost reserve projection and settlement',()=>{
 it('retains Home duration and uses the separate next-money-in horizon on Dashboard',()=>{
   const obligations=fixedCostRows(settings,[],wallet);
   expect(walletCashWithReserves(295000,30,false,obligations)).toMatchObject({grossCashMinor:295000,usableCashMinor:200000,reservedMinor:95000,dailyBudgetMinor:6667,showSecondaryLine:true});
   expect(walletCashWithReserves(295000,30,false,obligations,10000)).toMatchObject({grossCashMinor:285000,usableCashMinor:190000,dailyBudgetMinor:6333});
   expect(computeUsableCashEstimate({todayIso:'2026-12-23',nextMoneyInDate:settings.nextDate,eligibleBalanceMinor:295000,obligations})).toMatchObject({usableCashMinor:200000,dailyBudgetMinor:20000,daysUntilMoneyIn:10});
 });
 it('preserves the original projection without reserves and reports a genuine usable shortfall',()=>{
   expect(walletCashWithReserves(295000,30,false,[])).toMatchObject({grossCashMinor:295000,usableCashMinor:295000,dailyBudgetMinor:9833,showSecondaryLine:false});
   expect(walletCashWithReserves(50000,30,false,fixedCostRows(settings,[],wallet))).toMatchObject({usableCashMinor:-45000,dailyBudgetMinor:0,shortfallMinor:45000});
   expect(walletCashWithReserves(295000,30,true,fixedCostRows(settings,[],wallet)).dailyBudgetMinor).toBe(0);
 });
 it('reconciles exact-zero and overrun projections across Home, After Spend and Dashboard without posting',()=>{
   const exact={nextDate:settings.nextDate,costs:[newFixedCost('QA exact reserve','2950')]};
   const over={nextDate:settings.nextDate,costs:[newFixedCost('QA shortfall reserve','3001')]};
   const balance=295000;
   for(const fixture of [exact,over]){
     const before=JSON.stringify(fixture);
     const obligations=fixedCostRows(fixture,[],wallet);
     const expected=balance-fixture.costs[0]!.amountMinor;
     const home=walletCashWithReserves(balance,30,false,obligations);
     const dash=computeUsableCashEstimate({todayIso:'2026-12-23',nextMoneyInDate:fixture.nextDate,eligibleBalanceMinor:balance,obligations});
     expect(home).toMatchObject({grossCashMinor:balance,reservedMinor:fixture.costs[0]!.amountMinor,usableCashMinor:expected,dailyBudgetMinor:0,shortfallMinor:Math.max(0,-expected),showSecondaryLine:true});
     expect(dash).toMatchObject({status:'ok',daysUntilMoneyIn:10,grossCashMinor:balance,usableCashMinor:expected,dailyBudgetMinor:0,shortfallMinor:Math.max(0,-expected),showSecondaryLine:true});
     expect(walletCashWithReserves(balance,30,false,obligations,100)).toMatchObject({grossCashMinor:balance-100,usableCashMinor:expected-100,dailyBudgetMinor:0,shortfallMinor:100-expected});
     expect(JSON.stringify(fixture)).toBe(before); // read-only projections
   }
   expect(walletCashWithReserves(balance,30,false,[])).toMatchObject({grossCashMinor:balance,usableCashMinor:balance,reservedMinor:0,dailyBudgetMinor:9833,shortfallMinor:0,showSecondaryLine:false});
 });
 it('no double deduction: posting releases reserve once; tombstone and restore reverse both',()=>{
   expect(fixedCostPayment(rent,wallet)).toMatchObject({draftId:rent.id,walletId:wallet,type:'expense',amountMinor:95000,category:'Bills',note:'Rent'});
   const settled=fixedCostRows(settings,[payment],wallet);
   expect(settled[0]?.paid).toBe(true);
   expect(walletCashWithReserves(200000,30,false,settled)).toMatchObject({grossCashMinor:200000,usableCashMinor:200000,reservedMinor:0,dailyBudgetMinor:6667,showSecondaryLine:false});
   const deleted=fixedCostRows(settings,[{...payment,deletedAt:now}],wallet);
   expect(walletCashWithReserves(295000,30,false,deleted)).toMatchObject({grossCashMinor:295000,usableCashMinor:200000,reservedMinor:95000,dailyBudgetMinor:6667});
   expect(fixedCostRows(settings,[{...payment,walletId:other}],wallet)[0]?.paid).toBe(false);
 });
 it('scopes metadata by owner, wallet and currency, and validates round-trip data',()=>{
   const a={id:wallet,userId:owner,currencyCode:'BDT'};
   expect(fixedCostKey(a)).not.toBe(fixedCostKey({...a,id:other}));
   expect(fixedCostKey(a)).not.toBe(fixedCostKey({...a,userId:null}));
   expect(fixedCostKey(a)).not.toBe(fixedCostKey({...a,currencyCode:'USD'}));
   expect(readFixedCosts(JSON.stringify(settings))).toEqual(settings);
   expect(readFixedCosts(null)).toEqual(EMPTY_FIXED_COSTS);
   expect(()=>readFixedCosts(JSON.stringify({...settings,costs:[rent,rent]}))).toThrow();
 });
});
