import { localDay } from './calendar';
import { computeWalletBalanceMinor } from './ledger';
import { generateUuidV4, type Transaction, type Wallet } from './types';

export type SameNameDecision = 'merge' | 'separate' | 'skip';
export type OpeningBalanceChoice = 'keep_cloud' | 'keep_device' | 'keep_both';

export interface WalletBalanceSummary {
  id: string;
  name: string;
  currencyCode: string;
  balanceMinor: number;
}

export interface LedgerSideSummary {
  walletCount: number;
  walletNames: string[];
  walletBalances: WalletBalanceSummary[];
  transactionCount: number;
  earliestDate: string | null;
  latestDate: string | null;
}

export interface SameNameConflict {
  guestWallet: Wallet;
  cloudWallet: Wallet;
  guestOpeningMinor: number;
  cloudOpeningMinor: number;
  hasBothOpenings: boolean;
}

export interface PossibleDuplicate {
  guestTx: Transaction;
  cloudTx: Transaction;
  walletName: string;
  day: string;
}

export interface GuestCloudAnalysis {
  guestSummary: LedgerSideSummary;
  cloudSummary: LedgerSideSummary;
  sameNameConflicts: SameNameConflict[];
  possibleDuplicates: PossibleDuplicate[];
  hasConflict: boolean;
  hasUnmergedGuestData: boolean;
}

export interface GuestMergeDecisions {
  /** Per guestWallet.id: whether to merge into the matching cloud wallet or keep separate. */
  sameNameMode: Record<string, SameNameDecision>;
  /** Per guestWallet.id (when merging): how to handle duplicate Opening Balance rows. */
  openingChoice: Record<string, OpeningBalanceChoice>;
  /** Set of guest transaction IDs the user explicitly chose to skip (e.g. confirmed duplicates). */
  skipGuestTxIds: ReadonlySet<string>;
}

export interface WalletPreviewRow {
  id: string;
  name: string;
  currencyCode: string;
  source: 'cloud' | 'merged' | 'device';
  finalBalanceMinor: number;
}

export interface GuestMergePlan {
  walletsToImport: Wallet[];
  transactionsToImport: Transaction[];
  walletMap: Record<string, string>;
  previewWallets: WalletPreviewRow[];
}

