import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  getSyncMeta,
  importGuest,
  listLocalTransactions,
  listLocalWallets,
  setSyncMeta,
} from '@/data/sqlite';
import {
  analyzeGuestCloudConflict,
  buildGuestMergePlan,
  defaultGuestMergeDecisions,
  guestSnapshotSignature,
  type GuestCloudAnalysis,
  type GuestMergeDecisions,
  type OpeningBalanceChoice,
  type SameNameDecision,
} from '@/domain/guestMerge';
import { formatMinor } from '@/domain/money';
import type { Transaction, Wallet } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

function formatRange(earliest: string | null, latest: string | null): string {
  if (!earliest && !latest) return 'No dates';
  if (earliest === latest) return earliest ?? '';
  return `${earliest} → ${latest}`;
}

export function GuestMergeModal({
  manualOpen = false,
  onManualClose,
}: {
  manualOpen?: boolean;
  onManualClose?: () => void;
}) {
  const theme = useSpendlyTheme();
  const { user, wallets, transactions, lastSyncedAt, syncState, refreshLocal, syncNow, signOut, completeOnboarding } =
    useSpendly();
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState<'choice' | 'merge'>('choice');
  const [guestWallets, setGuestWallets] = useState<Wallet[]>([]);
  const [guestTxs, setGuestTxs] = useState<Transaction[]>([]);
  const [decisions, setDecisions] = useState<GuestMergeDecisions | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const checkedForUserRef = useRef<string | null>(null);

  const loadGuestSnapshot = useCallback(async () => {
    const [gw, gt] = await Promise.all([listLocalWallets(null), listLocalTransactions(null)]);
    const activeGw = gw.filter((w) => !w.deletedAt && !w.archived);
    const activeGt = gt.filter((t) => !t.deletedAt);
    setGuestWallets(activeGw);
    setGuestTxs(activeGt);
    return { activeGw, activeGt };
  }, []);

  // Reset check guard whenever the user signs out so signing back in always re-checks local edits!
  useEffect(() => {
    if (!user) {
      checkedForUserRef.current = null;
      setVisible(false);
    }
  }, [user]);

  // Auto-open ONLY after initial cloud sync completes (never assume "no backup" on network failure!)
  useEffect(() => {
    if (manualOpen) return;
    if (!user || !lastSyncedAt || syncState === 'syncing' || syncState === 'error') return;
    if (checkedForUserRef.current === user.id) return;

    let cancelled = false;
    void (async () => {
      try {
        const { activeGw, activeGt } = await loadGuestSnapshot();
        if (cancelled) return;
        if (activeGw.length === 0) {
          checkedForUserRef.current = user.id;
          return;
        }
        const sig = guestSnapshotSignature(activeGw, activeGt);
        const prev = await getSyncMeta(`guest_merge_seen_${user.id}`);
        checkedForUserRef.current = user.id;
        if (prev === sig || cancelled) return;
        const analysis = analyzeGuestCloudConflict(activeGw, activeGt, wallets, transactions);
        if (analysis.hasUnmergedGuestData && !cancelled) {
          setDecisions(defaultGuestMergeDecisions(analysis));
          setStep('choice');
          setStatus(null);
          setVisible(true);
        }
      } catch {
        // Never block app on local read error
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, lastSyncedAt, syncState, wallets, transactions, manualOpen, loadGuestSnapshot]);

  // Manual trigger from Account & Sync
  useEffect(() => {
    if (!manualOpen || !user) return;
    let cancelled = false;
    void (async () => {
      try {
        const { activeGw, activeGt } = await loadGuestSnapshot();
        if (cancelled) return;
        if (!activeGw.length) {
          setStatus('No offline guest wallets found on this device.');
          setVisible(true);
          return;
        }
        const analysis = analyzeGuestCloudConflict(activeGw, activeGt, wallets, transactions);
        setDecisions(defaultGuestMergeDecisions(analysis));
        setStep('choice');
        setStatus(null);
        setVisible(true);
      } catch {
        if (!cancelled) {
          setStatus('Could not inspect device guest data.');
          setVisible(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [manualOpen, user, wallets, transactions, loadGuestSnapshot]);

  const analysis: GuestCloudAnalysis | null = useMemo(() => {
    if (!guestWallets.length) return null;
    return analyzeGuestCloudConflict(guestWallets, guestTxs, wallets, transactions);
  }, [guestWallets, guestTxs, wallets, transactions]);

  const activeDecisions = useMemo(() => {
    if (decisions) return decisions;
    return analysis ? defaultGuestMergeDecisions(analysis) : null;
  }, [decisions, analysis]);

  const mergePlan = useMemo(() => {
    if (!analysis || !activeDecisions) return null;
    return buildGuestMergePlan(
      guestWallets,
      guestTxs,
      wallets,
      transactions,
      analysis,
      activeDecisions
    );
  }, [guestWallets, guestTxs, wallets, transactions, analysis, activeDecisions]);

  const closeModal = useCallback(() => {
    setVisible(false);
    setStep('choice');
    setStatus(null);
    onManualClose?.();
  }, [onManualClose]);

  const markSeen = useCallback(async () => {
    if (!user) return;
    const sig = guestSnapshotSignature(guestWallets, guestTxs);
    await setSyncMeta(`guest_merge_seen_${user.id}`, sig).catch(() => undefined);
  }, [user, guestWallets, guestTxs]);

  const handleKeepCloudOnly = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await markSeen();
      closeModal();
    } finally {
      setBusy(false);
    }
  };

  const handleKeepDeviceOnly = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // Return safely to offline local guest ledger without overwriting old cloud backup!
      await signOut();
      closeModal();
    } catch {
      setStatus('Could not switch back to offline mode. Try signing out from Account & Sync.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmMerge = async () => {
    if (busy || !user || !mergePlan) return;
    setBusy(true);
    setStatus(null);
    try {
      await importGuest(
        mergePlan.walletsToImport,
        mergePlan.transactionsToImport,
        user.id,
        [],
        mergePlan.walletMap
      );
      await markSeen();
      if (wallets.length === 0) {
        await completeOnboarding();
      }
      await refreshLocal();
      await syncNow();
      closeModal();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not complete merge. Retry safely.');
    } finally {
      setBusy(false);
    }
  };

  const setWalletMode = (guestWalletId: string, mode: SameNameDecision) => {
    if (!activeDecisions) return;
    setDecisions({
      ...activeDecisions,
      sameNameMode: { ...activeDecisions.sameNameMode, [guestWalletId]: mode },
    });
  };

  const setOpeningMode = (guestWalletId: string, choice: OpeningBalanceChoice) => {
    if (!activeDecisions) return;
    setDecisions({
      ...activeDecisions,
      openingChoice: { ...activeDecisions.openingChoice, [guestWalletId]: choice },
    });
  };

  const toggleSkipDuplicate = (guestTxId: string) => {
    if (!activeDecisions) return;
    const next = new Set(activeDecisions.skipGuestTxIds);
    if (next.has(guestTxId)) next.delete(guestTxId);
    else next.add(guestTxId);
    setDecisions({ ...activeDecisions, skipGuestTxIds: next });
  };

  if (!visible || !user) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closeModal}>
      <View style={styles.backdrop}>
        <View
          aria-modal={true}
          style={[
            styles.dialog,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: theme.textPrimary }]}>
                {step === 'choice'
                  ? analysis?.cloudSummary.walletCount
                    ? 'Account & Device Wallets Differ'
                    : 'Sync Your Offline Wallets?'
                  : 'Review Merge & Final Balances'}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 12.5, marginTop: 2 }}>
                Nothing is overwritten or uploaded until you confirm.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={closeModal}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color={theme.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {!analysis ? (
              <Text style={{ color: theme.textSecondary, fontSize: 14 }}>
                {status ?? 'No offline guest data found on this device.'}
              </Text>
            ) : step === 'choice' ? (
              <>
                {/* Side-by-side summary */}
                <View style={styles.compareRow}>
                  <View
                    style={[
                      styles.sideCard,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.sideLabel, { color: theme.accent }]}>CLOUD ACCOUNT</Text>
                    <Text style={[styles.sideCount, { color: theme.textPrimary }]}>
                      {analysis.cloudSummary.walletCount} wallet{analysis.cloudSummary.walletCount === 1 ? '' : 's'} ·{' '}
                      {analysis.cloudSummary.transactionCount} entries
                    </Text>
                    {analysis.cloudSummary.walletBalances.length ? (
                      analysis.cloudSummary.walletBalances.slice(0, 4).map((wb) => (
                        <Text key={wb.id} numberOfLines={1} style={[styles.sideMeta, { color: theme.textSecondary }]}>
                          {wb.name}: {formatMinor(wb.balanceMinor, wb.currencyCode, { hideZeroDecimals: true })}
                        </Text>
                      ))
                    ) : (
                      <Text style={[styles.sideMeta, { color: theme.textSecondary }]}>No cloud wallets yet</Text>
                    )}
                    <Text style={[styles.sideMeta, { color: theme.textMuted }]}>
                      {formatRange(analysis.cloudSummary.earliestDate, analysis.cloudSummary.latestDate)}
                    </Text>
                    {lastSyncedAt ? (
                      <Text style={[styles.sideMeta, { color: theme.textMuted }]}>
                        Synced: {new Date(lastSyncedAt).toLocaleTimeString()}
                      </Text>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.sideCard,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.sideLabel, { color: theme.warning }]}>THIS DEVICE</Text>
                    <Text style={[styles.sideCount, { color: theme.textPrimary }]}>
                      {analysis.guestSummary.walletCount} wallet{analysis.guestSummary.walletCount === 1 ? '' : 's'} ·{' '}
                      {analysis.guestSummary.transactionCount} entries
                    </Text>
                    {analysis.guestSummary.walletBalances.slice(0, 4).map((wb) => (
                      <Text key={wb.id} numberOfLines={1} style={[styles.sideMeta, { color: theme.textSecondary }]}>
                        {wb.name}: {formatMinor(wb.balanceMinor, wb.currencyCode, { hideZeroDecimals: true })}
                      </Text>
                    ))}
                    <Text style={[styles.sideMeta, { color: theme.textMuted }]}>
                      {formatRange(analysis.guestSummary.earliestDate, analysis.guestSummary.latestDate)}
                    </Text>
                    <Text style={[styles.sideMeta, { color: theme.textMuted }]}>Offline guest ledger</Text>
                  </View>
                </View>

                {(analysis.sameNameConflicts.length > 0 || analysis.possibleDuplicates.length > 0) ? (
                  <View
                    style={[
                      styles.sectionBox,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.warning },
                    ]}
                  >
                    <Text style={{ color: theme.warning, fontSize: 12.5, fontWeight: '700' }}>
                      Contradictions detected
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {analysis.sameNameConflicts.length > 0
                        ? `${analysis.sameNameConflicts.length} matching wallet name(s): ${analysis.sameNameConflicts.map((c) => c.guestWallet.name).join(', ')}. `
                        : ''}
                      {analysis.possibleDuplicates.length > 0
                        ? `${analysis.possibleDuplicates.length} possible duplicate entry(ies). `
                        : ''}
                      Choose Option 1 to inspect &amp; pick which values to keep.
                    </Text>
                  </View>
                ) : null}

                {/* 4 Clear Options */}
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() =>
                    analysis.cloudSummary.walletCount === 0
                      ? void handleConfirmMerge()
                      : setStep('merge')
                  }
                  style={[styles.optionCard, { backgroundColor: theme.accent, borderColor: theme.accent }]}
                >
                  <Text style={{ color: '#FFFFFF', fontSize: 14.5, fontWeight: '800' }}>
                    {analysis.cloudSummary.walletCount === 0
                      ? '1. Sync Device Wallets to Account (Recommended)'
                      : '1. Keep Both & Resolve Conflicts (Recommended)'}
                  </Text>
                  <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 12.5 }}>
                    {analysis.cloudSummary.walletCount === 0
                      ? 'Copy your offline wallets & history into this cloud account safely.'
                      : 'Compare conflicting wallets, choose opening balances & duplicates, and preview final totals.'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handleKeepCloudOnly()}
                  style={[
                    styles.optionCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '700' }}>
                    2. Restore Previous Cloud Account
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                    Continue with your cloud history. This phone&apos;s guest data stays saved separately offline.
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => void handleKeepDeviceOnly()}
                  style={[
                    styles.optionCard,
                    { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                  ]}
                >
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '700' }}>
                    3. Keep This Phone&apos;s Offline Ledger
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                    Stay offline with this device&apos;s records. Your old cloud backup is never overwritten.
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={closeModal}
                  style={styles.laterBtn}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 13.5, fontWeight: '600' }}>
                    4. Decide Later
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                {/* Non-conflicting device wallets: Import vs Leave Offline */}
                {analysis.guestSummary.walletBalances
                  .filter((wb) => !analysis.sameNameConflicts.some((c) => c.guestWallet.id === wb.id))
                  .map((wb) => {
                    const mode = activeDecisions?.sameNameMode[wb.id] ?? 'separate';
                    return (
                      <View
                        key={wb.id}
                        style={[
                          styles.sectionBox,
                          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                        ]}
                      >
                        <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                          Device wallet: &quot;{wb.name}&quot; ({formatMinor(wb.balanceMinor, wb.currencyCode, { hideZeroDecimals: true })})
                        </Text>
                        <View style={styles.pillRow}>
                          {([
                            ['separate', 'Add to Account'],
                            ['skip', 'Leave Offline'],
                          ] as const).map(([val, label]) => (
                            <Pressable
                              key={val}
                              accessibilityRole="button"
                              onPress={() => setWalletMode(wb.id, val)}
                              style={[
                                styles.pill,
                                {
                                  backgroundColor: mode === val ? theme.accent : theme.surface,
                                  borderColor: mode === val ? theme.accent : theme.border,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: mode === val ? '#FFFFFF' : theme.textPrimary,
                                  fontSize: 12,
                                  fontWeight: '700',
                                }}
                              >
                                {label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    );
                  })}

                {/* Same-name wallet choices */}
                {analysis.sameNameConflicts.map((c) => {
                  const mode = activeDecisions?.sameNameMode[c.guestWallet.id] ?? 'separate';
                  const openChoice = activeDecisions?.openingChoice[c.guestWallet.id] ?? 'keep_cloud';
                  return (
                    <View
                      key={c.guestWallet.id}
                      style={[
                        styles.sectionBox,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                      ]}
                    >
                      <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                        Same wallet name: &quot;{c.guestWallet.name}&quot; ({c.guestWallet.currencyCode})
                      </Text>
                      <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                        Merge into one wallet, or keep separate as &quot;{c.guestWallet.name} (Device)&quot;?
                      </Text>
                      <View style={styles.pillRow}>
                        {([
                          ['separate', 'Keep Separate'],
                          ['merge', 'Merge Into One'],
                          ['skip', 'Leave Offline'],
                        ] as const).map(([val, label]) => (
                          <Pressable
                            key={val}
                            accessibilityRole="button"
                            onPress={() => setWalletMode(c.guestWallet.id, val)}
                            style={[
                              styles.pill,
                              {
                                backgroundColor: mode === val ? theme.accent : theme.surface,
                                borderColor: mode === val ? theme.accent : theme.border,
                              },
                            ]}
                          >
                            <Text
                              style={{
                                color: mode === val ? '#FFFFFF' : theme.textPrimary,
                                fontSize: 12,
                                fontWeight: '700',
                              }}
                            >
                              {label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>

                      {mode === 'merge' && c.hasBothOpenings ? (
                        <View style={{ gap: 6, marginTop: 6 }}>
                          <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '700' }}>
                            Both wallets have an Opening Balance (Cloud:{' '}
                            {formatMinor(c.cloudOpeningMinor, c.cloudWallet.currencyCode, { hideZeroDecimals: true })}{' '}
                            · Device:{' '}
                            {formatMinor(c.guestOpeningMinor, c.guestWallet.currencyCode, { hideZeroDecimals: true })})
                          </Text>
                          <View style={styles.pillRow}>
                            {([
                              ['keep_cloud', 'Keep Cloud'],
                              ['keep_device', 'Use Device'],
                              ['keep_both', 'Add Both'],
                            ] as const).map(([val, label]) => (
                              <Pressable
                                key={val}
                                accessibilityRole="button"
                                onPress={() => setOpeningMode(c.guestWallet.id, val)}
                                style={[
                                  styles.pill,
                                  {
                                    backgroundColor: openChoice === val ? theme.accent : theme.surface,
                                    borderColor: openChoice === val ? theme.accent : theme.border,
                                  },
                                ]}
                              >
                                <Text
                                  style={{
                                    color: openChoice === val ? '#FFFFFF' : theme.textPrimary,
                                    fontSize: 11.5,
                                    fontWeight: '700',
                                  }}
                                >
                                  {label}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </View>
                  );
                })}

                {/* Possible duplicate review (never auto-deleted!) */}
                {analysis.possibleDuplicates.length > 0 ? (
                  <View
                    style={[
                      styles.sectionBox,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ color: theme.warning, fontSize: 13, fontWeight: '700' }}>
                      Possible Duplicates ({analysis.possibleDuplicates.length})
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      Same amount and date found on both sides. Tap any entry to skip importing it:
                    </Text>
                    {analysis.possibleDuplicates.map((dup) => {
                      const skipped = activeDecisions?.skipGuestTxIds.has(dup.guestTx.id) ?? false;
                      return (
                        <Pressable
                          key={dup.guestTx.id}
                          accessibilityRole="button"
                          onPress={() => toggleSkipDuplicate(dup.guestTx.id)}
                          style={[
                            styles.dupRow,
                            { backgroundColor: theme.surface, borderColor: theme.border },
                          ]}
                        >
                          <Ionicons
                            name={skipped ? 'checkbox' : 'square-outline'}
                            size={18}
                            color={skipped ? theme.accent : theme.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '600' }}>
                              {dup.walletName} · {dup.day} · {dup.guestTx.category || dup.guestTx.type}
                            </Text>
                            <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                              {skipped ? 'Will skip duplicate' : 'Will keep both'}
                            </Text>
                          </View>
                          <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                            {formatMinor(
                              dup.guestTx.amountMinor,
                              guestWallets.find((gw) => gw.id === dup.guestTx.walletId)?.currencyCode ?? 'BDT',
                              { hideZeroDecimals: true }
                            )}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {/* Final Balance Preview before Confirm */}
                {mergePlan ? (
                  <View
                    style={[
                      styles.sectionBox,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.accent },
                    ]}
                  >
                    <Text style={{ color: theme.accent, fontSize: 12.5, fontWeight: '800', letterSpacing: 0.4 }}>
                      FINAL BALANCE PREVIEW
                    </Text>
                    {mergePlan.previewWallets.map((pw) => (
                      <View key={pw.id} style={styles.previewRow}>
                        <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '600', flex: 1 }}>
                          {pw.name}{' '}
                          <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                            ({pw.source})
                          </Text>
                        </Text>
                        <Text
                          style={{
                            color: theme.textPrimary,
                            fontSize: 14,
                            fontWeight: '800',
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {formatMinor(pw.finalBalanceMinor, pw.currencyCode, { hideZeroDecimals: true })}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {status ? (
                  <Text style={{ color: theme.expense, fontSize: 12.5 }}>{status}</Text>
                ) : null}

                <View style={styles.pillRow}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => setStep('choice')}
                    style={[
                      styles.actionBtn,
                      { backgroundColor: theme.surfaceElevated, borderColor: theme.border, borderWidth: 1 },
                    ]}
                  >
                    <Text style={{ color: theme.textPrimary, fontWeight: '700', fontSize: 13.5 }}>Back</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void handleConfirmMerge()}
                    style={[styles.actionBtn, { backgroundColor: theme.accent, flex: 2 }]}
                  >
                    {busy ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 }}>
                        Confirm &amp; Merge
                      </Text>
                    )}
                  </Pressable>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 520,
    maxHeight: Platform.OS === 'web' ? ('88vh' as unknown as number) : '88%',
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  closeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  body: { gap: 10, paddingBottom: 8 },
  compareRow: { flexDirection: 'row', gap: 10 },
  sideCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 12, gap: 4 },
  sideLabel: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  sideCount: { fontSize: 13.5, fontWeight: '700' },
  sideMeta: { fontSize: 11.5 },
  optionCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 4 },
  laterBtn: { alignItems: 'center', paddingVertical: 10 },
  sectionBox: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 8 },
  pillRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: { flex: 1, minWidth: 90, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  dupRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, padding: 10 },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  actionBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
});
