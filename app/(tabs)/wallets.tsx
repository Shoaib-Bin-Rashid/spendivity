import {useDesktopShell} from '@/components/DesktopShell';
import {endOfMonth} from '@/domain/periods';
import {
  defaultWalletCardConfig,
  EXTRA_CURRENCIES,
  PRIMARY_CURRENCIES,
  resolveWalletCardConfig,
  usePreferences,
  type WalletCardConfig,
} from '@/components/Preferences';
import {dayInZone,instantInZone} from '@/domain/calendar';
import {router,useLocalSearchParams} from 'expo-router';
import {generateUuidV4} from '@/domain/types';
import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getSyncMeta } from '@/data/sqlite';
import { computeWalletMetrics } from '@/domain/ledger';
import {
  addDaysToIsoDate,
  formatMinor,
  isValidCalendarIsoDate,
  parseAmountToMinor,
  toLocalIsoDate,
} from '@/domain/money';
import { outstanding, PlanningSchema } from '@/domain/planning';
import { parseTransferField,prepareTransfer } from '@/domain/transfer';
import { WALLET_KIND_LABELS, type Wallet, type WalletKind } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import {
  resolveWalletColor,
  WALLET_COLOR_IDS,
  WALLET_COLOR_THEMES,
  type WalletColorId,
} from '@/theme/walletColors';

const WALLET_KINDS: readonly WalletKind[] = ['main', 'cash', 'bank', 'bkash', 'nagad', 'custom'];

