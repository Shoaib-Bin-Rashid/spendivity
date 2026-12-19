import { describe, expect, it } from 'vitest';
import { escapeCsvCell, serializeTransactionsToCsv } from './export';
import type { Transaction, Wallet } from './types';

describe('safe CSV export (RFC 4180 + formula injection defense)', () => {
  it('neutralizes direct and whitespace-prefixed spreadsheet formula injection', () => {
    expect(escapeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(escapeCsvCell(' =HYPERLINK("http://evil")')).toBe(`"' =HYPERLINK(""http://evil"")"`);
    expect(escapeCsvCell('\n+cmd|calc')).toBe(`"'\n+cmd|calc"`);
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@CMD')).toBe("'@CMD");
    expect(escapeCsvCell('Coffee, "Latte"\nHot')).toBe('"Coffee, ""Latte""\nHot"');
  });

  it('serializes transactions with zero net cashflow for transfers and skips soft-deleted entries', () => {
    const wallet: Wallet = {
      id: '11111111-1111-4111-8111-111111111111',
      userId: null,
      name: 'Main Wallet',
      kind: 'main',
      currencyCode: 'BDT',
      budgetStartDate: '2026-05-01',
      budgetEndDate: '2026-05-30',
      isDefault: true,
      createdAt: '2026-05-01T00:00:00.000Z',
      updatedAt: '2026-05-01T00:00:00.000Z',
      deletedAt: null,
      syncStatus: 'synced',
    };
    const walletB: Wallet = {
      ...wallet,
      id: '22222222-2222-4222-8222-222222222222',
      name: 'bKash',
      kind: 'bkash',
      isDefault: false,
    };

    const txs: Transaction[] = [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        userId: null,
        walletId: wallet.id,
        transferWalletId: null,
        type: 'expense',
        amountMinor: 8050,
        expression: '60+20.50',
        category: 'Food',
        note: ' =HYPERLINK("http://evil.example","click")',
        occurredAt: '2026-05-01T10:00:00.000Z',
        createdAt: '2026-05-01T10:00:00.000Z',
        updatedAt: '2026-05-01T10:00:00.000Z',
        deletedAt: null,
        syncStatus: 'synced',
      },
      {
        id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
        userId: null,
        walletId: wallet.id,
        transferWalletId: walletB.id,
        type: 'transfer',
        amountMinor: 50000,
        expression: null,
        category: 'Transfer',
        note: 'Topup',
        occurredAt: '2026-05-01T10:30:00.000Z',
        createdAt: '2026-05-01T10:30:00.000Z',
        updatedAt: '2026-05-01T10:30:00.000Z',
        deletedAt: null,
        syncStatus: 'synced',
      },
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
        userId: null,
        walletId: wallet.id,
        transferWalletId: null,
        type: 'expense',
        amountMinor: 5000,
        expression: null,
        category: 'Deleted',
        note: 'Should not appear',
        occurredAt: '2026-05-01T11:00:00.000Z',
        createdAt: '2026-05-01T11:00:00.000Z',
        updatedAt: '2026-05-01T11:00:00.000Z',
        deletedAt: '2026-05-01T12:00:00.000Z',
        syncStatus: 'synced',
      },
    ];

    const csv = serializeTransactionsToCsv(txs, [wallet, walletB]);
    const rows = csv.trim().split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toBe('Date,Type,Wallet,TransferTo,Category,Amount,NetCashflow,Currency,Expression,Note');
    expect(rows[1]).toContain(',expense,Main Wallet,,Food,80.50,-80.50,BDT,60+20.50,');
    expect(rows[1]).toContain("' =HYPERLINK");
    expect(rows[2]).toContain(',transfer,Main Wallet,bKash,Transfer,500.00,0.00,BDT,,Topup');
    expect(csv).not.toContain('Should not appear');
  });
});
