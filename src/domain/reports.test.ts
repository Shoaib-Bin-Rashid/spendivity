import { expect, it } from 'vitest';
import type { Transaction } from './types';
import { summarize, matchLedger, ledgerDateRangeError, emptyFilters, historyLoggedTime } from './reports';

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

it('history date drafts allow blank/equal/calendar dates, reject impossible and reversed ranges', () => {
  expect(ledgerDateRangeError({from:'',to:''})).toBeNull();
  expect(ledgerDateRangeError({from:'2024-02-29',to:''})).toBeNull();
  expect(ledgerDateRangeError({from:'',to:'2026-12-18'})).toBeNull();
  expect(ledgerDateRangeError({from:'2026-12-18',to:'2026-12-18'})).toBeNull();
  expect(ledgerDateRangeError({from:'2026-02-29',to:''})).toMatch(/real start/);
  expect(ledgerDateRangeError({from:'',to:'2026-02-30'})).toMatch(/real end/);
  expect(ledgerDateRangeError({from:'2026-12-19',to:'2026-12-18'})).toMatch(/on or before/);
  expect(ledgerDateRangeError({from:'2026-1-2',to:''})).toMatch(/real start/);
  const day={...emptyFilters,from:'2026-12-18',to:'2026-12-18'};
  expect(matchLedger(row,day,'all','')).toBe(true);
  expect(matchLedger({...row,occurredAt:'2026-12-17T12:00:00'},day,'all','')).toBe(false);
  expect(matchLedger({...row,occurredAt:'2026-12-19T12:00:00'},day,'all','')).toBe(false);
});
it('SP-HIST-TIME: displays honest wallet-local logged time, never inferred occurrence time', () => {
  const direct={occurredAt:'2026-12-23T08:23:44.000Z',createdAt:'2026-12-23T08:23:44.000Z',effectiveDate:'2026-12-23'};
  expect(historyLoggedTime(direct,'Asia/Dhaka')).toBe('Logged 2:23 PM');
  expect(historyLoggedTime({...direct,occurredAt:'2026-12-23T06:00:00Z'},'Asia/Dhaka')).toBe('Logged 2:23 PM'); // same-day imported/date-only source may use synthetic noon
  expect(historyLoggedTime({...direct,occurredAt:'2026-12-22T06:00:00Z',effectiveDate:'2026-12-22'},'Asia/Dhaka')).toBeNull(); // backdated/imported past day
  expect(historyLoggedTime({...direct,createdAt:undefined},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime({...direct,createdAt:'2026-12-23'},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime({...direct,occurredAt:'2026-12-23'},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime({...direct,createdAt:'2026-02-30T08:23:00Z'},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime({...direct,createdAt:'2026-12-23T08:23:00'},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime({...direct,createdAt:'2026-12-23T24:00:00Z'},'Asia/Dhaka')).toBeNull();
  expect(historyLoggedTime(direct,'Invented/Zone')).toBeNull();
  const midnight={occurredAt:'2026-12-23T18:00:00Z',createdAt:'2026-12-24T00:00:00+06:00',effectiveDate:'2026-12-24'};
  expect(historyLoggedTime(midnight,'Asia/Dhaka')).toBe('Logged 12:00 AM');
  expect(historyLoggedTime(midnight,'UTC')).toBeNull(); // recorded date would differ
  expect(historyLoggedTime({...direct,occurredAt:'2026-12-23T06:00:00Z',createdAt:'2026-12-23T06:00:00Z'},'Asia/Dhaka')).toBe('Logged 12:00 PM');
});
import { BackupLimitError, BACKUP_MAX_CHARS, BACKUP_MAX_TRANSACTIONS, BACKUP_MAX_WALLETS, BACKUP_MAX_PLAN_RECORDS, checkBackupTextSize, exportLedger, readLedger } from './reportsBackup';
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
it('backup input rejects excess text before JSON or CSV parsing without truncation', () => {
  const boundary = ' '.repeat(BACKUP_MAX_CHARS);
  expect(() => checkBackupTextSize(boundary)).not.toThrow();
  const large = boundary + 'x';
  expect(() => readLedger(large)).toThrow(BackupLimitError);
  expect(() => previewCsv(large)).toThrow(BackupLimitError);
  expect(() => readLedger('not JSON')).toThrow(SyntaxError);
});
it('backup counts are bounded before per-record schema validation', () => {
  const decoded = JSON.parse(exportLedger([wallet], [tx]));
  // Compact synthetic counts, not actual financial records or resource stress.
  for (const replacement of [
    {wallets:Array(BACKUP_MAX_WALLETS + 1).fill(null)},
    {transactions:Array(BACKUP_MAX_TRANSACTIONS + 1).fill(null)},
    {plans:Array(BACKUP_MAX_WALLETS + 1).fill(null)},
    {plans:[{walletId:id,items:Array(BACKUP_MAX_PLAN_RECORDS + 1).fill(null)}]},
    {wallets:[{...decoded.wallets[0],periods:Array(BACKUP_MAX_PLAN_RECORDS).fill(null)}],
     plans:[{walletId:id,items:[null]}]},
    {plans:[{walletId:id,items:[{payments:Array(BACKUP_MAX_PLAN_RECORDS).fill(null)}]}]},
  ]) {
    expect(() => readLedger(JSON.stringify({...decoded,...replacement}))).toThrow(BackupLimitError);
  }
  expect(() => readLedger(JSON.stringify({...decoded,wallets:null}))).toThrow();
});
it('restorable v2 retains goal reminder, variable template and existing v1 identities', () => {
  const bundle = [{walletId:id,items:[
    {id:'44444444-4444-4444-8444-444444444444',kind:'goal' as const,name:'QA goal',amount:10000,saved:0,due:'2026-12-28',reminder:{threshold:5000,state:'armed' as const}},
    {id:'55555555-5555-4555-8555-555555555555',kind:'template' as const,name:'QA transport',amount:0,expression:'',category:'Transport',direction:'expense' as const,amountMode:'variable' as const},
  ]}];
  const json = exportLedger([wallet],[tx],bundle);
  expect(JSON.parse(json).version).toBe(2);
  const restored = readLedger(json,Date.parse(createdAt));
  expect(restored.plans).toEqual(bundle);
  expect(restored.transactions[0]?.id).toBe(tx.id);
  expect(restored.wallets[0]?.userId).toBeNull();
  expect(JSON.parse(exportLedger(restored.wallets,restored.transactions,restored.plans))).toEqual(JSON.parse(json));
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


it('SP-RFD-01: distinguishes refunds from ordinary earnings without changing total income or old expenses',()=>{
 const salary:Transaction={...row,id:'salary',type:'income',category:'Salary',amountMinor:1000};
 const refund:Transaction={...row,id:'refund',type:'income',category:'Refund',amountMinor:250};
 const otherWallet={...refund,id:'elsewhere',walletId:'bank'};
 const deleted={...refund,id:'deleted',deletedAt:'2026-12-18'};
 const old={...refund,id:'old',occurredAt:'2026-12-01T12:00:00'};
 const expenses:Transaction={...row,id:'expense',amountMinor:105};
 const data=[salary,refund,otherWallet,deleted,old,expenses];
 expect(summarize(data,'cash','2026-12-18','2026-12-18')).toMatchObject({earnedIncome:1250,ordinaryIncome:1000,refundIncome:250,totalExpense:105,net:1145});
 expect(summarize(data,'bank','2026-12-18','2026-12-18')).toMatchObject({earnedIncome:250,ordinaryIncome:0,refundIncome:250,totalExpense:0,net:250});
 expect(summarize([salary,expenses],'cash','2026-12-18','2026-12-18')).toMatchObject({earnedIncome:1000,ordinaryIncome:1000,refundIncome:0,net:895});
});
