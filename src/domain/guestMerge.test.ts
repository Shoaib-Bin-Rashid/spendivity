import { describe, expect, it } from 'vitest';
import {
  analyzeGuestCloudConflict,
  buildGuestMergePlan,
  defaultGuestMergeDecisions,
  guestSnapshotSignature,
} from './guestMerge';
import type { Transaction, Wallet } from './types';

function makeWallet(id: string, name: string, userId: string | null): Wallet {
  return {
    id,
    userId,
    name,
    kind: 'cash',
    currencyCode: 'BDT',
    budgetStartDate: '2026-12-01',
    budgetEndDate: '2026-12-31',
    timeZone: 'Asia/Dhaka',
    isDefault: true,
    archived: false,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    deletedAt: null,
    syncStatus: 'synced',
  };
}

function makeTx(
  id: string,
  walletId: string,
  type: 'income' | 'expense',
  amountMinor: number,
  category: string,
  day = '2026-12-18'
): Transaction {
  return {
    id,
    userId: null,
    walletId,
    transferWalletId: null,
    type,
    amountMinor,
    expression: null,
    category,
    note: '',
    occurredAt: `${day}T06:00:00.000Z`,
    effectiveDate: day,
    createdAt: `${day}T06:00:00.000Z`,
    updatedAt: `${day}T06:00:00.000Z`,
    deletedAt: null,
    syncStatus: 'pending',
  };
}

