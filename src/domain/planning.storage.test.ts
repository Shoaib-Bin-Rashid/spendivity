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
import { PlanningSchema, recurringDraft, type Rule } from './planning';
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