export default function WalletsScreen() {
  const theme = useSpendlyTheme();
  const inDesktopShell = useDesktopShell();
  const {
    value: { currency, mask, walletColors, walletConfigs },
    save: savePrefs,
  } = usePreferences();
  const [newCurrency, setCurrency] = useState<string>(currency);
  const [newHasBudgetEnd, setNewHasBudgetEnd] = useState(true);
  const [newAccountNumber, setNewAccountNumber] = useState('');
  const [editColorDraft, setEditColorDraft] = useState<WalletColorId | null>(null);
  const [editCfgDraft, setEditCfgDraft] = useState<WalletCardConfig | null>(null);
  const currencyOptions = React.useMemo(
    () =>
      Array.from(
        new Set([currency, newCurrency, ...PRIMARY_CURRENCIES, ...EXTRA_CURRENCIES])
      ).filter(Boolean),
    [currency, newCurrency]
  );
  React.useEffect(() => {
    setCurrency(currency);
  }, [currency]);
  const {
    user,
    todayIso,
    wallets,allWallets,
    transactions,
    activeWalletId,
    setActiveWalletId,
    createWallet,
    updateWallet,
    updateWalletDuration,
    deleteWallet,
    addTransaction,
  } = useSpendly();

  const [debtByCurrency, setDebtByCurrency] = useState<
    Record<string, { receivables: number; payables: number }>
  >({});

  React.useEffect(() => {
    let alive = true;
    const owner = user?.id ?? 'guest';
    async function loadDebts() {
      const map: Record<string, { receivables: number; payables: number }> = {};
      for (const w of wallets) {
        const key = ['plans_v1', owner, w.id, w.currencyCode, 'debt'].join('_');
        try {
          const raw = await getSyncMeta(key);
          if (!raw) continue;
          const parsed = PlanningSchema.safeParse(JSON.parse(raw));
          if (!parsed.success) continue;
          const bucket = map[w.currencyCode] ?? { receivables: 0, payables: 0 };
          for (const plan of parsed.data) {
            if (plan.kind !== 'debt') continue;
            const rem = outstanding(plan);
            if (rem <= 0) continue;
            if (plan.direction === 'lent') bucket.receivables += rem;
            else bucket.payables += rem;
          }
          map[w.currencyCode] = bucket;
        } catch {
          // Ignore malformed local plan
        }
      }
      if (alive) setDebtByCurrency(map);
    }
    void loadDebts();
    return () => {
      alive = false;
    };
  }, [user?.id, wallets, transactions.length]);

  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);
  const [editName, setEditName] = useState('');
  const [editKind, setEditKind] = useState<WalletKind>('main');
  const [editCurrency, setEditCurrency] = useState('BDT');
  const [editStartDate, setEditStartDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editWalletError, setEditWalletError] = useState<string | null>(null);
  const [savingWallet, setSavingWallet] = useState(false);
  const editWalletRef = useRef(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WalletKind>('cash');
  const [balanceText, setBalanceText] = useState('');
  const [durationText, setDurationText] = useState('30');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const createRef = useRef(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [fromWalletId, setFromWalletId] = useState<string>(wallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState<string>(wallets[1]?.id ?? '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferFeeText,setTransferFeeText]=useState('');
  const [transferFeeWalletId,setTransferFeeWalletId]=useState('');
  const [showFeeWalletPicker,setShowFeeWalletPicker]=useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferring, setTransferring] = useState(false);
  const transferRef = useRef(false);
  const transferSource=wallets.find(w=>w.id===fromWalletId);
  const transferTargets=wallets.filter(w=>w.id!==fromWalletId&&w.currencyCode===transferSource?.currencyCode);
  const transferDestination=transferTargets.find(w=>w.id===toWalletId);
  const transferFeeWallets=wallets.filter(w=>w.currencyCode===transferSource?.currencyCode);
  const transferFeeWallet=transferFeeWallets.find(w=>w.id===transferFeeWalletId)??transferSource;
  const transferFeeMinor=parseTransferField(transferFeeText,true)?.minor??0;
  const transferPreview=(()=>{try{return prepareTransfer(transferSource,transferDestination,transferFeeWallet,transferAmount,transferFeeText);}catch{return null;}})();

  const [renew,setRenew]=useState(false);
  const [adjustingWallet, setAdjustingWallet] = useState<Wallet | null>(null);
  const [actualBalanceInput, setActualBalanceInput] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSaving, setAdjustSaving] = useState(false);
  const adjustmentId=useRef('');
  const openEditWalletModal = (w: Wallet) => {
    setRenew(false);
    setEditingWallet(w);
    setEditName(w.name);
    setEditKind(w.kind);
    setEditCurrency(w.currencyCode);
    setEditStartDate(w.budgetStartDate);
    setEditEndDate(w.budgetEndDate);
    setEditColorDraft(resolveWalletColor(w.id, w.kind, walletColors).id);
    setEditCfgDraft(resolveWalletCardConfig(w.id, w.kind, walletConfigs));
    setEditWalletError(null);
  };

  const handleSaveWalletEdit = async () => {
    if (!editingWallet || editWalletRef.current) return;
    setEditWalletError(null);

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditWalletError('Wallet name cannot be empty.');
      return;
    }
    const start = editStartDate.trim();
    const end = editEndDate.trim();
    if (!isValidCalendarIsoDate(start) || !isValidCalendarIsoDate(end)) {
      setEditWalletError('Enter real calendar dates (YYYY-MM-DD).');
      return;
    }
    if (end < start) {
      setEditWalletError('End date cannot be earlier than start date.');
      return;
    }

    editWalletRef.current = true;
    setSavingWallet(true);
    try {
      await updateWallet(editingWallet.id, {
        name: trimmedName,expectedUpdatedAt:editingWallet.updatedAt,renew,
        kind: editKind,
        currencyCode: editCurrency,
        budgetStartDate: start,
        budgetEndDate: end,
      });
      const prefPatch: Partial<{
        walletColors: Record<string, WalletColorId>;
        walletConfigs: Record<string, WalletCardConfig>;
      }> = {};
      if (editColorDraft) {
        prefPatch.walletColors = { ...walletColors, [editingWallet.id]: editColorDraft };
      }
      if (editCfgDraft) {
        prefPatch.walletConfigs = {
          ...walletConfigs,
          [editingWallet.id]: {
            ...editCfgDraft,
            accountNumber: editCfgDraft.accountNumber.trim().slice(0, 40),
          },
        };
      }
      if (prefPatch.walletColors || prefPatch.walletConfigs) {
        savePrefs(prefPatch);
      }
      setEditingWallet(null);
    } catch (err) {
      setEditWalletError(err instanceof Error ? err.message : 'Could not update wallet.');
    } finally {
      editWalletRef.current = false;
      setSavingWallet(false);
    }
  };

  const openCreateModal = () => {
    setFormError(null);
    setName('');
    setBalanceText('');
    setDurationText('30');
    setCurrency(currency);setCreateOpen(true);
  };

  const [transferDate,setTransferDate]=useState(todayIso);
  const [notice,setNotice]=useState('');
  const transferId=useRef('');
  const {action}=useLocalSearchParams<{action?:string}>();
  const openTransferModal = () => {
    transferId.current=generateUuidV4();
    setTransferDate(todayIso);
    setTransferError(null);
    setTransferAmount('');
    setTransferNote('');
    setTransferFeeText('');
    setShowFeeWalletPicker(false);
    const source=wallets.find(w=>w.id===activeWalletId)??wallets[0];
    setFromWalletId(source?.id ?? '');
    setToWalletId(wallets.find(w=>w.id!==source?.id&&w.currencyCode===source?.currencyCode)?.id ?? '');
    setTransferFeeWalletId(source?.id??'');
    setTransferOpen(true);
  };

  React.useEffect(()=>{
    if(!action) return;
    if(action==='Transfers'){
      if(wallets.length>1) openTransferModal();
      else setNotice('Create a second wallet in the same currency to transfer.');
    }else if(action==='Budgets'){
      const wallet=wallets.find(w=>w.id===activeWalletId);
      if(wallet)openEditWalletModal(wallet);
    }
    router.setParams({action:undefined});
  },[action]);
  const handleCreateWallet = async () => {
    if (createRef.current) return;
    setFormError(null);
    const minor = balanceText.trim() ? parseAmountToMinor(balanceText) : 0;
    if (minor === null) {
      setFormError('Enter a valid starting balance.');
      return;
    }
    const days = newHasBudgetEnd ? Number(durationText) : 30;
    if (newHasBudgetEnd && (!Number.isInteger(days) || days < 1 || days > 365)) {
      setFormError('Duration must be between 1 and 365 days.');
      return;
    }

    createRef.current = true;
    setCreating(true);
    try {
      const created = await createWallet({
        name: name.trim() || WALLET_KIND_LABELS[kind],
        kind,
        currencyCode: newCurrency,
        initialBalanceMinor: minor,
        durationDays: days,
      });
      const baseCfg = defaultWalletCardConfig(kind);
      const nextCfg: WalletCardConfig = {
        ...baseCfg,
        hasBudgetEnd: newHasBudgetEnd,
        accountNumber: newAccountNumber.trim().slice(0, 40),
        rightStat: newHasBudgetEnd ? 'daily_budget' : 'month_income',
      };
      savePrefs({ walletConfigs: { ...walletConfigs, [created.id]: nextCfg } });
      setNewAccountNumber('');
      setCreateOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not create wallet.');
    } finally {
      createRef.current = false;
      setCreating(false);
    }
  };

  const handleTransfer = async () => {
    if (transferRef.current) return;
    setTransferError(null);
    const fromWallet = wallets.find((w) => w.id === fromWalletId);
    const toWallet = wallets.find((w) => w.id === toWalletId);
    if (!fromWallet || !toWallet || fromWalletId === toWalletId) {
      setTransferError('Choose two different active wallets.');
      return;
    }
    if (fromWallet.currencyCode !== toWallet.currencyCode) {
      setTransferError(
        `Transfers require matching currencies (${fromWallet.currencyCode} vs ${toWallet.currencyCode}).`
      );
      return;
    }
    transferRef.current = true;
    setTransferring(true);
    try {
      const plan=prepareTransfer(fromWallet,toWallet,transferFeeWallet,transferAmount,transferFeeText);
      const now=new Date().toISOString();
      const when=transferDate===dayInZone(now,fromWallet.timeZone)?now:instantInZone(transferDate+' 12:00',fromWallet.timeZone);
      const involved=[fromWallet,toWallet,...(plan.effectiveFeeWalletId&&transferFeeWallet?[transferFeeWallet]:[])];
      if(!when||Date.parse(when)>Date.now()||involved.some(w=>dayInZone(when,w.timeZone)<dayInZone(w.createdAt,w.timeZone)))throw Error('Choose a valid date when all selected wallets existed, through today.');
      await addTransaction({
        draftId:transferId.current,
        occurredAt:when,
        walletId: fromWalletId,
        transferWalletId: toWalletId,
        type: 'transfer',
        amountMinor: plan.amount.minor,
        expression:plan.amount.expression,
        category: 'Transfer',
        note: transferNote.trim() || 'Wallet transfer',
        transferFee:plan.effectiveFeeWalletId?{walletId:plan.effectiveFeeWalletId,amountMinor:plan.fee.minor,expression:plan.fee.expression}:undefined,
      });
      setTransferOpen(false);
    } catch (err) {
      setTransferError(err instanceof Error ? err.message : 'Transfer failed.');
    } finally {
      transferRef.current = false;
      setTransferring(false);
    }
  };

  async function changeWallet(w:Wallet,change:{archived?:boolean;sortRank?:number}){
    try{await updateWallet(w.id,{...change,expectedUpdatedAt:w.updatedAt});setNotice('')}
    catch(err){setNotice(err instanceof Error?err.message:'Unable to update wallet.')}
  }
  function openAdjustModal(w: Wallet) {
    const currentMinor = computeWalletMetrics(w, transactions, todayIso).balanceMinor;
    setAdjustingWallet(w);
    setActualBalanceInput(
      formatMinor(currentMinor, w.currencyCode, { includeCurrency: false, hideZeroDecimals: true }).replace(/,/g, '')
    );
    setAdjustError(null);
    adjustmentId.current = generateUuidV4();
  }

  async function commitAdjustment(asMissedExpense: boolean) {
    if (adjustSaving || !adjustingWallet) return;
    setAdjustError(null);
    const trimmed = actualBalanceInput.trim();
    const isNeg = trimmed.startsWith('-');
    const absMinor = parseAmountToMinor(isNeg ? trimmed.slice(1) : trimmed);
    if (absMinor === null) {
      setAdjustError('Enter a valid balance amount (e.g. 1100 or 0).');
      return;
    }
    const targetMinor = isNeg ? -absMinor : absMinor;
    const currentMinor = computeWalletMetrics(adjustingWallet, transactions, todayIso).balanceMinor;
    const diffMinor = targetMinor - currentMinor;
    if (diffMinor === 0) {
      setAdjustError('Balance already matches your wallet.');
      return;
    }
    const increase = diffMinor > 0;
    const absDiff = Math.abs(diffMinor);
    setAdjustSaving(true);
    try {
      await addTransaction({
        walletId: adjustingWallet.id,
        type: increase ? 'income' : 'expense',
        amountMinor: absDiff,
        draftId: adjustmentId.current,
        category:
          !increase && asMissedExpense
            ? 'Other'
            : 'Balance adjustment · ' + (increase ? 'Increase' : 'Decrease'),
        note: !increase && asMissedExpense ? 'Missed expense (Balance check)' : 'Balance adjustment',
      });
      setAdjustingWallet(null);
      setNotice(
        !increase && asMissedExpense
          ? 'Missed expense recorded in History.'
          : 'Balance adjusted in History.'
      );
    } catch {
      setAdjustError('Could not save adjustment. Check History before retrying.');
    } finally {
      setAdjustSaving(false);
    }
  }
  function selectPeriod(w:Wallet,days:number){
    const today=dayInZone(new Date().toISOString(),w.timeZone);
    setEditStartDate(today);
    setEditEndDate(days?addDaysToIsoDate(today,days-1):endOfMonth(today));
    setRenew(true);
  }
  const confirmDeleteWallet = (walletId: string, walletName: string) => {
    if (wallets.length <= 1) {
      Alert.alert('Cannot delete', 'Keep at least one active wallet.');
      return;
    }
    if(transactions.some(x=>x.walletId===walletId||x.transferWalletId===walletId)){
      setNotice('Wallet history is protected. Only empty wallets can be removed.');return;
    }
    const remove=()=>void deleteWallet(walletId).catch(()=>setNotice('Unable to remove this wallet.'));
    if(Platform.OS==='web'){
      if(window.confirm('Remove empty wallet '+walletName+'?'))remove();
      return;
    }
    Alert.alert(
      'Delete Wallet',
      `Delete "${walletName}" if empty? This will sync across devices.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: remove,
        },
      ]
    );
  };

  async function swapWalletOrder(index: number, delta: -1 | 1) {
    const targetIdx = index + delta;
    const current = wallets[index];
    const neighbor = wallets[targetIdx];
    if (!current || !neighbor) return;
    const ordered = wallets.map((w, idx) => ({ id: w.id, rank: idx * 10 }));
    const a = ordered[index];
    const b = ordered[targetIdx];
    if (!a || !b) return;
    const tmp = a.rank;
    a.rank = b.rank;
    b.rank = tmp;
    await Promise.all(
      ordered.map((item) => updateWallet(item.id, { sortRank: item.rank }).catch(() => undefined))
    );
  }

  function setWalletColor(walletId: string, colorId: WalletColorId) {
    savePrefs({ walletColors: { ...walletColors, [walletId]: colorId } });
  }

  function updateWalletConfig(walletId: string, kindVal: WalletKind, patch: Partial<WalletCardConfig>) {
    const current = resolveWalletCardConfig(walletId, kindVal, walletConfigs);
    const merged: WalletCardConfig = { ...current, ...patch };
    savePrefs({ walletConfigs: { ...walletConfigs, [walletId]: merged } });
  }

  const pageBg = inDesktopShell ? (theme.isDark ? '#000000' : '#F3F5F8') : theme.bg;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          inDesktopShell && { maxWidth: 920, width: '100%', alignSelf: 'center', paddingHorizontal: 28, paddingTop: 22 },
        ]}
      >
        {!inDesktopShell ? (
          <Pressable accessibilityRole="button" onPress={()=>router.navigate('/')} style={{minHeight:48,justifyContent:'center'}}><Text style={{color:theme.textPrimary}}>‹ Calculator</Text></Pressable>
        ) : null}
        {!!notice&&<Pressable onPress={()=>setNotice('')}><Text style={{color:theme.textPrimary}}>{notice} · Dismiss</Text></Pressable>}
        <View style={styles.headerRow}>
          <Text style={[styles.heading, { color: theme.textPrimary }]}>Wallets</Text>
          <View style={styles.headerActions}>
            {wallets.length >= 2 ? (
              <Pressable
                onPress={openTransferModal}
                style={[styles.iconBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
              >
                <Ionicons name="swap-horizontal-outline" size={16} color={theme.textPrimary} />
                <Text style={[styles.iconBtnText, { color: theme.textPrimary }]}>Transfer</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={openCreateModal}
              style={[styles.iconBtn, { backgroundColor: theme.accent, borderColor: theme.accent }]}
            >
              <Ionicons name="add" size={18} color="#FFFFFF" />
              <Text style={[styles.iconBtnText, { color: '#FFFFFF' }]}>New</Text>
            </Pressable>
          </View>
        </View>

        {wallets.map((w, idx) => {
          const metrics = computeWalletMetrics(w, transactions, dayInZone(new Date().toISOString(), w.timeZone));
          const isActive = w.id === activeWalletId;
          const wColor = resolveWalletColor(w.id, w.kind, walletColors, idx);
          const cfg = resolveWalletCardConfig(w.id, w.kind, walletConfigs);
          return (
            <Pressable
              key={w.id}
              onPress={() => {
                setActiveWalletId(w.id);
                router.navigate('/');
              }}
              style={[
                styles.walletCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: isActive ? wColor.swatch : theme.border,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 6,
                        backgroundColor: wColor.swatch,
                      }}
                    />
                    <Text style={[styles.walletName, { color: theme.textPrimary }]}>{w.name}</Text>
                  </View>
                  <Text style={[styles.walletMeta, { color: theme.textMuted }]}>
                    {WALLET_KIND_LABELS[w.kind]}
                    {cfg.accountNumber ? ` · ${cfg.accountNumber}` : ''}
                    {cfg.hasBudgetEnd ? ` · Ends ${w.budgetEndDate}` : ' · No budget end'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  {isActive ? (
                    <View style={[styles.activeTag, { backgroundColor: wColor.cardBg }]}>
                      <Text style={{ color: wColor.ink, fontSize: 11, fontWeight: '700' }}>
                        Active
                      </Text>
                    </View>
                  ) : null}
                  {wallets.length > 1 ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        confirmDeleteWallet(w.id, w.name);
                      }}
                      hitSlop={8}
                    >
                      <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <Text style={[styles.walletBalance, { color: theme.textPrimary }]}>
                {mask ? '••••' : formatMinor(metrics.balanceMinor, w.currencyCode)}
              </Text>

              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
                {cfg.hasBudgetEnd
                  ? `${metrics.isPeriodEnded ? 'Period ended' : `${metrics.remainingDays}d left`} · Daily budget ${mask ? '••••' : formatMinor(metrics.avgDailyBudgetLeftMinor, w.currencyCode, { hideZeroDecimals: true })}`
                  : `Balance tracker · ${w.currencyCode}`}
              </Text>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                {wallets.length > 1 ? (
                  <>
                    <Pressable
                      accessibilityLabel={`Move ${w.name} up`}
                      disabled={idx === 0}
                      onPress={(e) => {
                        e.stopPropagation();
                        void swapWalletOrder(idx, -1);
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 10,
                        backgroundColor: theme.surfaceElevated,
                        opacity: idx === 0 ? 0.35 : 1,
                      }}
                    >
                      <Ionicons name="arrow-up-outline" size={15} color={theme.textPrimary} />
                    </Pressable>
                    <Pressable
                      accessibilityLabel={`Move ${w.name} down`}
                      disabled={idx === wallets.length - 1}
                      onPress={(e) => {
                        e.stopPropagation();
                        void swapWalletOrder(idx, 1);
                      }}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 7,
                        borderRadius: 10,
                        backgroundColor: theme.surfaceElevated,
                        opacity: idx === wallets.length - 1 ? 0.35 : 1,
                      }}
                    >
                      <Ionicons name="arrow-down-outline" size={15} color={theme.textPrimary} />
                    </Pressable>
                  </>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  onPress={(e) => {
                    e.stopPropagation();
                    openEditWalletModal(w);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: theme.surfaceElevated,
                  }}
                >
                  <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>Edit</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={(e) => {
                    e.stopPropagation();
                    openAdjustModal(w);
                  }}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: theme.surfaceElevated,
                  }}
                >
                  <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                    Adjust
                  </Text>
                </Pressable>

                {cfg.hasBudgetEnd ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={(e) => {
                      e.stopPropagation();
                      openEditWalletModal(w);
                      selectPeriod(w, 30);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 10,
                      backgroundColor: theme.surfaceElevated,
                    }}
                  >
                    <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      Renew
                    </Text>
                  </Pressable>
                ) : null}

                {wallets.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={(e) => {
                      e.stopPropagation();
                      void changeWallet(w, { archived: true });
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 10,
                      backgroundColor: theme.surfaceElevated,
                    }}
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
                      Archive
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
          );
        })}
        {allWallets.filter(w=>w.archived).map(w=><Pressable key={w.id} accessibilityRole="button" onPress={()=>void changeWallet(w,{archived:false})} style={{minHeight:48,padding:16,backgroundColor:theme.surface,borderRadius:16}}><Text style={{color:theme.textPrimary}}>Restore archived wallet · {w.name}</Text></Pressable>)}

        {/* Read-only Total Overview (dynamically calculated per currency, excluded from calculator & transfers) */}
        {wallets.length > 0 && (() => {
          const byCurrency = new Map<string, { totalMinor: number; items: { id: string; name: string; balanceMinor: number }[] }>();
          for (const w of wallets) {
            const metrics = computeWalletMetrics(w, transactions, todayIso);
            const bucket = byCurrency.get(w.currencyCode) ?? { totalMinor: 0, items: [] };
            bucket.totalMinor += metrics.balanceMinor;
            bucket.items.push({ id: w.id, name: w.name, balanceMinor: metrics.balanceMinor });
            byCurrency.set(w.currencyCode, bucket);
          }
          return (
            <View
              style={[
                styles.walletCard,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.border,
                  borderStyle: 'dashed',
                  marginTop: 4,
                  gap: 10,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="layers-outline" size={18} color={theme.accent} />
                  <View>
                    <Text style={[styles.walletName, { color: theme.textPrimary }]}>
                      Total Overview
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                      {wallets.length} active {wallets.length === 1 ? 'wallet' : 'wallets'} · Read-only summary
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.navigate({ pathname: '/analytics', params: { section: 'dashboard' } })
                  }
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                    backgroundColor: theme.surface,
                  }}
                >
                  <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>
                    Dashboard →
                  </Text>
                </Pressable>
              </View>

              {Array.from(byCurrency.entries()).map(([curr, bucket]) => {
                const debt = debtByCurrency[curr] ?? { receivables: 0, payables: 0 };
                const hasDebt = debt.receivables > 0 || debt.payables > 0;
                const netOwnMinor = bucket.totalMinor + debt.receivables - debt.payables;
                return (
                  <View key={curr} style={{ gap: 6 }}>
                    <View>
                      <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                        TOTAL WALLET CASH · {curr}
                      </Text>
                      <Text style={[styles.walletBalance, { color: theme.textPrimary }]}>
                        {mask ? '••••' : formatMinor(bucket.totalMinor, curr)}
                      </Text>
                    </View>
                    <View style={{ gap: 2 }}>
                      {bucket.items.map((it) => (
                        <View
                          key={it.id}
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>{it.name}</Text>
                          <Text
                            style={{
                              color: theme.textPrimary,
                              fontSize: 12.5,
                              fontWeight: '600',
                              fontVariant: ['tabular-nums'],
                            }}
                          >
                            {mask ? '••••' : formatMinor(it.balanceMinor, curr, { hideZeroDecimals: true })}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {hasDebt ? (
                      <View
                        style={{
                          borderTopWidth: 1,
                          borderColor: theme.border,
                          paddingTop: 8,
                          marginTop: 2,
                          gap: 4,
                        }}
                      >
                        {debt.receivables > 0 ? (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>
                              Receivable (Lent)
                            </Text>
                            <Text style={{ color: theme.income, fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                              +{mask ? '••••' : formatMinor(debt.receivables, curr, { hideZeroDecimals: true })}
                            </Text>
                          </View>
                        ) : null}
                        {debt.payables > 0 ? (
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                            <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>
                              Payable (Borrowed)
                            </Text>
                            <Text style={{ color: theme.expense, fontSize: 12.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                              −{mask ? '••••' : formatMinor(debt.payables, curr, { hideZeroDecimals: true })}
                            </Text>
                          </View>
                        ) : null}
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            paddingTop: 4,
                            borderTopWidth: 1,
                            borderColor: theme.border,
                          }}
                        >
                          <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                            Net Own Money
                          </Text>
                          <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                            {mask ? '••••' : formatMinor(netOwnMinor, curr, { hideZeroDecimals: true })}
                          </Text>
                        </View>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          );
        })()}
      </ScrollView>

      {/* Edit Wallet Modal */}
      <Modal
        visible={editingWallet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingWallet(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Edit Wallet</Text>

              {editingWallet ? (
                <>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Card Color</Text>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    {WALLET_COLOR_IDS.map((cid) => {
                      const cTheme = WALLET_COLOR_THEMES[cid];
                      const picked =
                        (editColorDraft ??
                          resolveWalletColor(editingWallet.id, editingWallet.kind, walletColors).id) ===
                        cid;
                      return (
                        <Pressable
                          key={cid}
                          accessibilityLabel={`Color ${cTheme.label}`}
                          onPress={() => setEditColorDraft(cid)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: cTheme.cardBg,
                            borderWidth: picked ? 2 : 1,
                            borderColor: picked ? cTheme.dotLight : 'transparent',
                          }}
                        >
                          <View
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              backgroundColor: cTheme.swatch,
                            }}
                          />
                          <Text style={{ color: cTheme.ink, fontSize: 12, fontWeight: '700' }}>
                            {cTheme.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Wallet Name</Text>
              <TextInput
                value={editName}
                onChangeText={setEditName}
                placeholder="Wallet name"
                placeholderTextColor={theme.textMuted}
                maxLength={60}
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Type</Text>
              <View style={styles.kindRow}>
                {WALLET_KINDS.map((k) => {
                  const active = editKind === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => setEditKind(k)}
                      style={[
                        styles.kindChip,
                        {
                          backgroundColor: active ? theme.accent : theme.surfaceElevated,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : theme.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {WALLET_KIND_LABELS[k]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Currency</Text>
              <View style={styles.kindRow}>
                {Array.from(new Set([editCurrency, ...currencyOptions])).map((code) => {
                  const active = editCurrency === code;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => setEditCurrency(code)}
                      style={[
                        styles.kindChip,
                        {
                          backgroundColor: active ? theme.accent : theme.surfaceElevated,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : theme.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {code}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {editingWallet ? (() => {
                const editCfg =
                  editCfgDraft ?? resolveWalletCardConfig(editingWallet.id, editKind, walletConfigs);
                const patchEditCfg = (patch: Partial<WalletCardConfig>) =>
                  setEditCfgDraft({ ...editCfg, ...patch });
                return (
                  <View style={{ gap: 10 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                      Account / Phone Number (Optional)
                    </Text>
                    <TextInput
                      value={editCfg.accountNumber}
                      onChangeText={(txt) => patchEditCfg({ accountNumber: txt })}
                      placeholder="e.g. Bank A/C, bKash / Nagad / Rocket"
                      placeholderTextColor={theme.textMuted}
                      maxLength={40}
                      style={[
                        styles.input,
                        { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                      ]}
                    />

                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
                      <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                        Set budget end date
                      </Text>
                      <Switch
                        value={editCfg.hasBudgetEnd}
                        onValueChange={(v) =>
                          patchEditCfg({
                            hasBudgetEnd: v,
                            rightStat: v ? 'daily_budget' : editCfg.rightStat === 'daily_budget' ? 'month_income' : editCfg.rightStat,
                          })
                        }
                        trackColor={{ false: theme.border, true: theme.accent }}
                        thumbColor="#FFFFFF"
                      />
                    </View>

                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Card Left Stat</Text>
                    <View style={styles.kindRow}>
                      {([
                        ['spent_today', 'Spent today'],
                        ['spent_month', 'Spent this month'],
                        ['none', 'Hide'],
                      ] as const).map(([val, lbl]) => {
                        const active = editCfg.leftStat === val;
                        return (
                          <Pressable
                            key={val}
                            onPress={() => patchEditCfg({ leftStat: val })}
                            style={[
                              styles.kindChip,
                              {
                                backgroundColor: active ? theme.accent : theme.surfaceElevated,
                                borderColor: active ? theme.accent : theme.border,
                              },
                            ]}
                          >
                            <Text style={{ color: active ? '#FFFFFF' : theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                              {lbl}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Card Right Stat</Text>
                    <View style={styles.kindRow}>
                      {([
                        ...(editCfg.hasBudgetEnd ? ([['daily_budget', 'Daily budget']] as const) : []),
                        ['month_income', 'Month income'],
                        ['none', 'Hide'],
                      ] as const).map(([val, lbl]) => {
                        const active = editCfg.rightStat === val;
                        return (
                          <Pressable
                            key={val}
                            onPress={() => patchEditCfg({ rightStat: val })}
                            style={[
                              styles.kindChip,
                              {
                                backgroundColor: active ? theme.accent : theme.surfaceElevated,
                                borderColor: active ? theme.accent : theme.border,
                              },
                            ]}
                          >
                            <Text style={{ color: active ? '#FFFFFF' : theme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                              {lbl}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>

                    {editCfg.hasBudgetEnd ? (
                      <>
                        <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                          {renew ? 'New period starts' : 'Budget Start'} (YYYY-MM-DD)
                        </Text>
                        <TextInput
                          value={editStartDate}
                          onChangeText={setEditStartDate}
                          maxLength={10}
                          style={[
                            styles.input,
                            { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                          ]}
                        />

                        <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                          Budget End (YYYY-MM-DD)
                        </Text>
                        <TextInput
                          value={editEndDate}
                          onChangeText={setEditEndDate}
                          maxLength={10}
                          style={[
                            styles.input,
                            { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                          ]}
                        />

                        <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                          Renew from today. Save Wallet confirms the dates.
                        </Text>
                        <View style={styles.kindRow}>
                          {[7, 15, 30, 0].map((days) => (
                            <Pressable
                              key={days}
                              style={{ padding: 12, minHeight: 44, backgroundColor: theme.keyBg, borderRadius: 12 }}
                              onPress={() => editingWallet && selectPeriod(editingWallet, days)}
                            >
                              <Text style={{ color: theme.textPrimary, fontWeight: '600' }}>
                                {days ? days + 'd' : 'Month end'}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </>
                    ) : null}
                  </View>
                );
              })() : null}
              {editingWallet?.periods?.map(p=><Text key={p.start} style={{color:theme.textSecondary}}>Previous · {p.start} to {p.end}</Text>)}
              {editWalletError ? (
                <Text style={{ color: theme.expense, fontSize: 13 }}>{editWalletError}</Text>
              ) : null}

              <View style={styles.modalBtnRow}>
                <Pressable
                  onPress={() => setEditingWallet(null)}
                  style={[styles.modalBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveWalletEdit()}
                  disabled={savingWallet}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: theme.accent, opacity: savingWallet ? 0.6 : 1 },
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {savingWallet ? 'Saving...' : 'Save Wallet'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Clean Actual-Balance Adjust Modal */}
      <Modal
        visible={adjustingWallet !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setAdjustingWallet(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {adjustingWallet ? (() => {
              const currentMinor = computeWalletMetrics(adjustingWallet, transactions, todayIso).balanceMinor;
              const trimmed = actualBalanceInput.trim();
              const isNeg = trimmed.startsWith('-');
              const parsedAbs = parseAmountToMinor(isNeg ? trimmed.slice(1) : trimmed);
              const targetMinor = parsedAbs === null ? null : isNeg ? -parsedAbs : parsedAbs;
              const diffMinor = targetMinor === null ? null : targetMinor - currentMinor;
              return (
                <View style={{ gap: 12 }}>
                  <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                    Adjust Balance · {adjustingWallet.name}
                  </Text>
                  <View
                    style={{
                      backgroundColor: theme.surfaceElevated,
                      borderRadius: 12,
                      padding: 12,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Current app balance</Text>
                    <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                      {formatMinor(currentMinor, adjustingWallet.currencyCode)}
                    </Text>
                  </View>

                  <View style={{ gap: 4 }}>
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                      Actual balance right now ({adjustingWallet.currencyCode})
                    </Text>
                    <TextInput
                      value={actualBalanceInput}
                      onChangeText={setActualBalanceInput}
                      keyboardType="decimal-pad"
                      placeholder="Enter actual amount"
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.surfaceElevated,
                          color: theme.textPrimary,
                          borderColor: theme.border,
                          fontSize: 18,
                          fontWeight: '700',
                        },
                      ]}
                    />
                  </View>

                  {diffMinor !== null && (
                    <View
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 9,
                        borderRadius: 12,
                        backgroundColor:
                          diffMinor === 0
                            ? theme.surfaceElevated
                            : diffMinor > 0
                              ? '#10B9811A'
                              : '#EF44441A',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 13,
                          fontWeight: '700',
                          color:
                            diffMinor === 0
                              ? theme.textSecondary
                              : diffMinor > 0
                                ? theme.income
                                : theme.expense,
                        }}
                      >
                        {diffMinor === 0
                          ? 'Balances already match!'
                          : `Difference: ${diffMinor > 0 ? '+' : '−'}${formatMinor(Math.abs(diffMinor), adjustingWallet.currencyCode, { hideZeroDecimals: true })}`}
                      </Text>
                    </View>
                  )}

                  {adjustError ? (
                    <Text style={{ color: theme.expense, fontSize: 12.5, fontWeight: '600' }}>
                      {adjustError}
                    </Text>
                  ) : null}

                  <View style={{ gap: 8 }}>
                    <Pressable
                      disabled={adjustSaving || diffMinor === null || diffMinor === 0}
                      onPress={() => void commitAdjustment(false)}
                      style={[
                        styles.modalBtn,
                        {
                          flex: 0,
                          backgroundColor: theme.accent,
                          opacity: adjustSaving || !diffMinor ? 0.5 : 1,
                        },
                      ]}
                    >
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                        {adjustSaving ? 'Saving...' : 'Adjust Balance (Exclude from spending)'}
                      </Text>
                    </Pressable>

                    {diffMinor !== null && diffMinor < 0 && (
                      <Pressable
                        disabled={adjustSaving}
                        onPress={() => void commitAdjustment(true)}
                        style={[
                          styles.modalBtn,
                          {
                            flex: 0,
                            backgroundColor: theme.surfaceElevated,
                            borderWidth: 1,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                          Record as Missed Expense (Other)
                        </Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => setAdjustingWallet(null)}
                      style={[styles.modalBtn, { flex: 0, backgroundColor: theme.surfaceElevated }]}
                    >
                      <Text style={{ color: theme.textSecondary, fontWeight: '700' }}>Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })() : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Create Wallet Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCreateOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>New Wallet</Text>

              <View style={styles.kindRow}>
                {WALLET_KINDS.map((k) => {
                  const active = kind === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => {
                        setKind(k);
                        setNewHasBudgetEnd(k === 'main' || k === 'cash');
                      }}
                      style={[
                        styles.kindChip,
                        {
                          backgroundColor: active ? theme.accent : theme.surfaceElevated,
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : theme.textPrimary,
                          fontSize: 12,
                          fontWeight: '700',
                        }}
                      >
                        {WALLET_KIND_LABELS[k]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.kindRow}>{currencyOptions.map(c=><Pressable accessibilityRole="button" key={c} onPress={()=>setCurrency(c)} style={{minHeight:40,paddingHorizontal:12,paddingVertical:8,borderRadius:12,backgroundColor:c===newCurrency?theme.accent:theme.keyBg}}><Text style={{color:c===newCurrency?'white':theme.textPrimary,fontWeight:'700',fontSize:12}}>{c}</Text></Pressable>)}</View>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder={`Wallet name (default: ${WALLET_KIND_LABELS[kind]})`}
                placeholderTextColor={theme.textMuted}
                maxLength={60}
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />
              <TextInput
                value={balanceText}
                onChangeText={setBalanceText}
                placeholder={"Starting balance ("+newCurrency+")"}
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />
              <TextInput
                value={newAccountNumber}
                onChangeText={setNewAccountNumber}
                placeholder="Account / Phone number (Optional — Bank, bKash, Nagad, Rocket)"
                placeholderTextColor={theme.textMuted}
                maxLength={40}
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 }}>
                <Text style={{ color: theme.textPrimary, fontSize: 14, fontWeight: '600' }}>
                  Set budget end date
                </Text>
                <Switch
                  value={newHasBudgetEnd}
                  onValueChange={setNewHasBudgetEnd}
                  trackColor={{ false: theme.border, true: theme.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>
              {newHasBudgetEnd ? (
                <TextInput
                  value={durationText}
                  onChangeText={setDurationText}
                  placeholder="Budget duration in days (e.g. 30)"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  style={[
                    styles.input,
                    { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                  ]}
                />
              ) : null}

              {formError ? <Text style={{ color: theme.expense, fontSize: 13 }}>{formError}</Text> : null}

              <View style={styles.modalBtnRow}>
                <Pressable
                  onPress={() => setCreateOpen(false)}
                  style={[styles.modalBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleCreateWallet()}
                  disabled={creating}
                  style={[styles.modalBtn, { backgroundColor: theme.accent, opacity: creating ? 0.6 : 1 }]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {creating ? 'Creating...' : 'Create'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Transfer Modal */}
      <Modal
        visible={transferOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {if(!transferRef.current)setTransferOpen(false);}}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Wallet Transfer</Text>

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>From Wallet</Text>
              <View style={styles.kindRow}>
                {wallets.map((w) => (
                  <Pressable
                    key={w.id}
                    disabled={transferring}
                    onPress={() => {
                      setFromWalletId(w.id);setTransferFeeWalletId(w.id);setShowFeeWalletPicker(false);
                      if(!wallets.some(other=>other.id===toWalletId&&other.id!==w.id&&other.currencyCode===w.currencyCode))setToWalletId(wallets.find(other=>other.id!==w.id&&other.currencyCode===w.currencyCode)?.id??'');
                    }}
                    style={[
                      styles.kindChip,
                      {
                        backgroundColor: fromWalletId === w.id ? theme.accent : theme.surfaceElevated,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: fromWalletId === w.id ? '#FFFFFF' : theme.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {w.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>To Wallet</Text>
              <View style={styles.kindRow}>
                {transferTargets.map((w) => (
                  <Pressable
                    key={w.id}
                    disabled={transferring}
                    onPress={() => setToWalletId(w.id)}
                    style={[
                      styles.kindChip,
                      {
                        backgroundColor: toWalletId === w.id ? theme.income : theme.surfaceElevated,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: toWalletId === w.id ? '#FFFFFF' : theme.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {w.name}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <TextInput
                value={transferAmount}
                accessibilityLabel="Transfer amount"
                editable={!transferring}
                onChangeText={setTransferAmount}
                placeholder={"Amount ("+wallets.find(w=>w.id===fromWalletId)?.currencyCode+")"}
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />
              <Text style={[styles.fieldLabel,{color:theme.textSecondary}]}>Charge (optional · {transferSource?.currencyCode??'BDT'})</Text>
              <TextInput accessibilityLabel="Transfer charge" value={transferFeeText} onChangeText={setTransferFeeText} editable={!transferring} keyboardType="decimal-pad" placeholder="0 (leave blank for free transfer)" placeholderTextColor={theme.textMuted} style={[styles.input,{backgroundColor:theme.surfaceElevated,color:theme.textPrimary,borderColor:theme.border}]}/>
              {transferFeeMinor>0&&transferFeeWallet&&<View style={{gap:6}}>
                <View style={{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8}}>
                  <Text style={{color:theme.textSecondary,flex:1}}>Charge cuts from <Text style={{color:theme.textPrimary,fontWeight:'700'}}>{transferFeeWallet.name}</Text></Text>
                  <Pressable accessibilityRole="button" disabled={transferring} onPress={()=>setShowFeeWalletPicker(v=>!v)} style={[styles.kindChip,{backgroundColor:theme.surfaceElevated,borderColor:theme.border}]}><Text style={{color:theme.textPrimary,fontWeight:'700'}}>{showFeeWalletPicker?'Done':'Change'}</Text></Pressable>
                </View>
                {showFeeWalletPicker&&<View style={styles.kindRow}>{transferFeeWallets.map(w=><Pressable key={w.id} accessibilityRole="button" accessibilityState={{selected:transferFeeWallet.id===w.id}} disabled={transferring} onPress={()=>{setTransferFeeWalletId(w.id);setShowFeeWalletPicker(false);}} style={[styles.kindChip,{backgroundColor:transferFeeWallet.id===w.id?theme.accent:theme.surfaceElevated,borderColor:theme.border}]}><Text style={{color:transferFeeWallet.id===w.id?'#FFFFFF':theme.textPrimary,fontWeight:'700'}}>{w.name}</Text></Pressable>)}</View>}
              </View>}
              {transferPreview&&<View style={{backgroundColor:theme.surfaceElevated,padding:10,borderRadius:12,gap:4}}>
                <Text style={{color:theme.textSecondary,fontWeight:'700',fontSize:11}}>PREVIEW WALLET CHANGES</Text>
                {Object.entries(transferPreview.deltas).map(([id,delta])=>{const w=wallets.find(row=>row.id===id);return w?<Text key={id} style={{color:delta>=0?theme.income:theme.expense,fontWeight:'700'}}>{w.name}: {delta>=0?'+':'−'}{formatMinor(Math.abs(delta),w.currencyCode,{hideZeroDecimals:true})}</Text>:null;})}
                <Text style={{color:theme.textMuted,fontSize:11}}>Expense reported: {formatMinor(transferPreview.expenseMinor,transferSource?.currencyCode,{hideZeroDecimals:true})} · Income: 0</Text>
              </View>}
              <TextInput
                accessibilityLabel="Transfer note"
                editable={!transferring}
                value={transferNote}
                onChangeText={setTransferNote}
                placeholder="Optional note"
                placeholderTextColor={theme.textMuted}
                maxLength={240}
                style={[
                  styles.input,
                  { backgroundColor: theme.surfaceElevated, color: theme.textPrimary, borderColor: theme.border },
                ]}
              />

              <TextInput value={transferDate} editable={!transferring} onChangeText={setTransferDate} accessibilityLabel="Transfer date" placeholder="YYYY-MM-DD" style={[styles.input,{color:theme.textPrimary,borderColor:theme.border}]}/>
              {transferError ? (
                <Text style={{ color: theme.expense, fontSize: 13 }}>{transferError}</Text>
              ) : null}

              <View style={styles.modalBtnRow}>
                <Pressable
                  onPress={() => {if(!transferRef.current)setTransferOpen(false);}}
                  disabled={transferring}
                  style={[styles.modalBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleTransfer()}
                  disabled={transferring}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: theme.accent, opacity: transferring ? 0.6 : 1 },
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {transferring ? 'Saving...' : 'Confirm transfer'}
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, gap: 12, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heading: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  iconBtnText: { fontSize: 13, fontWeight: '700' },
  walletCard: { borderRadius: 16, borderWidth: 1.5, padding: 16, gap: 10 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  walletName: { fontSize: 17, fontWeight: '700' },
  walletMeta: { fontSize: 12, marginTop: 2 },
  activeTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  walletBalance: { fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] },
  walletFooter: { gap: 8 },
  resetRow: { flexDirection: 'row', gap: 6 },
  miniDurationBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    padding: 20,
    maxHeight: '85%',
  },
  modalTitle: { fontSize: 18, fontWeight: '800' },
  fieldLabel: { fontSize: 12, fontWeight: '700' },
  kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  kindChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
});