describe('guestMerge — returning-user guest vs cloud conflict protection', () => {
  it('never double-counts Tk 5,000 + Tk 5,000 opening balance into Tk 10,000 when merging same-name wallets', () => {
    const cloudCash = makeWallet('w-cloud-1', 'Cash', 'user-1');
    const guestCash = makeWallet('w-guest-1', 'Cash', null);

    const cloudTxs = [
      makeTx('tx-c-open', 'w-cloud-1', 'income', 500000, 'Opening Balance', '2026-12-01'),
      makeTx('tx-c-1', 'w-cloud-1', 'expense', 20000, 'Food', '2026-12-10'),
    ];
    const guestTxs = [
      makeTx('tx-g-open', 'w-guest-1', 'income', 500000, 'Opening Balance', '2026-12-18'),
      makeTx('tx-g-1', 'w-guest-1', 'expense', 15000, 'Transport', '2026-12-19'),
    ];

    const analysis = analyzeGuestCloudConflict([guestCash], guestTxs, [cloudCash], cloudTxs);
    expect(analysis.hasConflict).toBe(true);
    expect(analysis.sameNameConflicts).toHaveLength(1);
    expect(analysis.sameNameConflicts[0]?.hasBothOpenings).toBe(true);

    // Default does NOT auto-merge purely by name
    const defaults = defaultGuestMergeDecisions(analysis);
    expect(defaults.sameNameMode['w-guest-1']).toBe('separate');

    // When user explicitly chooses to merge Cash wallets with default keep_cloud opening:
    const plan = buildGuestMergePlan(
      [guestCash],
      guestTxs,
      [cloudCash],
      cloudTxs,
      analysis,
      {
        ...defaults,
        sameNameMode: { 'w-guest-1': 'merge' },
        openingChoice: { 'w-guest-1': 'keep_cloud' },
      }
    );

    expect(plan.walletsToImport).toHaveLength(0);
    expect(plan.walletMap['w-guest-1']).toBe('w-cloud-1');
    // Only the Tk 150 Transport expense is imported; guest Tk 5,000 Opening Balance is skipped!
    expect(plan.transactionsToImport.map((t) => t.id)).toEqual(['tx-g-1']);
    // Exact final balance: 5000 - 200 - 150 = 4650 (465000 minor), NEVER 9650!
    expect(plan.previewWallets).toEqual([
      {
        id: 'w-cloud-1',
        name: 'Cash',
        currencyCode: 'BDT',
        source: 'merged',
        finalBalanceMinor: 465000,
      },
    ]);
  });

  it('supports choosing keep_device opening balance accurately via adjustment delta', () => {
    const cloudCash = makeWallet('w-cloud-1', 'Cash', 'user-1');
    const guestCash = makeWallet('w-guest-1', 'Cash', null);

    const cloudTxs = [
      makeTx('tx-c-open', 'w-cloud-1', 'income', 500000, 'Opening Balance', '2026-12-01'),
    ];
    const guestTxs = [
      makeTx('tx-g-open', 'w-guest-1', 'income', 620000, 'Opening Balance', '2026-12-18'),
      makeTx('tx-g-1', 'w-guest-1', 'expense', 20000, 'Food', '2026-12-19'),
    ];

    const analysis = analyzeGuestCloudConflict([guestCash], guestTxs, [cloudCash], cloudTxs);
    const plan = buildGuestMergePlan(
      [guestCash],
      guestTxs,
      [cloudCash],
      cloudTxs,
      analysis,
      {
        sameNameMode: { 'w-guest-1': 'merge' },
        openingChoice: { 'w-guest-1': 'keep_device' },
        skipGuestTxIds: new Set(),
      }
    );

    // 5000 cloud + 1200 delta - 200 food = 6000 (600000 minor)
    expect(plan.previewWallets[0]?.finalBalanceMinor).toBe(600000);
    // Must not introduce a second Opening Balance category row
    expect(plan.transactionsToImport.filter((t) => t.category === 'Opening Balance')).toHaveLength(0);
  });

  it('keeps same-name wallets cleanly separated as Cash and Cash (Device) when user selects separate', () => {
    const cloudCash = makeWallet('w-cloud-1', 'Cash', 'user-1');
    const guestCash = makeWallet('w-guest-1', 'Cash', null);
    const cloudTxs = [makeTx('tx-c-open', 'w-cloud-1', 'income', 500000, 'Opening Balance', '2026-12-01')];
    const guestTxs = [makeTx('tx-g-open', 'w-guest-1', 'income', 300000, 'Opening Balance', '2026-12-18')];

    const analysis = analyzeGuestCloudConflict([guestCash], guestTxs, [cloudCash], cloudTxs);
    const plan = buildGuestMergePlan(
      [guestCash],
      guestTxs,
      [cloudCash],
      cloudTxs,
      analysis,
      defaultGuestMergeDecisions(analysis)
    );

    expect(plan.walletsToImport).toHaveLength(1);
    expect(plan.walletsToImport[0]?.name).toBe('Cash (Device)');
    expect(plan.previewWallets.map((w) => [w.name, w.finalBalanceMinor])).toEqual([
      ['Cash', 500000],
      ['Cash (Device)', 300000],
    ]);
  });

  it('flags possible duplicates without silently deleting them, and deduplicates identical UUIDs', () => {
    const cloudCash = makeWallet('w-cloud-1', 'Cash', 'user-1');
    const guestCash = makeWallet('w-guest-1', 'Cash', null);
    const cloudTxs = [
      makeTx('tx-same-uuid', 'w-cloud-1', 'expense', 10000, 'Food', '2026-12-18'),
      makeTx('tx-c-coffee', 'w-cloud-1', 'expense', 8000, 'Food', '2026-12-19'),
    ];
    const guestTxs = [
      makeTx('tx-same-uuid', 'w-guest-1', 'expense', 10000, 'Food', '2026-12-18'),
      makeTx('tx-g-coffee', 'w-guest-1', 'expense', 8000, 'Food', '2026-12-19'),
    ];

    const analysis = analyzeGuestCloudConflict([guestCash], guestTxs, [cloudCash], cloudTxs);
    expect(analysis.possibleDuplicates).toHaveLength(1);
    expect(analysis.possibleDuplicates[0]?.guestTx.id).toBe('tx-g-coffee');

    // Without user opting to skip, possible duplicate is preserved; identical UUID is deduplicated!
    const keptPlan = buildGuestMergePlan([guestCash], guestTxs, [cloudCash], cloudTxs, analysis, {
      sameNameMode: { 'w-guest-1': 'merge' },
      openingChoice: { 'w-guest-1': 'keep_cloud' },
      skipGuestTxIds: new Set(),
    });
    expect(keptPlan.transactionsToImport.map((t) => t.id)).toEqual(['tx-g-coffee']);

    // When user ticks skip on the flagged duplicate:
    const skippedPlan = buildGuestMergePlan([guestCash], guestTxs, [cloudCash], cloudTxs, analysis, {
      sameNameMode: { 'w-guest-1': 'merge' },
      openingChoice: { 'w-guest-1': 'keep_cloud' },
      skipGuestTxIds: new Set(['tx-g-coffee']),
    });
    expect(skippedPlan.transactionsToImport).toHaveLength(0);
  });

  it('computes per-wallet balance summaries and changes signature whenever guest data changes', () => {
    const cloudCash = makeWallet('w-cloud-1', 'Cash', 'user-1');
    const guestCash = makeWallet('w-guest-1', 'Cash', null);
    const cloudTxs = [makeTx('tx-c-open', 'w-cloud-1', 'income', 500000, 'Opening Balance', '2026-12-01')];
    const guestTxs = [
      makeTx('tx-g-open', 'w-guest-1', 'income', 300000, 'Opening Balance', '2026-12-18'),
      makeTx('tx-g-1', 'w-guest-1', 'expense', 50000, 'Food', '2026-12-19'),
    ];

    const analysis = analyzeGuestCloudConflict([guestCash], guestTxs, [cloudCash], cloudTxs);
    expect(analysis.cloudSummary.walletBalances).toEqual([
      { id: 'w-cloud-1', name: 'Cash', currencyCode: 'BDT', balanceMinor: 500000 },
    ]);
    expect(analysis.guestSummary.walletBalances).toEqual([
      { id: 'w-guest-1', name: 'Cash', currencyCode: 'BDT', balanceMinor: 250000 },
    ]);
    expect(analysis.hasUnmergedGuestData).toBe(true);

    // Fresh cloud account (0 cloud wallets) still flags hasUnmergedGuestData so user can sync local wallets!
    const freshAnalysis = analyzeGuestCloudConflict([guestCash], guestTxs, [], []);
    expect(freshAnalysis.hasConflict).toBe(false);
    expect(freshAnalysis.hasUnmergedGuestData).toBe(true);

    // Signature changes when user signs out and adds/edits another local entry
    const sig1 = guestSnapshotSignature([guestCash], guestTxs);
    const sig2 = guestSnapshotSignature(
      [guestCash],
      [...guestTxs, makeTx('tx-g-2', 'w-guest-1', 'expense', 10000, 'Transport', '2026-12-20')]
    );
    expect(sig1).not.toBe(sig2);
  });

  it('reconciles 3 device wallets individually: merge Cash, add Travel separately, and leave Pocket offline', () => {
    const cloudCash = makeWallet('w-c-cash', 'Cash', 'user-1');
    const guestCash = makeWallet('w-g-cash', 'Cash', null);
    const guestTravel = makeWallet('w-g-travel', 'Travel', null);
    const guestPocket = makeWallet('w-g-pocket', 'Pocket', null);

    const cloudTxs = [
      makeTx('c-open', 'w-c-cash', 'income', 500000, 'Opening Balance', '2026-12-01'),
      makeTx('c-e1', 'w-c-cash', 'expense', 30000, 'Food', '2026-12-10'),
    ];
    const guestTxs = [
      makeTx('g-open', 'w-g-cash', 'income', 500000, 'Opening Balance', '2026-12-18'),
      makeTx('g-e1', 'w-g-cash', 'expense', 20000, 'Transport', '2026-12-19'),
      makeTx('g-t1', 'w-g-travel', 'income', 90000, 'Opening Balance', '2026-12-18'),
      makeTx('g-p1', 'w-g-pocket', 'income', 15000, 'Opening Balance', '2026-12-18'),
    ];

    const analysis = analyzeGuestCloudConflict(
      [guestCash, guestTravel, guestPocket],
      guestTxs,
      [cloudCash],
      cloudTxs
    );

    const plan = buildGuestMergePlan(
      [guestCash, guestTravel, guestPocket],
      guestTxs,
      [cloudCash],
      cloudTxs,
      analysis,
      {
        sameNameMode: {
          'w-g-cash': 'merge',
          'w-g-travel': 'separate',
          'w-g-pocket': 'skip',
        },
        openingChoice: { 'w-g-cash': 'keep_cloud' },
        skipGuestTxIds: new Set(),
      }
    );

    // Travel imported, Pocket left offline (and its transactions excluded!)
    expect(plan.walletsToImport.map((w) => w.name)).toEqual(['Travel']);
    expect(plan.transactionsToImport.map((t) => t.id).sort()).toEqual(['g-e1', 'g-t1']);
    expect(plan.previewWallets.map((w) => [w.name, w.finalBalanceMinor])).toEqual([
      ['Cash', 450000],
      ['Travel', 90000],
    ]);
  });
});