function isOpeningTx(tx: Transaction): boolean {
  return !tx.deletedAt && tx.type === 'income' && tx.category === 'Opening Balance';
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function summarizeSide(wallets: readonly Wallet[], transactions: readonly Transaction[]): LedgerSideSummary {
  const activeWallets = wallets.filter((w) => !w.deletedAt && !w.archived);
  const activeWalletIds = new Set(activeWallets.map((w) => w.id));
  const activeTxs = transactions.filter(
    (t) => !t.deletedAt && (activeWalletIds.has(t.walletId) || (t.transferWalletId !== null && activeWalletIds.has(t.transferWalletId)))
  );
  let earliest: string | null = null;
  let latest: string | null = null;
  for (const tx of activeTxs) {
    const d = localDay(tx);
    if (!earliest || d < earliest) earliest = d;
    if (!latest || d > latest) latest = d;
  }
  return {
    walletCount: activeWallets.length,
    walletNames: activeWallets.map((w) => w.name),
    walletBalances: activeWallets.map((w) => ({
      id: w.id,
      name: w.name,
      currencyCode: w.currencyCode,
      balanceMinor: computeWalletBalanceMinor(w.id, activeTxs),
    })),
    transactionCount: activeTxs.length,
    earliestDate: earliest,
    latestDate: latest,
  };
}

export function guestSnapshotSignature(
  guestWallets: readonly Wallet[],
  guestTransactions: readonly Transaction[]
): string {
  const activeW = guestWallets
    .filter((w) => !w.deletedAt && !w.archived)
    .map((w) => `${w.id}@${w.updatedAt}@${w.name}`)
    .sort()
    .join(',');
  const activeT = guestTransactions.filter((t) => !t.deletedAt);
  let latestTxStamp = '';
  for (const t of activeT) {
    const stamp = `${t.updatedAt}:${t.id}`;
    if (stamp > latestTxStamp) latestTxStamp = stamp;
  }
  return `w=${activeW}|tc=${activeT.length}|lt=${latestTxStamp}`;
}

export function analyzeGuestCloudConflict(
  guestWallets: readonly Wallet[],
  guestTransactions: readonly Transaction[],
  cloudWallets: readonly Wallet[],
  cloudTransactions: readonly Transaction[]
): GuestCloudAnalysis {
  const activeGuestWallets = guestWallets.filter((w) => !w.deletedAt && !w.archived);
  const activeCloudWallets = cloudWallets.filter((w) => !w.deletedAt && !w.archived);
  const activeGuestTxs = guestTransactions.filter((t) => !t.deletedAt);
  const activeCloudTxs = cloudTransactions.filter((t) => !t.deletedAt);

  const cloudByNameAndCurrency = new Map<string, Wallet>();
  for (const cw of activeCloudWallets) {
    const key = `${normalizeName(cw.name)}::${cw.currencyCode}`;
    if (!cloudByNameAndCurrency.has(key)) cloudByNameAndCurrency.set(key, cw);
  }

  const sameNameConflicts: SameNameConflict[] = [];
  const guestToMatchedCloud = new Map<string, Wallet>();

  for (const gw of activeGuestWallets) {
    const match = cloudByNameAndCurrency.get(`${normalizeName(gw.name)}::${gw.currencyCode}`);
    if (!match) continue;
    guestToMatchedCloud.set(gw.id, match);
    const guestOpeningMinor = activeGuestTxs
      .filter((t) => t.walletId === gw.id && isOpeningTx(t))
      .reduce((sum, t) => sum + t.amountMinor, 0);
    const cloudOpeningMinor = activeCloudTxs
      .filter((t) => t.walletId === match.id && isOpeningTx(t))
      .reduce((sum, t) => sum + t.amountMinor, 0);
    sameNameConflicts.push({
      guestWallet: gw,
      cloudWallet: match,
      guestOpeningMinor,
      cloudOpeningMinor,
      hasBothOpenings: guestOpeningMinor > 0 && cloudOpeningMinor > 0,
    });
  }

  // Flag potential duplicates (same amount + type + day, different UUIDs, non-opening) for user review.
  const cloudBySignature = new Map<string, Transaction[]>();
  const cloudWalletNameById = new Map(activeCloudWallets.map((w) => [w.id, w.name]));
  const guestWalletNameById = new Map(activeGuestWallets.map((w) => [w.id, w.name]));

  for (const ct of activeCloudTxs) {
    if (isOpeningTx(ct)) continue;
    const sig = `${ct.type}:${ct.amountMinor}:${localDay(ct)}`;
    const list = cloudBySignature.get(sig) ?? [];
    list.push(ct);
    cloudBySignature.set(sig, list);
  }

  const possibleDuplicates: PossibleDuplicate[] = [];
  const usedCloudIds = new Set<string>();
  for (const gt of activeGuestTxs) {
    if (isOpeningTx(gt)) continue;
    const sig = `${gt.type}:${gt.amountMinor}:${localDay(gt)}`;
    const candidates = cloudBySignature.get(sig);
    if (!candidates) continue;
    const matchedCloud = guestToMatchedCloud.get(gt.walletId);
    const hit = candidates.find(
      (ct) =>
        ct.id !== gt.id &&
        !usedCloudIds.has(ct.id) &&
        (!matchedCloud || ct.walletId === matchedCloud.id || cloudWalletNameById.get(ct.walletId) === guestWalletNameById.get(gt.walletId))
    );
    if (hit) {
      usedCloudIds.add(hit.id);
      possibleDuplicates.push({
        guestTx: gt,
        cloudTx: hit,
        walletName: guestWalletNameById.get(gt.walletId) ?? 'Wallet',
        day: localDay(gt),
      });
    }
  }

  const guestSummary = summarizeSide(guestWallets, guestTransactions);
  const cloudSummary = summarizeSide(cloudWallets, cloudTransactions);
  return {
    guestSummary,
    cloudSummary,
    sameNameConflicts,
    possibleDuplicates,
    hasConflict: guestSummary.walletCount > 0 && cloudSummary.walletCount > 0,
    hasUnmergedGuestData: guestSummary.walletCount > 0,
  };
}

export function defaultGuestMergeDecisions(analysis: GuestCloudAnalysis): GuestMergeDecisions {
  const sameNameMode: Record<string, SameNameDecision> = {};
  const openingChoice: Record<string, OpeningBalanceChoice> = {};
  for (const wb of analysis.guestSummary.walletBalances) {
    // Safe default: never auto-merge purely by name unless user picks merge.
    sameNameMode[wb.id] = 'separate';
  }
  for (const c of analysis.sameNameConflicts) {
    sameNameMode[c.guestWallet.id] = 'separate';
    openingChoice[c.guestWallet.id] = 'keep_cloud';
  }
  return {
    sameNameMode,
    openingChoice,
    skipGuestTxIds: new Set<string>(),
  };
}

export function buildGuestMergePlan(
  guestWallets: readonly Wallet[],
  guestTransactions: readonly Transaction[],
  cloudWallets: readonly Wallet[],
  cloudTransactions: readonly Transaction[],
  analysis: GuestCloudAnalysis,
  decisions: GuestMergeDecisions
): GuestMergePlan {
  const activeGuestWallets = guestWallets.filter((w) => !w.deletedAt && !w.archived);
  const activeCloudWallets = cloudWallets.filter((w) => !w.deletedAt && !w.archived);
  const activeGuestTxs = guestTransactions.filter((t) => !t.deletedAt);
  const activeCloudTxs = cloudTransactions.filter((t) => !t.deletedAt);
  const cloudTxIds = new Set(activeCloudTxs.map((t) => t.id));
  const conflictByGuestId = new Map(analysis.sameNameConflicts.map((c) => [c.guestWallet.id, c]));

  const walletMap: Record<string, string> = {};
  const walletsToImport: Wallet[] = [];
  const skippedGuestWalletIds = new Set<string>();
  const mergedCloudIds = new Set<string>();
  const existingCloudNames = new Set(activeCloudWallets.map((w) => normalizeName(w.name)));

  for (const gw of activeGuestWallets) {
    const conflict = conflictByGuestId.get(gw.id);
    const chosen = decisions.sameNameMode[gw.id] ?? 'separate';
    if (chosen === 'skip') {
      skippedGuestWalletIds.add(gw.id);
      continue;
    }
    if (conflict && chosen === 'merge') {
      walletMap[gw.id] = conflict.cloudWallet.id;
      mergedCloudIds.add(conflict.cloudWallet.id);
    } else {
      const collidesName = existingCloudNames.has(normalizeName(gw.name));
      const cleanName = collidesName ? `${gw.name} (Device)`.slice(0, 32) : gw.name;
      walletsToImport.push({ ...gw, name: cleanName, isDefault: false });
    }
  }

  const transactionsToImport: Transaction[] = [];
  const nowIso = new Date().toISOString();

  // Emit opening balance adjustments when user chose keep_device on a merged wallet
  for (const conflict of analysis.sameNameConflicts) {
    const gwId = conflict.guestWallet.id;
    if ((decisions.sameNameMode[gwId] ?? 'separate') !== 'merge') continue;
    const openChoice = decisions.openingChoice[gwId] ?? 'keep_cloud';
    if (openChoice === 'keep_device' && conflict.hasBothOpenings) {
      const delta = conflict.guestOpeningMinor - conflict.cloudOpeningMinor;
      if (delta !== 0) {
        const adjHex = Math.abs(delta).toString(16).padStart(12, '0').slice(-12);
        transactionsToImport.push({
          id: `${gwId.slice(0, 8)}-0000-4000-8000-${adjHex}`,
          userId: null,
          walletId: gwId,
          transferWalletId: null,
          type: delta > 0 ? 'income' : 'expense',
          amountMinor: Math.abs(delta),
          expression: null,
          category: delta > 0 ? 'Balance adjustment · Increase' : 'Balance adjustment · Decrease',
          note: 'Device opening balance adjustment',
          occurredAt: nowIso,
          effectiveDate: localDay({ occurredAt: nowIso }),
          createdAt: nowIso,
          updatedAt: nowIso,
          deletedAt: null,
          syncStatus: 'pending',
        });
      }
    }
  }

  for (const gt of activeGuestTxs) {
    if (decisions.skipGuestTxIds.has(gt.id)) continue;
    if (cloudTxIds.has(gt.id)) continue; // Exact same UUID already in cloud -> never duplicate!
    if (
      skippedGuestWalletIds.has(gt.walletId) ||
      (gt.transferWalletId !== null && skippedGuestWalletIds.has(gt.transferWalletId))
    ) {
      // Leave transactions attached to a skipped/offline-only wallet untouched on device!
      continue;
    }

    const conflict = conflictByGuestId.get(gt.walletId);
    const isMerged = Boolean(conflict && (decisions.sameNameMode[gt.walletId] ?? 'separate') === 'merge');

    if (isMerged && isOpeningTx(gt)) {
      const openChoice = decisions.openingChoice[gt.walletId] ?? 'keep_cloud';
      if (openChoice === 'keep_cloud' || openChoice === 'keep_device') {
        // Never double-count Opening Balance into 5000 + 5000 = 10000!
        continue;
      }
      if (openChoice === 'keep_both') {
        // Rename category using reserved adjustment category so reports never count it as ordinary income/expense
        transactionsToImport.push({
          ...gt,
          category: gt.type === 'income' ? 'Balance adjustment · Increase' : 'Balance adjustment · Decrease',
          note: gt.note || 'Device opening balance',
        });
        continue;
      }
    }

    // If a guest transfer has both source and destination mapped onto the SAME cloud wallet, skip degenerate self-transfer
    if (gt.type === 'transfer' && gt.transferWalletId) {
      const srcTarget = walletMap[gt.walletId] ?? gt.walletId;
      const dstTarget = walletMap[gt.transferWalletId] ?? gt.transferWalletId;
      if (srcTarget === dstTarget) continue;
    }

    transactionsToImport.push(gt);
  }

  // Compute exact final balance preview for every resulting wallet before user confirms!
  const previewTxs: Transaction[] = [
    ...activeCloudTxs,
    ...transactionsToImport.map((t) => ({
      ...t,
      walletId: walletMap[t.walletId] ?? t.walletId,
      transferWalletId: t.transferWalletId ? (walletMap[t.transferWalletId] ?? t.transferWalletId) : null,
    })),
  ];

  const previewWallets: WalletPreviewRow[] = [
    ...activeCloudWallets.map((cw) => ({
      id: cw.id,
      name: cw.name,
      currencyCode: cw.currencyCode,
      source: (mergedCloudIds.has(cw.id) ? 'merged' : 'cloud') as 'cloud' | 'merged',
      finalBalanceMinor: computeWalletBalanceMinor(cw.id, previewTxs),
    })),
    ...walletsToImport.map((gw) => ({
      id: gw.id,
      name: gw.name,
      currencyCode: gw.currencyCode,
      source: 'device' as const,
      finalBalanceMinor: computeWalletBalanceMinor(gw.id, previewTxs),
    })),
  ];

  return {
    walletsToImport,
    transactionsToImport,
    walletMap,
    previewWallets,
  };
}
