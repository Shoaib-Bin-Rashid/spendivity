import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Transaction, Wallet } from '@/domain/types';

// Mock SQLite and Supabase client before importing sync.ts
const sqliteMock = vi.hoisted(() => ({
  assignUserIdToLocalRecords: vi.fn<() => Promise<void>>(),
  clearAllLocalData: vi.fn<() => Promise<void>>(),
  getSyncMeta: vi.fn<(key: string) => Promise<string | null>>(),
  listAllLocalTransactionsIncludingDeleted: vi.fn<() => Promise<Transaction[]>>(),
  listAllLocalWalletsIncludingDeleted: vi.fn<() => Promise<Wallet[]>>(),
  listPendingTransactionsForUser: vi.fn<() => Promise<Transaction[]>>(),
  listPendingWalletsForUser: vi.fn<() => Promise<Wallet[]>>(),
  markTransactionSyncError: vi.fn<(id: string) => Promise<void>>(),
  markTransactionsSynced: vi.fn<() => Promise<void>>(),
  markWalletSyncError: vi.fn<(id: string) => Promise<void>>(),
  markWalletsSynced: vi.fn<() => Promise<void>>(),
  setSyncMeta: vi.fn<(key: string, val: string) => Promise<void>>(),
  upsertLocalTransaction: vi.fn<(t: Transaction) => Promise<void>>(),
  upsertLocalWallet: vi.fn<(w: Wallet) => Promise<void>>(),
}));

const supabaseMock = vi.hoisted(() => ({
  getSupabaseClient: vi.fn(),
}));

vi.mock('./sqlite', () => sqliteMock);
vi.mock('./supabase', () => supabaseMock);

import { syncWithSupabase } from './sync';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const WALLET_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function makeWallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: WALLET_ID,
    userId: USER_A,
    name: 'Main Wallet',
    kind: 'main',
    currencyCode: 'BDT',
    budgetStartDate: '2026-05-01',
    budgetEndDate: '2026-05-30',
    isDefault: true,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    deletedAt: null,
    syncStatus: 'pending',
    ...overrides,
  };
}

function createFakeSupabase(opts: {
  remoteWallets?: unknown[];
  remoteTxs?: unknown[];
  walletUpsertError?: { message: string; code?: string } | null;
}) {
  const makeSelectChain = (rows: unknown[]) => {
    let cursor=0;
    const chain = {
      eq: () => chain,
      order: () => chain,
      gt: (_key:string,n:number) => {cursor=n;return chain},
      range: async () => ({ data: rows.filter(row=>typeof row==="object"&&row&&"revision" in row&&Number(row.revision)>cursor), error: null }),
    };
    return chain;
  };

  return {
    from: (table: string) => ({
      select: () =>
        makeSelectChain(table === 'wallets' ? (opts.remoteWallets ?? []) : (opts.remoteTxs ?? [])),
      upsert: () => ({ select: () => ({ single: async () => ({
        data: { id: WALLET_ID, revision: 9 },
        error: table === 'wallets' ? (opts.walletUpsertError ?? null) : null,
      }) }) }),
    }),
  };
}

