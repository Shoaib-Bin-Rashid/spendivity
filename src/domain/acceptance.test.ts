import { expect, it } from 'vitest';
import fixtures from '../../docs/Spendly-Codex/acceptance.json';
import { evaluatePost, appendDraftToken } from './calculator';
import { computeWalletMetrics } from './ledger';
import type { Transaction, Wallet } from './types';

it.each(fixtures.expressions)('posting fixture %#', ({input, postMinor}) => {
  const result = evaluatePost(input);
  expect(result.ok ? String(result.minor) : null).toEqual(postMinor);
});
it('blocks overlong or incomplete input without truncation', () => {
  for (const value of ['1'.repeat(121), '1.0000000000001','1 1','5.', '3..4','2++3']) {
    expect(evaluatePost(value).ok).toBe(false);
  }
  expect(appendDraftToken('1.00','5')).toBe('1.005');
  expect(appendDraftToken('1.00','.')).toBe('1.00');
  expect(evaluatePost('0.004+0.004')).toMatchObject({minor:1});
});
const initial = fixtures.initial;
const stamp = initial.localDate+'T06:00:00Z';
const wallet:Wallet = {id:'cash',name:initial.wallet,kind:'cash',currencyCode:'BDT',userId:null,
  createdAt:stamp,updatedAt:stamp,deletedAt:null,syncStatus:'pending',isDefault:true,
  budgetStartDate:initial.localDate,budgetEndDate:initial.inclusiveEnd};
function entry(id:string, amountMinor:number,type:Transaction['type']):Transaction {
  return {...wallet,walletId:wallet.id,id,amountMinor,type,category:id,note:'',expression:null,occurredAt:stamp,transferWalletId:null};
}
it('reconciles every worked step and rollover',()=>{
  let rows=[entry('Opening Balance',Number(initial.openingMinor),'income')];
  let day=initial.localDate;
  for(const [index,step] of fixtures.sequence.entries()){
    if(step.input){
      const value=evaluatePost(step.input);
      if(!value.ok) throw Error(value.error);
      if(step.action==='replaceStep3') rows=rows.filter(t=>t.id!=='3');
      rows.push(entry(String(index+1),value.minor,step.action==='income'?'income':'expense'));
    } else if(step.action==='undoStep4') rows=rows.filter(t=>t.id!=='4');
    else day='2026-12-19';
    expect(computeWalletMetrics(wallet,rows,day)).toMatchObject({
      balanceMinor:Number(step.balanceMinor),todayExpenseMinor:Number(step.spentTodayMinor),
      remainingDays:step.days,avgDailyBudgetLeftMinor:Number(step.avgMinor)
    });
  }
});

it('rejects ambiguous grouping, accepts grouped and localized money',async()=>{
 const {parseAmountToMinor}=await import('./money');
 expect(parseAmountToMinor('1,2')).toBeNull();
 expect(parseAmountToMinor('2,00.00')).toBeNull();
 expect(parseAmountToMinor('1,200.05')).toBe(120005);
 expect(parseAmountToMinor('\u09e7\u09e8.\u09eb')).toBe(1250);
});
it('reconciles screenshot fixture before and after post, undo and overspending',()=>{
 const opening=entry('Opening Balance',325000,'income');
 const prior=entry('prior',25000,'expense');
 const post=entry('preview',99000,'expense');
 const metrics=(...rows:Transaction[])=>computeWalletMetrics(wallet,[opening,prior,...rows],initial.localDate);
 expect(metrics()).toMatchObject({balanceMinor:300000,todayExpenseMinor:25000,avgDailyBudgetLeftMinor:30000,todayIncomeMinor:0});
 expect(metrics(post)).toMatchObject({balanceMinor:201000,todayExpenseMinor:124000,avgDailyBudgetLeftMinor:20100});
 expect(metrics({...post,deletedAt:stamp})).toEqual(metrics());
 const excess=entry('excess',350000,'expense');
 expect(metrics(excess)).toMatchObject({balanceMinor:-50000,avgDailyBudgetLeftMinor:0});
 expect(metrics(excess,entry('cash',100000,'income'))).toMatchObject({balanceMinor:50000,todayExpenseMinor:375000,avgDailyBudgetLeftMinor:5000});
});
it('reconciles both sides of transfers after edit and delete',()=>{
 const other={...wallet,id:'bank'};
 const base=[entry('cash',100000,'income'),{...entry('bank',20000,'income'),walletId:'bank'}];
 for(const [n,deletedAt,expected] of [[40000,null,60000],[30000,null,70000],[30000,stamp,100000]] as const){
  const rows=[...base,{...entry('transfer',n,'transfer'),transferWalletId:'bank',deletedAt}];
  const a=computeWalletMetrics(wallet,rows,initial.localDate),b=computeWalletMetrics(other,rows,initial.localDate);
  expect(a.balanceMinor).toBe(expected);
  expect(b.balanceMinor).toBe(120000-expected);
  expect(a.todayExpenseMinor).toBe(0);
  expect(b.todayIncomeMinor).toBe(20000);
 }
});
