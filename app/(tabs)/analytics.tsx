import {AppearancePicker} from '@/components/AppearancePicker';
import {CategoryEditor} from '@/components/CategoryEditor';
import {CsvImportCard} from '@/components/CsvImportCard';
import {NextMoneyInCard} from '@/components/NextMoneyInCard';
import {useDesktopShell} from '@/components/DesktopShell';
import {useDraft} from '@/components/DraftMemory';
import {EmailActions} from '@/components/EmailActions';
import {GlobalDashboard} from '@/components/GlobalDashboard';
import {MoneyTools} from '@/components/MoneyTools';
import {readPlans,restoreKey} from '@/domain/restore';
import {usePreferences} from '@/components/Preferences';
import {PreferencesForm} from '@/components/Preferences';
import {GuestImport} from '@/components/GuestImport';
import {ProfileCard} from '@/components/ProfileCard';
import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import { SyncConflictReview } from '@/store/SyncConflictReview';
import { getSyncMeta,importGuest,rollbackRestore } from '@/data/sqlite';
const isAppleAuthEnabled = process.env.EXPO_PUBLIC_ENABLE_APPLE_AUTH === 'true';
import { BackupLimitError, BACKUP_MAX_CHARS, checkBackupTextSize, exportLedger, readLedger, previewCsv } from '@/domain/reportsBackup';
import { computeUnderBudgetStreak } from '@/domain/habits';
import { router, useLocalSearchParams } from 'expo-router';
import { categoryName, summarize } from '@/domain/reports';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import * as LocalAuthentication from 'expo-local-authentication';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  clearPinLockout,
  clearStoredPin,
  hasStoredPin,
  readPinLockout,
  savePin,
  savePinLockout,
  verifyStoredPin,
} from '@/data/pinStorage';
import { computeBurnRate, computeDailySpendSeries, type AnalyticsRange } from '@/domain/analytics';
import { serializeTransactionsToCsv } from '@/domain/export';
import {
  computeExpenseCategoryBreakdown,
  computeWalletBalanceMinor,
  computeWalletMetrics,
} from '@/domain/ledger';
import {
  formatMinor,
  addDaysToIsoDate,
  isoTimestampToLocalDate,
  isValidCalendarIsoDate,
} from '@/domain/money';
import {
  getRemainingLockoutSeconds,
  isValidPin,
  recordFailedPinAttempt,
} from '@/domain/pinLock';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme, useThemePreference, type ThemePreference } from '@/theme/tokens';

const RANGE_OPTIONS: ReadonlyArray<{ id: AnalyticsRange | 'custom'; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: 'all', label: 'All' },
  { id: 'custom', label: 'Custom' },
];

const THEME_OPTIONS: ReadonlyArray<{ id: ThemePreference; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'dark', label: 'Dark' },
  { id: 'light', label: 'Light' },
];