describe('offline sync engine invariants (EGM hardened)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sqliteMock.getSyncMeta.mockResolvedValue(null);
    sqliteMock.listAllLocalWalletsIncludingDeleted.mockResolvedValue([]);
    sqliteMock.listAllLocalTransactionsIncludingDeleted.mockResolvedValue([]);
    sqliteMock.listPendingWalletsForUser.mockResolvedValue([]);
    sqliteMock.listPendingTransactionsForUser.mockResolvedValue([]);
  });

  it('preserves pending account data and never silently attaches guest records on account switch', async () => {
    sqliteMock.getSyncMeta.mockImplementation(async (key) =>
      key === 'active_user_id' ? USER_A : null
    );
    supabaseMock.getSupabaseClient.mockReturnValue(createFakeSupabase({}));

    await syncWithSupabase(USER_B);

    expect(sqliteMock.clearAllLocalData).not.toHaveBeenCalled();
    expect(sqliteMock.assignUserIdToLocalRecords).not.toHaveBeenCalled();
    expect(sqliteMock.setSyncMeta).toHaveBeenCalledWith('active_user_id', USER_B);
  });

  it('does NOT quarantine pending rows on transient network errors', async () => {
    const pending = makeWallet();
    sqliteMock.listPendingWalletsForUser.mockResolvedValue([pending]);
    supabaseMock.getSupabaseClient.mockReturnValue(
      createFakeSupabase({
        walletUpsertError: { message: 'Failed to fetch (network timeout)' },
      })
    );

    await expect(syncWithSupabase(USER_A)).rejects.toThrow('will retry');
    expect(sqliteMock.markWalletSyncError).not.toHaveBeenCalled();
    expect(sqliteMock.markWalletsSynced).not.toHaveBeenCalled();
  });

  it('quarantines only deterministic Postgres constraint/RLS errors without crashing', async () => {
    const pending = makeWallet();
    sqliteMock.listPendingWalletsForUser.mockResolvedValue([pending]);
    supabaseMock.getSupabaseClient.mockReturnValue(
      createFakeSupabase({
        walletUpsertError: { message: 'new row violates check constraint', code: '23514' },
      })
    );

    const res = await syncWithSupabase(USER_A);
    expect(res.quarantinedErrors).toBe(1);
    expect(sqliteMock.markWalletSyncError).toHaveBeenCalledWith(WALLET_ID,pending.updatedAt);
  });

  it('preserves pending edits against their known server revision', async () => {
    sqliteMock.getSyncMeta.mockImplementation(async key => key.startsWith('base_') ? '8' : null);
    const newerLocal = makeWallet({
      name: 'Local Newer Name',
      updatedAt: '2026-05-01T10:05:00.123Z',
      syncStatus: 'pending',
    });
    sqliteMock.listAllLocalWalletsIncludingDeleted.mockResolvedValue([newerLocal]);
    supabaseMock.getSupabaseClient.mockReturnValue(
      createFakeSupabase({
        remoteWallets: [
          {
            id: WALLET_ID,
            user_id: USER_A,
            revision: 8,
            name: 'Older Remote Name',
            kind: 'main',
            currency_code: 'BDT',
            budget_start_date: '2026-05-01',
            budget_end_date: '2026-05-30',
            is_default: true,
            created_at: '2026-05-01T00:00:00+00:00',
            updated_at: '2026-05-01T10:00:00.999999+00:00',
            deleted_at: null,
          },
        ],
      })
    );

    const res = await syncWithSupabase(USER_A);
    expect(res.pulledWallets).toBe(0);
    expect(sqliteMock.upsertLocalWallet).not.toHaveBeenCalled();
  });

  it('persists each acknowledged revision before marking the version uploaded', async () => {
    const row = makeWallet();
    sqliteMock.listPendingWalletsForUser.mockResolvedValue([row]);
    supabaseMock.getSupabaseClient.mockReturnValue(createFakeSupabase({}));
    expect((await syncWithSupabase(USER_A)).pushedWallets).toBe(1);
    expect(sqliteMock.setSyncMeta).toHaveBeenCalledWith('base_' + USER_A + '_wallets_' + row.id, '9', null);
    expect(sqliteMock.markWalletsSynced).toHaveBeenCalledWith([{ id: row.id, updatedAt: row.updatedAt }]);
  });

  it('stops on concurrent edit-delete and uses the exact reviewed cloud version only', async () => {
    const row = makeWallet();
    const remote = {
      id: row.id, user_id: USER_A, revision: 10, name: 'Changed elsewhere', kind: row.kind,
      currency_code: row.currencyCode, budget_start_date: row.budgetStartDate, budget_end_date: row.budgetEndDate,
      is_default: row.isDefault, created_at: row.createdAt, updated_at: row.updatedAt, deleted_at: row.updatedAt,
    };
    sqliteMock.listAllLocalWalletsIncludingDeleted.mockResolvedValue([row]);
    supabaseMock.getSupabaseClient.mockReturnValue(createFakeSupabase({ remoteWallets: [remote] }));
    await expect(syncWithSupabase(USER_A)).rejects.toThrow('Sync conflict');
    expect(sqliteMock.upsertLocalWallet).not.toHaveBeenCalled();
    const snapshot = sqliteMock.setSyncMeta.mock.calls.find(([key]) => key === 'conflict_' + USER_A)?.[1];
    expect(snapshot).toContain('Changed elsewhere');
    sqliteMock.getSyncMeta.mockImplementation(async key => key==='resolution_base_'+USER_A+'_wallets_'+row.id ? 'remote' + snapshot : null);
    expect((await syncWithSupabase(USER_A)).pulledWallets).toBe(1);
    expect(sqliteMock.upsertLocalWallet).toHaveBeenCalledWith(expect.objectContaining({ deletedAt: row.updatedAt }), row.updatedAt);
  });
});
