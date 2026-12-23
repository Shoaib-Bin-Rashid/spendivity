/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import {
  commitTransaction,
  createWalletAtomically,
  getSyncMeta,
  listLocalTransactions,
  setSyncMeta,
} from '@/data/sqlite';
import { PlanningSchema, recurringDraft, quickDebtDraft, type Rule } from './planning';
import { generateUuidV4, TransactionSchema, type Wallet } from './types';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: async () => {
    const db = new DatabaseSync(':memory:');
    const api = {
      execAsync: (sql: string) => db.exec(sql),
      runAsync: (sql: string, args: string[] = []) => db.prepare(sql).run(...args),
      getAllAsync: (sql: string, args: string[] = []) => db.prepare(sql).all(...args),
      getFirstAsync: (sql: string, args: string[] = []) => db.prepare(sql).get(...args),
      async withExclusiveTransactionAsync(work: (db: unknown) => Promise<void>) {
        db.exec('BEGIN');
        try {
          await work(api);
          db.exec('COMMIT');
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      },
    };
    return api;
  },
}));

it('uses one durable transaction when rule metadata update is interrupted, and rejects competing cursor updates', async () => {
  const now = new Date(2027, 0, 31, 10);
  const stamp = now.toISOString();
  const cash: Wallet = {
    id: generateUuidV4(),
    userId: null,
    name: 'Cash',
    currencyCode: 'BDT',
    kind: 'cash',
    budgetStartDate: '2027-01-31',
    budgetEndDate: '2027-02-20',
    isDefault: true,
    createdAt: stamp,
    updatedAt: stamp,
    deletedAt: null,
    syncStatus: 'pending',
  };
  const rule: Rule = {
    id: generateUuidV4(),
    kind: 'rule',
    name: 'Rent',
    amount: 100000,
    direction: 'expense',
    start: '2027-01-31',
    frequency: 'monthly',
    index: 0,
    end: '',
    paused: false,
  };
  const key = 'plans_v1_guest_' + cash.id + '_BDT_rule';
  const raw = JSON.stringify([rule]);
  await createWalletAtomically(cash, null);
  await setSyncMeta(key, raw, null);
  await expect(setSyncMeta(key, '[]', null)).rejects.toThrow();
  async function confirm(clock: Date) {
    const rows = PlanningSchema.parse(JSON.parse((await getSyncMeta(key)) ?? '[]'));
    const current = rows[0];
    if (current?.kind !== 'rule') throw new Error('Missing schedule.');
    const draft = recurringDraft(current, cash.id, clock);
    return commitTransaction(
      TransactionSchema.parse({
        ...draft,
        id: draft.draftId,
        userId: null,
        transferWalletId: null,
        expression: null,
        category: 'General',
        createdAt: clock.toISOString(),
        updatedAt: clock.toISOString(),
        deletedAt: null,
        syncStatus: 'pending',
      }),
    );
  }
  const original = await confirm(now);
  // Simulate interruption before advancing metadata. Reopen the saved rule a day later.
  expect(await confirm(new Date(2027, 1, 1, 9))).toEqual(original);
  expect(await listLocalTransactions()).toEqual([original]);
  const next = JSON.stringify([{ ...rule, index: 1 }]);
  await setSyncMeta(key, next, raw);
  await expect(setSyncMeta(key, '[]', raw)).rejects.toThrow();
  expect(await getSyncMeta(key)).toBe(next);
  await confirm(new Date(2027, 1, 28, 12));
  expect(await listLocalTransactions()).toHaveLength(2);
});

it('quick loans atomically post matching principal and debt with retry and concurrent change protection', async () => {
  const stamp = '2027-01-31T10:00:00.000Z';
  const wallet: Wallet = {
    id: generateUuidV4(), userId:null, name:'Quick loans', currencyCode:'BDT',kind:'cash',
    budgetStartDate:'2027-01-31',budgetEndDate:'2027-02-20',isDefault:false,
    createdAt:stamp,updatedAt:stamp,deletedAt:null,syncStatus:'pending',
  };
  await createWalletAtomically(wallet,null);
  const key='plans_v1_guest_'+wallet.id+'_BDT_debt';
  const lend={id:generateUuidV4(),walletId:wallet.id,direction:'lent' as const,name:' Rafi ',amount:300000,due:'2027-01-31'};
  expect(()=>quickDebtDraft({...lend,name:'  '},null)).toThrow('person name');
  async function post(input: Parameters<typeof quickDebtDraft>[0], expected: string|null) {
    const {principal,value}=quickDebtDraft(input,expected);
    return commitTransaction(TransactionSchema.parse({...principal,id:principal.draftId,userId:null,
      transferWalletId:null,expression:null,occurredAt:stamp,createdAt:stamp,updatedAt:stamp,
      deletedAt:null,syncStatus:'pending'}),{key,value,expected});
  }
  const first=await post(lend,null);
  expect(first).toMatchObject({id:lend.id,type:'expense',category:'Principal · Lend',note:'Rafi'});
  const raw=await getSyncMeta(key);
  expect(await post(lend,raw)).toEqual(first);
  expect(await getSyncMeta(key)).toBe(raw);
  const borrow={...lend,id:generateUuidV4(),direction:'borrowed' as const,name:'Nabil',amount:100000};
  await expect(post(borrow,null)).rejects.toThrow();
  expect((await listLocalTransactions()).filter(row=>row.walletId===wallet.id)).toHaveLength(1);
  const second=await post(borrow,raw);
  expect(second).toMatchObject({type:'income',category:'Principal · Borrow'});
  expect(PlanningSchema.parse(JSON.parse((await getSyncMeta(key))!))).toMatchObject([
    {id:borrow.id,name:'Nabil',direction:'borrowed',amount:100000,payments:[]},
    {id:lend.id,name:'Rafi',direction:'lent',amount:300000,payments:[]},
  ]);
  const rows=(await listLocalTransactions()).filter(row=>row.walletId===wallet.id);
  expect(rows).toHaveLength(2);
  expect(rows.reduce((balance,row)=>balance+(row.type==='income'?row.amountMinor:-row.amountMinor),0)).toBe(-200000);
});
