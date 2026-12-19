import { expect, it } from 'vitest';
import type { Transaction } from './types';
import { summarize, matchLedger } from './reports';

const row: Transaction = {
  id: '1',
  userId: null,
  walletId: 'cash',
  type: 'expense',
  transferWalletId: null,
  amountMinor: 105,
  expression: null,
  category: 'General',
  note: 'Lunch',
  occurredAt: '2026-12-18T12:00:00',
  createdAt: '',
  updatedAt: '',
  deletedAt: null,
  syncStatus: 'pending',
};
const rows: Transaction[] = [
  row,
  { ...row, walletId: 'euro' },
  { ...row, deletedAt: '2026-12-18' },
  { ...row, type: 'income', amountMinor: 200 },
  { ...row, type: 'income', category: 'Opening Balance' },
  { ...row, type: 'transfer', transferWalletId: 'bank' },
  { ...row, occurredAt: '2026-12-11T12:00:00', amountMinor: 210 },
];
it('T14 isolates wallet totals, excludes openings and transfers, includes idle days', () => {
  expect(summarize(rows, 'cash', '2026-12-12', '2026-12-18')).toMatchObject({
    totalExpense: 105,
    earnedIncome: 200,
    net: 95,
    highest: 105,
    daily: 15,
    change: -50,
  });
  expect(summarize(rows, 'cash', '2026-11-19', '2026-12-18')).toMatchObject({
    totalExpense: 315,
    daily: 11,
    change: null,
  });
  expect(summarize(rows, 'bank', '2026-12-18', '2026-12-18')).toMatchObject({
    totalExpense: 0,
    earnedIncome: 0,
    daily: 0,
    change: null,
  });
});
it('T13 combines date, amount, category, wallet and Unicode substring filters', () => {
  const filters = {
    from: '2026-12-18',
    to: '2026-12-18',
    amount: '1.05',
    category: 'Uncategorized',
    wallet: 'cash',
  };
  expect(rows.filter((t) => matchLedger(t, filters, 'expense', 'lUnCh'))).toEqual([row]);
  expect(matchLedger({ ...row, note: '\u09ae\u09be' }, filters, 'expense', '\u09ae')).toBe(true);
  expect(matchLedger(row, { ...filters, amount: 'xyz' }, 'all', '')).toBe(false);
  expect(matchLedger(rows[5]!, { ...filters, wallet: 'bank' }, 'transfer', '')).toBe(true);
});

import { exportLedger, readLedger } from './reportsBackup';
import type { Wallet } from './types';
const createdAt = '2026-12-18T12:00:00.000Z';
const id = '11111111-1111-4111-8111-111111111111';
const wallet: Wallet = {
  id,
  userId: '22222222-2222-4222-8222-222222222222',
  name: 'Cash',
  kind: 'cash',
  currencyCode: 'BDT',
  createdAt,
  updatedAt: createdAt,
  budgetStartDate: '2026-12-18',
  budgetEndDate: '2026-12-27',
  syncStatus: 'synced',
  deletedAt: null,
  isDefault: true,
};
const tx = {
  ...row,
  id: '33333333-3333-4333-8333-333333333333',
  walletId: id,
  userId: wallet.userId,
  occurredAt: createdAt,
  createdAt,
  updatedAt: createdAt,
  note: '\u09ae, "test"\n001',
};
it('T19 excludes account identity, preserves exact money and stable IDs on re-export', () => {
  const json = exportLedger([wallet], [tx]);
  expect(json).not.toContain(wallet.userId);
  expect(json).toContain('"amountMinor":"105"');
  const restored = readLedger(json, Date.parse(createdAt));
  expect(restored.transactions[0]).toMatchObject({ ...tx, userId: null });
  expect(exportLedger(restored.wallets, restored.transactions)).toEqual(json);
});
it('T19 rejects corrupt amounts, versions, dates, duplicate IDs and orphan references', () => {
  const json = exportLedger([wallet], [tx]);
  for (const invalid of [
    json.replace('"105"', '"1.05"'),
    json.replace('"version":1', '"version":9'),
    json.replace('2026-12-27', '2026-02-31'),
    json.replace(id, tx.id),
    exportLedger([wallet], [tx, tx]),
  ]) {
    expect(() => readLedger(invalid, Date.parse(createdAt))).toThrow();
  }
});
import { previewCsv } from './reportsBackup';
import { serializeTransactionsToCsv } from './export';
it('T18 reads escaped multiline text, leading zeros and formula-protected fields, flags broken rows', () => {
  const csv = serializeTransactionsToCsv(
    [
      { ...tx, note: '001,\n"hello"' },
      { ...tx, note: ' =A1' },
    ],
    [wallet],
  );
  const preview = previewCsv(csv + 'bad,row');
  expect(preview[0]?.note).toBe('001,\n"hello"');
  expect(preview[1]?.note).toBe("' =A1");
  expect(preview[0]?.amountMinor).toBe(105);
  expect(preview[2]?.valid).toBe(false);
  expect(() => previewCsv(csv + '"unfinished')).toThrow();
});

it('suggests only unambiguous prior note and amount matches and hides archived choices',async()=>{
 const {availableCategories,suggestCategory}=await import('./categories');
 const lunch={...row,category:'Lunch'};
 expect(suggestCategory([lunch],'cash','',105)).toBeUndefined();
 expect(suggestCategory([lunch],'cash','Lunch',105)).toBe('Lunch');
 expect(suggestCategory([lunch,{...lunch,category:'Meal'}],'cash','Lunch',105)).toBeUndefined();
 expect(availableCategories([lunch],{custom:[],archived:['Lunch']})).not.toContain('Lunch');
});