export default function AnalyticsScreen() {
  const theme = useSpendlyTheme();
  const inDesktopShell = useDesktopShell();
  const actionText = theme.isDark ? theme.operatorInk : theme.accent;
  const { preference, setPreference } = useThemePreference();
  const {
    todayIso,
    refreshLocal,
    allWallets:wallets,
    activeWallet,
    setActiveWalletId,
    transactions,
    user,
    isCloudConfigured,
    syncState,
    lastSyncedAt,
    syncError,
    pendingCount,
    signInWithEmail,
    signUpWithEmail,
    signInWithOAuth,
    signOut,
    syncNow,
  } = useSpendly();

  const { section } = useLocalSearchParams<{ section?: string }>();
  const { write: writeDraft, edit: editDraft, setLimited: setDraftLimited, draft: draftRef } = useDraft();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [insightsView, setInsightsView] = useState<'dashboard' | 'wallet'>(
    section === 'dashboard' ? 'dashboard' : 'wallet'
  );
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    if (section === 'dashboard') setInsightsView('dashboard');
    else if (section === 'insights') setInsightsView('wallet');
  }, [section]);
  const moneyToolSection: 'Goals' | 'Templates' | 'Recurring payments' | 'Lend & Borrow' | null =
    section === 'loans'
      ? 'Lend & Borrow'
      : section === 'goals'
        ? 'Goals'
        : section === 'recurring'
          ? 'Recurring payments'
          : section === 'templates'
            ? 'Templates'
            : null;
  const sectionTitle =
    section === 'account'
      ? 'Account & sync'
      : section === 'export'
        ? 'Export data'
        : section === 'settings'
          ? 'Settings'
          : section === 'categories'
            ? 'Categories'
            : moneyToolSection ?? '';
  const [range, setRange] = useState<AnalyticsRange | 'custom'>('30d');
  const [start, setStart] = useState(addDaysToIsoDate(todayIso, -29));
  const [end, setEnd] = useState(todayIso);
  const [expandedCategory, setExpandedCategory] = useState('');
  const {
    value: { showPace, biometricUnlock },
    save,
  } = usePreferences();
  const [canRollback,offerRollback]=useState(false);
  const [confirmRollback,askRollback]=useState(false);
  useEffect(()=>{
    if(section==='export'&&!user)void getSyncMeta(restoreKey).then(raw=>offerRollback(Boolean(raw))).catch(()=>offerRollback(false));
  },[section,user]);
  const [rawBackup, setRawBackup] = useState('');
  const [csvRange, setCsvRange] = useState<'month' | '90d' | 'all'>('all');
  const [verified, setVerified] = useState<ReturnType<typeof readLedger> | null>(null);
  const [csvRows, setCsvRows] = useState<ReturnType<typeof previewCsv> | null>(null);
  const restoring = useRef(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [pinEnabled, setPinEnabled] = useState(false);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [showPinDisable, setShowPinDisable] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [confirmDisablePin, setConfirmDisablePin] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);
  const [pinStatus, setPinStatus] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const authSubmitRef = useRef(false);

  useEffect(() => {
    void hasStoredPin().then(setPinEnabled).catch(()=>setPinStatus('Lock settings unavailable.'));
    if (Platform.OS !== 'web') {
      void Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ])
        .then(([hw, enrolled]) => setBioAvailable(Boolean(hw && enrolled)))
        .catch(() => setBioAvailable(false));
    }
  }, []);

  useEffect(() => {
    setPassword('');
    setNewPin('');
    setConfirmNewPin('');
    setEmail('');
    setAuthFeedback(null);
    setShowPinSetup(false);
    setPinStatus(null);
    setExpandedCategory('');
    setExportStatus(null);
    setCsvRows(null);
    setRawBackup('');
    setVerified(null);
  }, [user?.id, section]);

  const handleSavePin = async () => {
    setPinStatus(null);
    if (!isValidPin(newPin.trim())) {
      setPinStatus('Enter a 4-digit numeric PIN.');
      return;
    }
    if (newPin.trim() !== confirmNewPin.trim()) {
      setPinStatus('PINs do not match. Re-enter the same 4 digits.');
      return;
    }
    try {
      await savePin(newPin.trim());
      if (!(await verifyStoredPin(newPin.trim()))) throw new Error();
    } catch {
      setPinStatus('Cannot confirm PIN storage. Check the device and retry.');
      return;
    }
    setPinEnabled(true);
    setNewPin('');
    setConfirmNewPin('');
    setShowPinSetup(false);
    setPinStatus('4-digit PIN lock enabled. You can now enable Fingerprint unlock below.');
  };

  const handleToggleBiometric = async (next: boolean) => {
    setPinStatus(null);
    if (!next) {
      save({ biometricUnlock: false });
      setPinStatus('Fingerprint unlock disabled.');
      return;
    }
    if (Platform.OS === 'web') {
      setPinStatus('Biometrics are only available on mobile devices.');
      return;
    }
    try {
      const [hw, enrolled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
      ]);
      const ready = Boolean(hw && enrolled);
      setBioAvailable(ready);
      if (!ready) {
        setPinStatus('Enroll fingerprint or face unlock in your phone Settings first.');
        return;
      }
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Verify fingerprint to enable biometric unlock',
        promptSubtitle: 'Touch the fingerprint sensor',
        cancelLabel: 'Cancel',
        fallbackLabel: 'Use PIN',
        biometricsSecurityLevel: 'weak',
        disableDeviceFallback: true,
        requireConfirmation: false,
      });
      if (res.success) {
        save({ biometricUnlock: true });
        setPinStatus('Fingerprint unlock enabled.');
      } else {
        setPinStatus(
          res.error === 'user_cancel'
            ? 'Fingerprint verification cancelled.'
            : `Fingerprint check failed (${res.error ?? 'unavailable'}).`
        );
      }
    } catch {
      setPinStatus('Could not access biometric sensor on this device.');
    }
  };

  const handleDisablePin = async () => {
    setPinStatus(null);
    const lockout = await readPinLockout();
    const waitSec = getRemainingLockoutSeconds(lockout, Date.now());
    if (waitSec > 0) {
      setPinStatus(`Too many failed attempts. Wait ${waitSec}s before retrying.`);
      return;
    }
    if (!isValidPin(confirmDisablePin.trim())) {
      setPinStatus('Enter your current 4-digit PIN to disable lock.');
      return;
    }
    const valid = await verifyStoredPin(confirmDisablePin.trim());
    if (!valid) {
      const nextLock = recordFailedPinAttempt(lockout, Date.now());
      await savePinLockout(nextLock);
      const nextWait = getRemainingLockoutSeconds(nextLock, Date.now());
      setPinStatus(
        nextWait > 0
          ? `Incorrect PIN. Locked for ${nextWait}s.`
          : 'Current PIN is incorrect.'
      );
      return;
    }
    try {
      await clearStoredPin();
      await clearPinLockout();
      if (await hasStoredPin()) throw new Error();
    } catch {
      setPinStatus('Could not remove PIN. Retry.');
      return;
    }
    save({ biometricUnlock: false });
    setPinEnabled(false);
    setShowPinSetup(false);
    setShowPinDisable(false);
    setConfirmDisablePin('');
    setPinStatus('PIN lock disabled.');
  };

  const validCustom =
    isValidCalendarIsoDate(start) && isValidCalendarIsoDate(end) && start <= end && end <= todayIso;
  const allStart = useMemo(
    () =>
      wallets.reduce((date, w) => {
        const created = dayInZone(w.createdAt,w.timeZone);
        return created < date ? created : date;
      }, todayIso),
    [wallets, todayIso],
  );
  const to = range === 'custom' && validCustom ? end : todayIso;
  const from =
    range === 'custom' && validCustom
      ? start
      : range === 'all'
        ? allStart
        : addDaysToIsoDate(todayIso, range === 'today' ? 0 : range === '7d' ? -6 : -29);
  const comparisons = useMemo(
    () =>
      wallets.map((w) => ({
        wallet: w,
        totals: summarize(transactions, w.id, from, to),
      })),
    [wallets, transactions, from, to],
  );
  const summary =
    comparisons.find((entry) => entry.wallet.id === activeWallet?.id)?.totals ??
    summarize([], '', from, to);

  const categories = useMemo(
    () =>
      computeExpenseCategoryBreakdown(
        summary.current.map((tx) => ({ ...tx, category: categoryName(tx.category) })),
        activeWallet?.id,
      ),
    [summary, activeWallet],
  );

  const dailySeries = useMemo(
    () => computeDailySpendSeries(summary.current, activeWallet?.id, Math.min(summary.days, 7), to),
    [summary, activeWallet, to],
  );

  const maxDailySpend = useMemo(
    () => Math.max(1, ...dailySeries.map((pt) => pt.expenseMinor)),
    [dailySeries],
  );

  const burnRate = useMemo(() => {
    const balance = activeWallet ? computeWalletBalanceMinor(activeWallet.id, transactions) : 0;
    return computeBurnRate(
      balance,
      transactions,
      activeWallet?.id,
      todayIso,
      7,
      activeWallet?.budgetStartDate,
    );
  }, [activeWallet, transactions, todayIso]);

  const streak = useMemo(() => {
    if (!showPace || !activeWallet) return null;
    const metrics = computeWalletMetrics(activeWallet, transactions, todayIso);
    const todayLimit = Math.floor(
      Math.max(0, metrics.balanceMinor + metrics.todayExpenseMinor) / metrics.remainingDays,
    );
    return computeUnderBudgetStreak(
      activeWallet,
      transactions,
      todayLimit,
      todayIso,
      metrics.avgDailyBudgetMinor,
    );
  }, [showPace, activeWallet, transactions, todayIso]);

  const currency = activeWallet?.currencyCode ?? 'BDT';

  const csvTransactions = useMemo(() => {
    const active = transactions.filter((t) => !t.deletedAt);
    if (csvRange === 'all') return active;
    const cutoff =
      csvRange === 'month'
        ? `${todayIso.slice(0, 7)}-01`
        : addDaysToIsoDate(todayIso, -89);
    return active.filter((t) => localDay(t) >= cutoff);
  }, [transactions, csvRange, todayIso]);

  const handleExport = async (format: 'csv' | 'json') => {
    setExportStatus(null);
    const isCsv = format === 'csv';
    try {
      const targetTxs = isCsv ? csvTransactions : transactions;
      if (isCsv && !targetTxs.length) {
        setExportStatus('No transactions in the selected period to export.');
        return;
      }
      const text = isCsv
        ? serializeTransactionsToCsv(targetTxs, wallets)
        : exportLedger(wallets, transactions,await readPlans(wallets,getSyncMeta));
      if (!isCsv) readLedger(text);
      const filename = isCsv
        ? 'spendly-' + todayIso + '-' + csvRange + '.csv'
        : 'spendly-' + todayIso + '.json';
      if (Platform.OS === 'web') {
        const blob = new Blob([text], {
          type: isCsv ? 'text/csv;charset=utf-8;' : 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setExportStatus('Download requested.');
      } else {
        const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
        if (dir && (await Sharing.isAvailableAsync())) {
          const uri = dir + filename;
          await FileSystem.writeAsStringAsync(uri, text, {
            encoding: FileSystem.EncodingType.UTF8,
          });
          await Sharing.shareAsync(uri, {
            mimeType: isCsv ? 'text/csv' : 'application/json',
            dialogTitle: 'Export ' + filename,
          });
          setExportStatus('File ready to save or share (' + filename + ').');
        } else if (text.length <= 250000) {
          const result = await Share.share({ title: filename, message: text });
          setExportStatus(
            result.action === Share.dismissedAction
              ? 'Sharing cancelled.'
              : 'Shared. Check the saved copy before relying on it.',
          );
        } else {
          setExportStatus('File sharing unavailable on this device.');
        }
      }
    } catch (error) {
      setExportStatus(error instanceof BackupLimitError ? 'Ledger is too large for one restorable JSON backup. Records remain on this device; CSV reports do not replace a backup.' : 'Could not prepare the export. Check the records and try again.');
    }
  };

  const previewBackup = () => {
    setExportStatus(null);
    setVerified(null);
    setCsvRows(null);
    try {
      checkBackupTextSize(rawBackup);
      if (!rawBackup.trimStart().startsWith('{')) {
        setCsvRows(previewCsv(rawBackup));
        return;
      }
      const preview = readLedger(rawBackup);
      setVerified(preview);
    } catch (error) {
      setVerified(null);
      setExportStatus(error instanceof BackupLimitError ? error.message : 'Invalid backup. Check version, dates, amounts and wallet links.');
    }
  };
  const confirmRestore = async () => {
    if (user || !verified || restoring.current) return;
    restoring.current = true;
    let committed = false;
    try {
      await importGuest(verified.wallets, verified.transactions,undefined,verified.plans);
      offerRollback(Boolean(await getSyncMeta(restoreKey)));
      committed = true;
      setVerified(null);
      setCsvRows(null);
      setRawBackup('');
      await refreshLocal();
      setExportStatus('Restore finished. Existing matching records were skipped.');
    } catch {
      setExportStatus(
        committed
          ? 'Saved. Reopen the app to refresh.'
          : 'Restore failed. Check for conflicting records or full storage.',
      );
    } finally {
      restoring.current = false;
    }
  };

  async function rollback(){
    if(user||restoring.current)return;
    if(!confirmRollback){askRollback(true);return}
    restoring.current=true;
    try{
      await rollbackRestore();
      offerRollback(false);
      setExportStatus('Removed unchanged additions from the last restore.');
      await refreshLocal();
    }catch{setExportStatus('Could not undo. Reopen and check for changes to imported records.')}
    finally{restoring.current=false;askRollback(false)}
  }

  const handleSignOutPress = async () => {
    if (authSubmitRef.current) return;
    authSubmitRef.current = true;
    try {
      setPassword('');
      setAuthFeedback(null);
      setEmail('');
      await signOut();
    } catch {
      setAuthFeedback('Could not sign out. Retry after checking the connection.');
    } finally {
      authSubmitRef.current = false;
    }
  };

  const handleOAuthSignIn = async (provider: 'google' | 'apple') => {
    if (authSubmitRef.current) return;
    setAuthFeedback(null);
    authSubmitRef.current = true;
    setAuthLoading(true);
    try {
      const err = await signInWithOAuth(provider);
      setPassword('');
      if (err) {
        setAuthFeedback(err);
      } else if (Platform.OS === 'web') {
        setAuthFeedback('Redirecting to sign in...');
      } else {
        setAuthFeedback('Signed in. Cloud sync active.');
      }
    } catch (err) {
      setAuthFeedback(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      authSubmitRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleAuthSubmit = async () => {
    if (authSubmitRef.current) return;
    setAuthFeedback(null);
    if (!email.trim() || password.length < 6) {
      setAuthFeedback('Enter email and password (min 6 characters).');
      return;
    }
    authSubmitRef.current = true;
    setAuthLoading(true);
    try {
      const err =
        authMode === 'signin'
          ? await signInWithEmail(email, password)
          : await signUpWithEmail(email, password);
      if (err) {
        setAuthFeedback(err);
      } else {
        setAuthFeedback(
          authMode === 'signup'
            ? 'Account created. Sign in or check your email if verification is enabled.'
            : 'Signed in. Cloud sync active.',
        );
        setPassword('');
      }
    } catch (err) {
      setAuthFeedback(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      authSubmitRef.current = false;
      setAuthLoading(false);
    }
  };

  const pageBg = inDesktopShell ? (theme.isDark ? '#000000' : '#F3F5F8') : theme.bg;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.container,
          inDesktopShell && { maxWidth: 920, width: '100%', alignSelf: 'center', paddingHorizontal: 28, paddingTop: 22 },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {!inDesktopShell ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to calculator"
              onPress={() => router.navigate('/')}
              style={{ width: 48, height: 48, justifyContent: 'center' }}
            >
              <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
            </Pressable>
          ) : null}
          <Text style={[styles.heading, { color: theme.textPrimary, flex: 1 }]}>
            {sectionTitle ||
              (insightsView === 'dashboard'
                ? 'Financial Dashboard'
                : 'Insights · ' + (activeWallet?.name ?? 'Wallet'))}
          </Text>
        </View>
        {!sectionTitle && (
          <View
            style={{
              flexDirection: 'row',
              backgroundColor: theme.surface,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 12,
              padding: 3,
              gap: 4,
            }}
          >
            {([
              ['dashboard', 'Global Dashboard'],
              ['wallet', activeWallet?.name ?? 'Wallet'],
            ] as const).map(([id, label]) => {
              const active = insightsView === id;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  aria-pressed={active}
                  onPress={() => setInsightsView(id)}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 9,
                    alignItems: 'center',
                    backgroundColor: active ? theme.accent : 'transparent',
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: active ? theme.onAccent : theme.textSecondary,
                      fontSize: 13,
                      fontWeight: '700',
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
        {!sectionTitle && insightsView === 'dashboard' && <GlobalDashboard />}
        {section === 'categories' && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <CategoryEditor />
          </View>
        )}
        {moneyToolSection && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MoneyTools
              section={moneyToolSection}
              onClose={() => router.replace('/')}
              onLoad={(draft) => {
                if (!wallets.some(w=>w.id===draft.walletId&&!w.archived&&!w.deletedAt&&w.userId===(user?.id??null))) return;
                setActiveWalletId(draft.walletId);
                writeDraft(draft.expression);
                editDraft({ walletId:draft.walletId, note:draft.note??'', category:draft.category, direction:draft.direction });
                draftRef.current.reset();
                setDraftLimited(false);
                router.replace('/');
              }}
            />
          </View>
        )}
        {!sectionTitle && insightsView === 'wallet' && (
          <>
            {/* Time-Range Selector */}
            <View style={styles.rangeRow}>
              {RANGE_OPTIONS.map((opt) => {
                const active = range === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    aria-pressed={active}
                    onPress={() => setRange(opt.id)}
                    style={[
                      styles.rangeChip,
                      {
                        backgroundColor: active ? theme.accent : theme.surface,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.onAccent : theme.textSecondary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {range === 'custom' && (
              <View style={styles.statsRow}>
                {(['From', 'To'] as const).map((label) => (
                  <TextInput
                    key={label}
                    accessibilityLabel={label + ' date'}
                    placeholder="YYYY-MM-DD"
                    value={label === 'From' ? start : end}
                    onChangeText={label === 'From' ? setStart : setEnd}
                    style={[
                      styles.input,
                      { color: theme.textPrimary, flex: 1, borderColor: theme.border },
                    ]}
                  />
                ))}
              </View>
            )}
            {range === 'custom' && !validCustom ? (
              <Text style={{ color: theme.expense }}>
                Enter valid dates in YYYY-MM-DD order ending no later than today.
              </Text>
            ) : (
              <>
                <Text style={{ color: theme.textSecondary }}>
                  {from} to {to} · {summary.days} {summary.days === 1 ? 'day' : 'days'}
                </Text>
                {/* SP-BUD-01: Optional Next Money-In & Fixed Costs Reserve card */}
                <NextMoneyInCard
                  wallet={activeWallet??undefined}
                  currencyCode={currency}
                  eligibleBalanceMinor={activeWallet ? computeWalletBalanceMinor(activeWallet.id, transactions) : summary.net}
                  todayIso={todayIso}
                  scopeLabel={activeWallet ? `${activeWallet.name} (${currency})` : `All wallets (${currency})`}
                />
                {/* Summary Cards */}
                <View style={styles.statsRow}>
                  <View
                    style={[
                      styles.statCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.statLabel, { color: theme.textMuted }]}>SPENT</Text>
                    <Text style={[styles.statValue, { color: theme.expense }]}>
                      {formatMinor(summary.totalExpense, currency, { hideZeroDecimals: true })}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.statLabel, { color: theme.textMuted }]}>{summary.refundIncome>0?'INCOME':'EARNED'}</Text>
                    <Text style={[styles.statValue, { color: theme.income }]}>
                      {formatMinor(summary.earnedIncome, currency, { hideZeroDecimals: true })}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  {(
                    [
                      ['Net income', summary.net],
                      ...(summary.refundIncome>0?([['Earned excluding refunds',summary.ordinaryIncome],['Refunds included',summary.refundIncome]] as const):[]),
                      ['Spent per day', summary.daily],
                      ['Highest expense', summary.highest],
                    ] as const
                  ).map(([label, value]) => (
                    <View key={label} style={styles.cardHeaderRow}>
                      <Text style={{ color: theme.textSecondary }}>{label}</Text>
                      <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                        {formatMinor(value, currency)}
                      </Text>
                    </View>
                  ))}
                  {range !== 'all' && (
                    <Text style={{ color: theme.textSecondary }}>
                      {summary.change === null
                        ? 'No previous spending to compare'
                        : 'Spending vs prior period · ' +
                          (summary.change > 0 ? '+' : '') +
                          summary.change +
                          '%'}
                    </Text>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    style={{ minHeight: 48, justifyContent: 'center' }}
                    onPress={() => save({showPace:!showPace})}
                  >
                    <Text style={{ color: actionText }}>
                      {showPace ? 'Hide' : 'Show'} recent pace
                    </Text>
                  </Pressable>
                  {showPace && (
                    <Text style={{ color: theme.textPrimary }}>
                      Last {burnRate.windowDays} days ·{' '}
                      {formatMinor(burnRate.avgDailySpendMinor, currency)} per day
                      {burnRate.projectedDaysLeft !== null
                        ? ` · ~${burnRate.projectedDaysLeft}d runway`
                        : ''}
                    </Text>
                  )}
                  {streak && (
                    <Text style={{ color: theme.textSecondary }}>
                      Under budget · {streak.days} consecutive days
                    </Text>
                  )}
                </View>
                {comparisons.length > 1 && (
                  <View
                    style={[
                      styles.card,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Spending by wallet
                    </Text>
                    {comparisons.map(({ wallet, totals }) => (
                      <View key={wallet.id} style={styles.cardHeaderRow}>
                        <Text style={{ color: theme.textSecondary, flex: 1 }}>{wallet.name}</Text>
                        <Text style={{ color: theme.textPrimary }}>
                          {formatMinor(totals.totalExpense, wallet.currencyCode)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
                {/* Selected trend */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.cardHeaderRow}>
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                      Spending · {dailySeries[0]?.dateIso} to {to}
                    </Text>
                  </View>

                  <View style={styles.chartRow}>
                    {dailySeries.map((pt) => {
                      const heightPct =
                        pt.expenseMinor > 0
                          ? Math.max(12, Math.round((pt.expenseMinor / maxDailySpend) * 100))
                          : 4;
                      const isTodayBar = pt.dateIso === todayIso;
                      return (
                        <View
                          key={pt.dateIso}
                          style={styles.barCol}
                          accessible
                          accessibilityLabel={
                            pt.dateIso + ' ' + formatMinor(pt.expenseMinor, currency)
                          }
                        >
                          <View
                            style={[
                              styles.barContainer,
                              { backgroundColor: theme.surfaceElevated },
                            ]}
                          >
                            <View
                              style={[
                                styles.barColumnFill,
                                {
                                  height: `${heightPct}%`,
                                  backgroundColor:
                                    pt.expenseMinor === 0
                                      ? theme.border
                                      : isTodayBar
                                        ? theme.expense
                                        : theme.accent,
                                },
                              ]}
                            />
                          </View>
                          <Text
                            style={{
                              color: isTodayBar ? theme.textPrimary : theme.textMuted,
                              fontSize: 10,
                              fontWeight: isTodayBar ? '800' : '600',
                            }}
                          >
                            {pt.shortLabel}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* Category Breakdown */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Expense Breakdown
                  </Text>
                  {categories.length === 0 ? (
                    <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                      No expenses in this period yet.
                    </Text>
                  ) : (
                    categories.map((cat) => (
                      <Pressable
                        key={cat.category}
                        accessibilityRole="button"
                        accessibilityLabel={'View ' + cat.category + ' expenses'}
                        style={[styles.catItem, { minHeight: 48 }]}
                        accessibilityState={{ expanded: expandedCategory === cat.category }}
                        onPress={() =>
                          setExpandedCategory(expandedCategory === cat.category ? '' : cat.category)
                        }
                      >
                        <View style={styles.catHeader}>
                          <Text style={[styles.catName, { color: theme.textPrimary }]}>
                            {cat.category} ({cat.count})
                          </Text>
                          <Text style={[styles.catAmount, { color: theme.textSecondary }]}>
                            {formatMinor(cat.totalMinor, currency, { hideZeroDecimals: true })} ·{' '}
                            {cat.sharePercent}%
                          </Text>
                        </View>
                        <View style={[styles.barTrack, { backgroundColor: theme.surfaceElevated }]}>
                          <View
                            style={[
                              styles.barFill,
                              {
                                backgroundColor: theme.accent,
                                width: `${Math.max(4, cat.sharePercent)}%`,
                              },
                            ]}
                          />
                        </View>
                        {expandedCategory === cat.category &&
                          summary.current
                            .filter(
                              (t) =>
                                t.type === 'expense' && categoryName(t.category) === cat.category,
                            )
                            .map((t) => (
                              <Text
                                key={t.id}
                                style={{ color: theme.textSecondary, paddingVertical: 6 }}
                              >
                                {localDay(t)} ·{' '}
                                {formatMinor(t.amountMinor, currency)} {t.note}
                              </Text>
                            ))}
                      </Pressable>
                    ))
                  )}
                </View>
              </>
            )}
          </>
        )}

        {section === 'settings' && (
          <>
            {/* Card 1: Appearance & Preferences */}
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Appearance</Text>

              <View style={styles.rangeRow}>
                {THEME_OPTIONS.map((opt) => {
                  const active = preference === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      aria-pressed={active}
                      onPress={() => setPreference(opt.id)}
                      style={[
                        styles.rangeChip,
                        {
                          flex: 1,
                          alignItems: 'center',
                          backgroundColor: active ? theme.accent : theme.surfaceElevated,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? theme.onAccent : theme.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 2 }} />
              <AppearancePicker />
              <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 2 }} />
              <PreferencesForm />
            </View>

            {/* Card 2: Security (PIN Lock with current-PIN verification) */}
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Security</Text>

              <View style={styles.cardHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '700' }}>
                    App PIN Lock (4-Digit)
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {pinEnabled
                      ? 'Active · Locks automatically when you leave the app.'
                      : 'Protect your ledger with a 4-digit local PIN.'}
                  </Text>
                </View>
                {pinEnabled ? (
                  <Pressable
                    onPress={() => {
                      setShowPinDisable((v) => !v);
                      setConfirmDisablePin('');
                      setPinStatus(null);
                    }}
                  >
                    <Text style={{ color: theme.expense, fontSize: 13, fontWeight: '700' }}>
                      {showPinDisable ? 'Cancel' : 'Disable'}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    onPress={() => {
                      setShowPinSetup((v) => !v);
                      setPinStatus(null);
                    }}
                  >
                    <Text style={{ color: actionText, fontSize: 13, fontWeight: '700' }}>
                      {showPinSetup ? 'Cancel' : 'Set PIN'}
                    </Text>
                  </Pressable>
                )}
              </View>

              {showPinSetup ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={newPin}
                      onChangeText={setNewPin}
                      placeholder="New 4-digit PIN"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={4}
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          backgroundColor: theme.surfaceElevated,
                          color: theme.textPrimary,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                    <TextInput
                      value={confirmNewPin}
                      onChangeText={setConfirmNewPin}
                      placeholder="Confirm PIN"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="number-pad"
                      secureTextEntry
                      maxLength={4}
                      style={[
                        styles.input,
                        {
                          flex: 1,
                          backgroundColor: theme.surfaceElevated,
                          color: theme.textPrimary,
                          borderColor: theme.border,
                        },
                      ]}
                    />
                  </View>
                  <Pressable
                    onPress={() => void handleSavePin()}
                    style={[
                      styles.btn,
                      { paddingHorizontal: 18, backgroundColor: theme.accent },
                    ]}
                  >
                    <Text style={[styles.btnText,{color:theme.onAccent}]}>Save 4-Digit PIN</Text>
                  </Pressable>
                </View>
              ) : null}

              {pinEnabled && Platform.OS !== 'web' ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTopWidth: 1,
                    borderColor: theme.border,
                    paddingTop: 10,
                    marginTop: 4,
                  }}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                      Fingerprint / Biometric Unlock
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {bioAvailable
                        ? 'Unlock Spendivity faster with fingerprint or face unlock.'
                        : 'Enroll fingerprint in device settings to enable.'}
                    </Text>
                  </View>
                  <Switch
                    value={Boolean(biometricUnlock && bioAvailable)}
                    disabled={!bioAvailable}
                    onValueChange={(v) => void handleToggleBiometric(v)}
                    trackColor={{ false: theme.border, true: theme.accent }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              ) : null}

              {showPinDisable ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={confirmDisablePin}
                    onChangeText={setConfirmDisablePin}
                    placeholder="Enter current PIN"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="number-pad"
                    secureTextEntry
                    maxLength={4}
                    style={[
                      styles.input,
                      {
                        flex: 1,
                        backgroundColor: theme.surfaceElevated,
                        color: theme.textPrimary,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  <Pressable
                    onPress={() => void handleDisablePin()}
                    style={[
                      styles.btn,
                      { flex: 0, paddingHorizontal: 16, backgroundColor: theme.expense },
                    ]}
                  >
                    <Text style={styles.btnText}>Confirm</Text>
                  </Pressable>
                </View>
              ) : null}

              {pinStatus ? (
                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{pinStatus}</Text>
              ) : null}
            </View>

            {/* Card 3: Data, Sync & About */}
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Data & Account</Text>
              <Pressable
                onPress={() => router.setParams({ section: 'dashboard' })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                  Global Financial Dashboard
                </Text>
                <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => router.setParams({ section: 'export' })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                  Export & Backup Data (CSV / JSON)
                </Text>
                <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => router.setParams({ section: 'account' })}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                  Account & Cloud Sync
                </Text>
                <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
              </Pressable>
              <Pressable
                onPress={() => router.push('/privacy')}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderColor: theme.border,
                }}
              >
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                  Privacy Policy
                </Text>
                <Ionicons name="chevron-forward" size={17} color={theme.textMuted} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/about')}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: 10,
                  paddingBottom: 6,
                }}
              >
                <Text style={{ color: theme.accent, fontSize: 13.5, fontWeight: '700' }}>
                  About Spendivity &amp; Developer
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>v2.0.0-dev · Offline-First</Text>
              </Pressable>
            </View>
          </>
        )}
        {section === 'export' && (
          <View
            style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={{ color: theme.textPrimary }}>
              Your export contains private amounts, notes and wallet names. Store it securely.
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {([
                ['month', 'This Month'],
                ['90d', 'Last 90 Days'],
                ['all', 'All History'],
              ] as const).map(([id, label]) => {
                const active = csvRange === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => setCsvRange(id)}
                    style={{
                      flex: 1,
                      paddingVertical: 8,
                      borderRadius: 10,
                      borderWidth: 1,
                      alignItems: 'center',
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: active ? theme.accent : theme.border,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? theme.onAccent : theme.textSecondary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => void handleExport('csv')}
              style={[
                styles.exportBtn,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <Ionicons name="download-outline" size={17} color={theme.accent} />
              <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '700' }}>
                Export CSV ({csvTransactions.length}{' '}
                {csvTransactions.length === 1 ? 'entry' : 'entries'})
              </Text>
            </Pressable>
            <Text style={{ color: theme.textSecondary }}>
              Ledger JSON includes non-deleted wallets and transactions, plus saved goals (including goal reminders), lend/borrow, recurring rules and templates. Store privately. Fixed-cost plans, standalone custom reminders, category settings, app preferences, deleted rows and account details are not included.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleExport('json')}
              style={[
                styles.exportBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  minHeight: 48,
                },
              ]}
            >
              <Text style={{ color: theme.textPrimary, fontWeight: '600' }}>
                Save ledger backup (JSON)
              </Text>
            </Pressable>
            <CsvImportCard key={user?.id??'guest'} />
            {user ? (
              <Text style={{ color: theme.textSecondary }}>
                Restore is available only in offline guest mode.
              </Text>
            ) : (
              <>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Restore to this device
                </Text>
                <Text style={{ color: theme.textSecondary }}>
                  Back up current data first. Restore adds records to the guest ledger. It skips
                  exact matches and stops on conflicts. Up to 50,000 transactions per JSON backup; larger inputs may be rejected before preview.
                </Text>
                <TextInput
                  multiline
                  placeholder="Paste Spendivity JSON or CSV"
                  accessibilityLabel="Paste ledger backup"
                  placeholderTextColor={theme.textMuted}
                  value={rawBackup}
                  autoCorrect={false}
                  autoCapitalize="none"
                  spellCheck={false}
                  style={[
                    styles.input,
                    {
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      minHeight: 96,
                      maxHeight: 160,
                    },
                  ]}
                  onChangeText={(value) => {
                    setCsvRows(null);
                    setVerified(null);
                    if (value.length > BACKUP_MAX_CHARS) {
                      // Reject, never truncate into a deceptively valid partial backup.
                      setRawBackup('');
                      setExportStatus(new BackupLimitError().message);
                      return;
                    }
                    setRawBackup(value);
                    setExportStatus(null);
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  style={{ minHeight: 48, justifyContent: 'center' }}
                  onPress={previewBackup}
                >
                  <Text style={{ color: actionText }}>Preview data</Text>
                </Pressable>
                {csvRows && (
                  <>
                    <Text style={{ color: theme.textPrimary }}>
                      CSV preview · {csvRows.length} rows · {csvRows.filter((r) => !r.valid).length}{' '}
                      invalid
                    </Text>
                    <Text style={{ color: theme.textSecondary }}>
                      Use JSON to restore. CSV lacks the IDs needed to prevent duplicate entries.
                      Showing up to ten rows.
                    </Text>
                    {csvRows.slice(0, 10).map((row) => (
                      <Text
                        key={row.line}
                        style={{ color: row.valid ? theme.textPrimary : theme.expense }}
                      >
                        {row.valid
                          ? [
                              row.date,
                              row.type,
                              row.wallet,
                              row.category,
                              formatMinor(row.amountMinor ?? 0, row.currency),
                              row.note,
                            ].join(' · ')
                          : 'Invalid record ' + row.line}
                      </Text>
                    ))}
                  </>
                )}
                {canRollback&&<View>
                  <Pressable accessibilityRole="button" onPress={()=>void rollback()} style={{minHeight:48,justifyContent:'center'}}><Text style={{color:theme.expense}}>{confirmRollback?'Confirm removal of last restored additions':'Undo last guest restore'}</Text></Pressable>
                  {confirmRollback&&<Pressable onPress={()=>askRollback(false)} style={{minHeight:48}}><Text style={{color:theme.textPrimary}}>Cancel</Text></Pressable>}
                </View>}
                {verified && (
                  <>
                    <Text style={{ color: theme.textPrimary }}>
                      {verified.wallets.length} wallets · {verified.transactions.length} entries · {verified.plans.reduce((sum,p)=>sum+p.items.length,0)} plans
                    </Text>
                    {verified.wallets.map((w) => (
                      <Text key={w.id} style={{ color: theme.textSecondary }}>
                        {w.name} ·{' '}
                        {formatMinor(
                          computeWalletBalanceMinor(w.id, verified.transactions),
                          w.currencyCode,
                        )}
                      </Text>
                    ))}
                    <Pressable
                      accessibilityRole="button"
                      style={{ minHeight: 48, justifyContent: 'center' }}
                      onPress={() => void confirmRestore()}
                    >
                      <Text style={{ color: actionText, fontWeight: '700' }}>
                        Confirm guest restore
                      </Text>
                    </Pressable>
                  </>
                )}
              </>
            )}
            {exportStatus ? (
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{exportStatus}</Text>
            ) : null}
          </View>
        )}
        {section === 'account' && (
          <>
            <View
              style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                Supabase Multi-Device Sync
              </Text>

              {!isCloudConfigured ? (
                <Text style={{ color: theme.warning, fontSize: 13, lineHeight: 19 }}>
                  Offline mode. This installation saves data locally. Export a copy before clearing
                  app data.
                </Text>
              ) : user ? (
                <View style={{ gap: 10 }}>
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                    Signed in as{' '}
                    <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                      {user.email}
                    </Text>
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    Pending offline items: {pendingCount}
                    {pendingCount > 0
                      ? ' · Return to this account to finish syncing after sign-out.'
                      : ''}
                    {lastSyncedAt
                      ? ` · Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                      : ''}
                  </Text>
                  {authFeedback && (
                    <Text style={{ color: theme.textSecondary }}>{authFeedback}</Text>
                  )}
                  <ProfileCard />
                  <SyncConflictReview /><GuestImport/>{user.email&&<EmailActions email={user.email}/>}
                  {syncError ? (
                    <Text style={{ color: theme.expense, fontSize: 12 }}>{syncError}</Text>
                  ) : null}

                  <View style={styles.btnRow}>
                    <Pressable
                      onPress={() => void syncNow()}
                      disabled={syncState === 'syncing'}
                      style={[styles.btn, { backgroundColor: theme.accent }]}
                    >
                      {syncState === 'syncing' ? (
                        <ActivityIndicator color={theme.onAccent} size="small" />
                      ) : (
                        <Text style={[styles.btnText,{color:theme.onAccent}]}>Sync Now</Text>
                      )}
                    </Pressable>
                    <Pressable
                      onPress={handleSignOutPress}
                      style={[styles.btn, { backgroundColor: theme.surfaceElevated }]}
                    >
                      <Text style={[styles.btnText, { color: theme.textPrimary }]}>Sign Out</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                    Sign in to access cloud records. Guest records stay on this device.
                  </Text>
                  <View style={styles.btnRow}>
                    <Pressable
                      onPress={() => void handleOAuthSignIn('google')}
                      disabled={authLoading}
                      style={[
                        styles.oauthSmallBtn,
                        { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                      ]}
                    >
                      <Ionicons name="logo-google" size={16} color={theme.textPrimary} />
                      <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                        {isAppleAuthEnabled ? 'Google' : 'Continue with Google'}
                      </Text>
                    </Pressable>
                    {isAppleAuthEnabled ? (
                      <Pressable
                        onPress={() => void handleOAuthSignIn('apple')}
                        disabled={authLoading}
                        style={[
                          styles.oauthSmallBtn,
                          { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                        ]}
                      >
                        <Ionicons name="logo-apple" size={17} color={theme.textPrimary} />
                        <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                          Apple
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="Email"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.surfaceElevated,
                        color: theme.textPrimary,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    placeholderTextColor={theme.textMuted}
                    secureTextEntry
                    style={[
                      styles.input,
                      {
                        backgroundColor: theme.surfaceElevated,
                        color: theme.textPrimary,
                        borderColor: theme.border,
                      },
                    ]}
                  />
                  {authFeedback ? (
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{authFeedback}</Text>
                  ) : null}
                  <Pressable
                    onPress={() => void handleAuthSubmit()}
                    disabled={authLoading}
                    style={[styles.btn, { backgroundColor: theme.accent }]}
                  >
                    {authLoading ? (
                      <ActivityIndicator color={theme.onAccent} size="small" />
                    ) : (
                      <Text style={[styles.btnText,{color:theme.onAccent}]}>
                        {authMode === 'signin' ? 'Sign In & Sync' : 'Create Cloud Account'}
                      </Text>
                    )}
                  </Pressable>
                  <EmailActions email={email}/>
                  <Pressable
                    onPress={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
                    style={{ alignItems: 'center', paddingVertical: 4 }}
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {authMode === 'signin'
                        ? 'New here? Create account'
                        : 'Already have an account? Sign in'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 14, paddingBottom: 32 },
  heading: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  rangeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  rangeChip: {
    paddingHorizontal: 9,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
  },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, borderRadius: 14, borderWidth: 1, padding: 14, gap: 4 },
  statLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  statValue: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 12 },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  cardTitle: { fontSize: 16, fontWeight: '700' },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 96,
    gap: 8,
    paddingTop: 6,
  },
  barCol: { flex: 1, alignItems: 'center', gap: 5, height: '100%' },
  barContainer: {
    flex: 1,
    width: '100%',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barColumnFill: { width: '100%', borderRadius: 6 },
  catItem: { gap: 5 },
  catHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  catName: { fontSize: 13, fontWeight: '600' },
  catAmount: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  barTrack: { height: 7, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 7, borderRadius: 4 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  btnRow: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  oauthSmallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 11,
  },
});
