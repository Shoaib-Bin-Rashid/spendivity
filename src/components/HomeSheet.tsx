import { usePreferences } from '@/components/Preferences';
import { dayInZone, instantInZone, wallTime } from '@/domain/calendar';
import {
  category as categorySchema,
  formatCategoryValue,
  getCategoryStyle,
  getSubcategories,
  splitCategory,
  suggestCategory,
} from '@/domain/categories';
import { isReserved } from '@/domain/effects';
import { parseTransferField, prepareTransfer } from '@/domain/transfer';
import { formatMinor } from '@/domain/money';
import { generateUuidV4, type Transaction } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { MOTION, useReducedMotion } from '@/theme/motion';
import { useSpendlyTheme } from '@/theme/tokens';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryEditor, useCatalog } from './CategoryEditor';
import { MoneyTools } from './MoneyTools';
import { getSyncMeta } from '@/data/sqlite';
import { planKey } from '@/domain/restore';
import { quickDebtDraft, type Debt, type TemplateDraft } from '@/domain/planning';

export type Details = { walletId: string; note: string; category: string; occurredAt?: string; direction?: 'expense' | 'income' };

const groups = [
  [
    'Money',
    ['Financial Dashboard', 'stats-chart-outline'],
    ['Transfers', 'swap-horizontal-outline'],
    ['Recurring payments', 'calendar-outline'],
    ['Goals', 'flag-outline'],
    ['Lend & Borrow', 'people-outline'],
  ],
  [
    'Organize',
    ['Categories', 'pricetag-outline'],
    ['Templates', 'copy-outline'],
    ['Export data', 'share-outline'],
  ],
  [
    'App',
    ['Account and sync', 'person-circle-outline'],
    ['Settings', 'settings-outline'],
  ],
] as const;

type Section =
  | 'Categories'
  | 'More'
  | 'Details'
  | 'Transfer'
  | 'Goals'
  | 'Templates'
  | 'Recurring payments'
  | 'Lend & Borrow';

export function HomeSheet({
  initial,
  details,
  apply,
  close,
  load,
  amount,
  expression,
  onTransferComplete,
  onDebtComplete,
}: {
  amount: number;
  expression?: string;
  initial: 'Details' | 'More' | 'Transfer';
  details: Details;
  apply: (v: Details) => void;
  close: () => void;
  load: (draft: TemplateDraft) => void;
  onTransferComplete?: (tx: Transaction, destWalletName: string) => void;
  onDebtComplete?: (tx: Transaction) => void;
}) {
  const t = useSpendlyTheme();
  const reducedMotion = useReducedMotion();
  const { wallets, transactions, addTransaction, todayIso } = useSpendly();
  const insets = useSafeAreaInsets();
  const [section, set] = useState<Section>(initial);
  const [draft, change] = useState(details);
  const [error, fail] = useState('');
  const sourceWallet = wallets.find((w) => w.id === draft.walletId) ?? wallets[0];
  const sameCurrencyTargets = wallets.filter(
    (w) => w.id !== sourceWallet?.id && w.currencyCode === sourceWallet?.currencyCode
  );
  const [transferToId, setTransferToId] = useState<string>(sameCurrencyTargets[0]?.id ?? '');
  const [transferAmountText, setTransferAmountText] = useState<string>(() =>
    amount > 0
      ? formatMinor(amount, sourceWallet?.currencyCode ?? 'BDT', {
          includeCurrency: false,
          hideZeroDecimals: true,
        }).replace(/,/g, '')
      : ''
  );
  const [transferNote, setTransferNote] = useState('');
  const [transferFeeText, setTransferFeeText] = useState('');
  const [transferFeeWalletId, setTransferFeeWalletId] = useState<string>(sourceWallet?.id ?? '');
  const [showFeeWalletPicker, setShowFeeWalletPicker] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const sameCurrencyWallets = wallets.filter((w) => w.currencyCode === sourceWallet?.currencyCode);
  const feeWallet =
    sameCurrencyWallets.find((w) => w.id === transferFeeWalletId) ?? sourceWallet;
  const feeMinor = parseTransferField(transferFeeText,true)?.minor ?? 0;
  const transferPreview = (() => {
    try {
      return prepareTransfer(sourceWallet,sameCurrencyTargets.find(w=>w.id===transferToId),feeWallet,transferAmountText,transferFeeText);
    } catch {
      return null;
    }
  })();
  const transferDraftId = useRef(generateUuidV4());
  const transferLock = useRef(false);
  const debtId = useRef(generateUuidV4());
  const [debtDirection, setDebtDirection] = useState<Debt['direction'] | null>(null);
  const [personName, setPersonName] = useState('');
  const [debtBusy, setDebtBusy] = useState(false);
  function chooseDebt(direction: Debt['direction']) {
    if (transferLock.current) return;
    setDebtDirection(direction);
    setPersonName('');
    fail('');
  }
  async function commitDebt() {
    if (transferLock.current || !debtDirection || !sourceWallet) return;
    if (!personName.trim()) { fail('Enter a person name.'); return; }
    if (amount <= 0) { fail('Enter an amount on the calculator first.'); return; }
    transferLock.current = true;
    setDebtBusy(true);
    fail('');
    try {
      const key = planKey(sourceWallet,'debt');
      const expected = await getSyncMeta(key);
      const {value,principal} = quickDebtDraft({id:debtId.current,walletId:sourceWallet.id,direction:debtDirection,name:personName,amount,due:todayIso},expected);
      const tx = await addTransaction({...principal,plan:{key,expected,value}});
      onDebtComplete?.(tx);
      close();
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Could not confirm loan. Retry the same action.');
    } finally {
      setDebtBusy(false);
      transferLock.current = false;
    }
  }
  const date = details.occurredAt ? new Date(details.occurredAt) : new Date();
  const [when, setWhen] = useState(() =>
    wallTime(date.toISOString(), wallets.find((w) => w.id === details.walletId)?.timeZone)
  );
  const [manual, mark] = useState(Boolean(details.occurredAt));

  // Balanced 280ms native-driver bottom sheet entrance/exit
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    Animated.timing(progress, {
      toValue: 1,
      duration: MOTION.bottomSheetMs,
      easing: MOTION.easeOut,
      useNativeDriver: true,
    }).start();
  }, [reducedMotion, progress]);

  const animateClose = () => {
    if (transferLock.current) return;
    if (reducedMotion) {
      close();
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: MOTION.dialogMs,
      easing: MOTION.easeInOut,
      useNativeDriver: true,
    }).start(() => close());
  };

  const input = {
    color: t.textPrimary,
    backgroundColor: t.keyBg,
    padding: 13,
    borderRadius: 12,
    minHeight: 46,
  };

  function handleSelectWallet(nextWalletId: string) {
    const prevWallet = wallets.find((w) => w.id === draft.walletId);
    const nextWallet = wallets.find((w) => w.id === nextWalletId);
    change({ ...draft, walletId: nextWalletId });
    if (nextWallet && prevWallet?.timeZone !== nextWallet.timeZone) {
      const refIso = manual
        ? (instantInZone(when, prevWallet?.timeZone) ?? new Date().toISOString())
        : new Date().toISOString();
      setWhen(wallTime(refIso, nextWallet.timeZone));
    }
  }

  async function commitTransfer() {
    if (transferLock.current || !sourceWallet) return;
    const dest = sameCurrencyTargets.find((w) => w.id === transferToId);
    if (!dest) {
      fail('Select a destination wallet in the same currency.');
      return;
    }
    transferLock.current = true;
    setTransferring(true);
    fail('');
    try {
      const plan=prepareTransfer(sourceWallet,dest,feeWallet,transferAmountText,transferFeeText);
      const tx = await addTransaction({
        walletId: sourceWallet.id,
        transferWalletId: dest.id,
        type: 'transfer',
        amountMinor: plan.amount.minor,
        expression: expression && amount === plan.amount.minor ? expression : plan.amount.expression,
        category: 'Transfer',
        note: transferNote.trim(),
        draftId: transferDraftId.current,
        transferFee:plan.effectiveFeeWalletId?{walletId:plan.effectiveFeeWalletId,amountMinor:plan.fee.minor,expression:plan.fee.expression}:undefined,
      });
      if (tx) {
        onTransferComplete?.(tx, dest.name);
        close();
      }
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Could not complete transfer.');
    } finally {
      setTransferring(false);
      transferLock.current = false;
    }
  }

  function save() {
    const wallet = wallets.find((w) => w.id === draft.walletId);
    const instant = instantInZone(when, wallet?.timeZone);
    if (!wallet) return fail('Choose an active wallet.');
    if (
      manual &&
      (!instant ||
        Date.parse(instant) > Date.now() ||
        when.slice(0, 10) < dayInZone(wallet.createdAt, wallet.timeZone))
    ) {
      return fail('Use a date from wallet creation through now.');
    }
    if (isReserved(draft.category.trim())) return fail('Choose a different category.');
    apply({ ...draft, occurredAt: manual ? (instant ?? undefined) : undefined });
  }

  const dismiss = () => {
    if (transferLock.current) return;
    if (debtDirection) { setDebtDirection(null); fail(''); return; }
    if (section === initial) animateClose(); else set(initial);
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  // Handle Android hardware Back button cleanly for in-tree sheet overlay
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);
  const {
    names: categories,
    expenseNames,
    incomeNames,
    quickCategories,
    catalog,
    saveCatalogOnly,
  } = useCatalog();
  const [catTab, setCatTab] = useState<'expense' | 'income'>(() => {
    const main = splitCategory(details.category).main;
    return main && incomeNames.includes(main) && !expenseNames.includes(main)
      ? 'income'
      : 'expense';
  });
  const [addingCustom, setAddingCustom] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const suggestion = suggestCategory(transactions, draft.walletId, draft.note, amount);
  const parsedDraftCat = splitCategory(draft.category);
  const activeMainCat = parsedDraftCat.main;
  const activeSubCat = parsedDraftCat.sub;
  const activeSubList = activeMainCat ? getSubcategories(activeMainCat, catTab, catalog) : [];
  const visibleAllCategories = catTab === 'expense' ? expenseNames : incomeNames;

  async function handleCreateCustomCategory() {
    const parsed = categorySchema.safeParse(customInput);
    if (!parsed.success) {
      fail('Enter a valid non-reserved category name.');
      return;
    }
    const nextName = parsed.data;
    const updated = {
      ...catalog,
      custom: catTab === 'expense' ? [...new Set([...catalog.custom, nextName])] : catalog.custom,
      incomeCustom:
        catTab === 'income'
          ? [...new Set([...catalog.incomeCustom, nextName])]
          : catalog.incomeCustom,
      archived: catalog.archived.filter((c) => c !== nextName),
    };
    try {
      await saveCatalogOnly(updated);
      change({ ...draft, category: nextName });
      setCustomInput('');
      setAddingCustom(false);
      fail('');
    } catch {
      fail('Could not create custom category.');
    }
  }

  const sheetTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [260, 0],
  });

  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 100 }]} pointerEvents="box-none">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: '#00000068',
            opacity: progress,
          }}
        >
          <Pressable accessibilityLabel="Dismiss" onPress={animateClose} style={{ flex: 1 }} />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          style={{
            backgroundColor: t.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: 20,
            paddingBottom: Math.max(insets.bottom, 16),
            maxHeight: '88%',
            width: '100%',
            maxWidth: 540,
            transform: [{ translateY: sheetTranslateY }],
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              borderRadius: 3,
              height: 4,
              backgroundColor: t.textMuted,
              opacity: 0.45,
              marginTop: 10,
            }}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 4,
            }}
          >
            <Text accessibilityRole="header" style={{ color: t.textPrimary, fontSize: 21, fontWeight: '700' }}>
              {debtDirection ? (debtDirection === 'lent' ? 'Quick Lend' : 'Quick Borrow') : section === 'More' ? 'Menu' : section}
            </Text>
            <Pressable
              accessibilityLabel="Close"
              accessibilityRole="button"
              onPress={dismiss}
              style={{ padding: 10 }}
            >
              <Ionicons name="close" size={23} color={t.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            key={section}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 10, paddingBottom: 12 }}
          >
            {section === 'More' ? (
              groups.map(([title, ...rows]) => (
                <View key={title}>
                  <Text
                    style={{
                      color: t.isDark ? t.operatorInk : t.accent,
                      fontSize: 11,
                      fontWeight: '700',
                      letterSpacing: 0.8,
                      marginVertical: 6,
                    }}
                  >
                    {title.toUpperCase()}
                  </Text>
                  {rows.map(([label, icon]) => (
                    <Pressable
                      key={label}
                      accessibilityRole="button"
                      onPress={() => {
                        if (label === 'Transfers') {
                          return set('Transfer');
                        }
                        if (
                          label === 'Categories' ||
                          label === 'Goals' ||
                          label === 'Templates' ||
                          label === 'Recurring payments' ||
                          label === 'Lend & Borrow'
                        ) {
                          return set(label);
                        }
                        // In-tree overlay stays calmly underneath while native Stack slides target screen over it
                        router.navigate({
                          pathname: '/analytics',
                          params: {
                            section:
                              label === 'Financial Dashboard'
                                ? 'dashboard'
                                : label === 'Settings'
                                  ? 'settings'
                                  : label === 'Export data'
                                    ? 'export'
                                    : 'account',
                          },
                        });
                      }}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 14,
                        minHeight: 50,
                        borderBottomWidth: 1,
                        borderColor: t.border,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <Ionicons name={icon} size={20} color={t.textPrimary} />
                      <Text style={{ color: t.textPrimary, fontSize: 15, fontWeight: '500', flex: 1 }}>
                        {label}
                      </Text>
                      <Ionicons name="chevron-forward" size={17} color={t.textMuted} />
                    </Pressable>
                  ))}
                </View>
              ))
            ) : section === 'Categories' ? (
              <CategoryEditor />
            ) : section === 'Transfer' ? (
              <View style={{ gap: 12 }}>
                <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                  Move money between wallets without counting it as income or expense.
                </Text>

                {/* From wallet */}
                <View
                  style={{
                    backgroundColor: t.keyBg,
                    borderRadius: 14,
                    padding: 12,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: t.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
                    From
                  </Text>
                  <Text style={{ color: t.textPrimary, fontSize: 15, fontWeight: '700' }}>
                    {sourceWallet ? `${sourceWallet.name} · ${sourceWallet.currencyCode}` : 'No wallet'}
                  </Text>
                </View>

                {/* Amount */}
                <View style={{ gap: 4 }}>
                  <Text style={{ color: t.textSecondary, fontSize: 12, fontWeight: '600' }}>
                    Amount ({sourceWallet?.currencyCode ?? 'BDT'})
                  </Text>
                  <TextInput
                    accessibilityLabel="Transfer amount"
                    keyboardType="decimal-pad"
                    style={[input, { fontSize: 20, fontWeight: '700' }]}
                    value={transferAmountText}
                    onChangeText={setTransferAmountText}
                    placeholder="0"
                    placeholderTextColor={t.textMuted}
                    maxLength={40}
                  />
                </View>

                {/* Destination wallet */}
                <View style={{ gap: 6 }}>
                  <Text style={{ color: t.textSecondary, fontSize: 12, fontWeight: '600' }}>
                    To destination wallet
                  </Text>
                  {sameCurrencyTargets.length === 0 ? (
                    <View
                      style={{
                        backgroundColor: t.keyBg,
                        borderRadius: 12,
                        padding: 12,
                        gap: 8,
                      }}
                    >
                      <Text style={{ color: t.textSecondary, fontSize: 13 }}>
                        No other {sourceWallet?.currencyCode ?? ''} wallet available. Create another wallet first.
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          close();
                          router.navigate('/wallets');
                        }}
                        style={{
                          alignSelf: 'flex-start',
                          backgroundColor: t.accent,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 10,
                        }}
                      >
                        <Text style={{ color: t.onAccent, fontWeight: '700', fontSize: 13 }}>
                          Go to Wallets
                        </Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {sameCurrencyTargets.map((w) => {
                        const active = transferToId === w.id;
                        return (
                          <Pressable
                            key={w.id}
                            accessibilityRole="button"
                            onPress={() => setTransferToId(w.id)}
                            style={{
                              paddingHorizontal: 14,
                              paddingVertical: 10,
                              borderRadius: 12,
                              backgroundColor: active ? t.accent : t.keyBg,
                            }}
                          >
                            <Text
                              style={{
                                color: active ? t.onAccent : t.textPrimary,
                                fontSize: 13.5,
                                fontWeight: '700',
                              }}
                            >
                              {active ? '✓ ' : ''}
                              {w.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* Optional Charge (SP-TRF-01) */}
                <View style={{ gap: 6 }}>
                  <Text style={{ color: t.textSecondary, fontSize: 12, fontWeight: '600' }}>
                    Charge (optional · {sourceWallet?.currencyCode ?? 'BDT'})
                  </Text>
                  <TextInput
                    accessibilityLabel="Transfer charge"
                    keyboardType="decimal-pad"
                    style={input}
                    value={transferFeeText}
                    onChangeText={setTransferFeeText}
                    placeholder="0 (leave blank for free transfer)"
                    placeholderTextColor={t.textMuted}
                    maxLength={24}
                  />
                  {feeMinor > 0 && feeWallet && (
                    <View
                      style={{
                        backgroundColor: t.keyBg,
                        borderRadius: 12,
                        padding: 10,
                        gap: 6,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={{ color: t.textSecondary, fontSize: 12, fontWeight: '600', flex: 1 }}>
                          Charge cuts from <Text style={{ color: t.textPrimary, fontWeight: '700' }}>{feeWallet.name}</Text>
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setShowFeeWalletPicker((prev) => !prev)}
                          style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border }}
                        >
                          <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>
                            {showFeeWalletPicker ? 'Done' : 'Change'}
                          </Text>
                        </Pressable>
                      </View>
                      {showFeeWalletPicker && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {sameCurrencyWallets.map((w) => {
                            const active = w.id === feeWallet.id;
                            return (
                              <Pressable
                                key={w.id}
                                accessibilityRole="button"
                                onPress={() => {
                                  setTransferFeeWalletId(w.id);
                                  setShowFeeWalletPicker(false);
                                }}
                                style={{
                                  paddingHorizontal: 11,
                                  paddingVertical: 6,
                                  borderRadius: 999,
                                  backgroundColor: active ? t.accent : t.surface,
                                  borderWidth: 1,
                                  borderColor: active ? t.accent : t.border,
                                }}
                              >
                                <Text style={{ color: active ? t.onAccent : t.textPrimary, fontSize: 12, fontWeight: '700' }}>
                                  {w.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  )}
                  {transferPreview && (
                    <View style={{ backgroundColor: t.walletBg, borderRadius: 12, padding: 10, gap: 4 }}>
                      <Text style={{ color: t.textSecondary, fontSize: 11, fontWeight: '700' }}>
                        PREVIEW WALLET CHANGES
                      </Text>
                      {Object.entries(transferPreview.deltas).map(([wid, delta]) => {
                        const w = wallets.find((item) => item.id === wid);
                        if (!w) return null;
                        const sign = delta >= 0 ? '+' : '−';
                        return (
                          <Text key={wid} style={{ color: delta >= 0 ? t.accent : t.expense, fontSize: 12.5, fontWeight: '700' }}>
                            {w.name}: {sign}
                            {formatMinor(Math.abs(delta), w.currencyCode, { hideZeroDecimals: true })}
                          </Text>
                        );
                      })}
                      <Text style={{ color: t.textMuted, fontSize: 11 }}>
                        Expense reported: {formatMinor(transferPreview.expenseMinor, sourceWallet?.currencyCode ?? 'BDT', { hideZeroDecimals: true })} · Income: 0
                      </Text>
                    </View>
                  )}
                </View>

                {/* Optional note */}
                <TextInput
                  accessibilityLabel="Transfer note"
                  style={input}
                  value={transferNote}
                  onChangeText={setTransferNote}
                  placeholder="Optional note (e.g. ATM withdrawal)"
                  placeholderTextColor={t.textMuted}
                  maxLength={240}
                />

                {!!error && (
                  <Text style={{ color: t.expense, fontSize: 13, fontWeight: '600' }}>{error}</Text>
                )}
              </View>
            ) : section === 'Details' ? debtDirection ? (
              <View style={{gap:12}}>
                <Text style={{color:t.textSecondary,fontSize:13}}>
                  {debtDirection === 'lent' ? 'Lend from' : 'Borrow into'} {sourceWallet?.name} · {formatMinor(amount,sourceWallet?.currencyCode ?? 'BDT')}
                </Text>
                <TextInput accessibilityLabel="Person name" placeholder="Person name (required)" placeholderTextColor={t.textMuted}
                  style={input} value={personName} editable={!debtBusy} onChangeText={setPersonName} maxLength={60} />
                <Text style={{color:t.textMuted,fontSize:12}}>
                  {debtDirection === 'lent' ? 'Wallet decreases and receivable increases.' : 'Wallet increases and payable increases.'} Not counted as income or spending.
                </Text>
                {!!error && <Text style={{color:t.expense,fontSize:13}}>{error}</Text>}
              </View>
            ) : (
              <>
                <TextInput
                  accessibilityLabel="Note"
                  style={input}
                  value={draft.note}
                  placeholder="Optional note"
                  placeholderTextColor={t.textMuted}
                  maxLength={240}
                  onChangeText={(note) => change({ ...draft, note })}
                />
                {suggestion && !draft.category && categories.includes(suggestion) && (
                  <Pressable
                    style={{
                      ...input,
                      borderWidth: 1,
                      borderColor: t.accent,
                      backgroundColor: t.walletBg,
                    }}
                    onPress={() => change({ ...draft, category: suggestion })}
                  >
                    <Text style={{ color: t.isDark ? t.operatorInk : t.accent, fontWeight: '600' }}>
                      Suggested category · {suggestion}
                    </Text>
                  </Pressable>
                )}
                {/* Select category section */}
                <View style={{ gap: 10 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Text style={{ color: t.textPrimary, fontSize: 15, fontWeight: '700' }}>
                      Select category
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => change({ ...draft, category: '' })}
                      style={{ paddingHorizontal: 8, paddingVertical: 4 }}
                    >
                      <Text
                        style={{
                          color: draft.category ? t.accent : t.textMuted,
                          fontSize: 13,
                          fontWeight: '600',
                        }}
                      >
                        Clear
                      </Text>
                    </Pressable>
                  </View>

                  {/* Expense / Income category toggle */}
                  <View
                    style={{
                      flexDirection: 'row',
                      backgroundColor: t.keyBg,
                      borderRadius: 10,
                      padding: 3,
                      gap: 4,
                    }}
                  >
                    {(['expense', 'income'] as const).map((tab) => {
                      const active = catTab === tab;
                      return (
                        <Pressable
                          key={tab}
                          accessibilityRole="button"
                          onPress={() => setCatTab(tab)}
                          style={{
                            flex: 1,
                            paddingVertical: 6,
                            borderRadius: 8,
                            alignItems: 'center',
                            backgroundColor: active ? t.accent : 'transparent',
                          }}
                        >
                          <Text
                            style={{
                              color: active ? t.onAccent : t.textSecondary,
                              fontSize: 12.5,
                              fontWeight: '700',
                            }}
                          >
                            {tab === 'expense' ? 'Expense' : 'Income'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {/* Quick categories */}
                  {catTab === 'expense' && (
                    <View style={{ gap: 6 }}>
                      <Text style={{ color: t.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                        Quick categories
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {quickCategories.map((c) => {
                          const active = activeMainCat === c;
                          const st = getCategoryStyle(c, 'expense', catalog);
                          return (
                            <Pressable
                              key={'quick-' + c}
                              accessibilityRole="button"
                              onPress={() => change({ ...draft, category: active ? '' : c })}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                paddingHorizontal: 11,
                                paddingVertical: 7,
                                borderRadius: 999,
                                backgroundColor: active ? t.accent : t.keyBg,
                              }}
                            >
                              <Ionicons
                                name={st.icon as keyof typeof Ionicons.glyphMap}
                                size={13}
                                color={active ? t.onAccent : st.color}
                              />
                              <Text
                                style={{
                                  color: active ? t.onAccent : t.textPrimary,
                                  fontSize: 12.5,
                                  fontWeight: '600',
                                }}
                              >
                                {c}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {/* All categories */}
                  <View style={{ gap: 6 }}>
                    <Text style={{ color: t.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                      All categories
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {visibleAllCategories
                        .filter((c) => !isReserved(c))
                        .map((c) => {
                          const active = activeMainCat === c;
                          const st = getCategoryStyle(c, catTab, catalog);
                          return (
                            <Pressable
                              key={c}
                              accessibilityRole="button"
                              onPress={() => change({ ...draft, category: active ? '' : c })}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                gap: 5,
                                paddingHorizontal: 11,
                                paddingVertical: 7,
                                borderRadius: 999,
                                backgroundColor: active ? t.accent : t.keyBg,
                              }}
                            >
                              <Ionicons
                                name={st.icon as keyof typeof Ionicons.glyphMap}
                                size={13}
                                color={active ? t.onAccent : st.color}
                              />
                              <Text
                                style={{
                                  color: active ? t.onAccent : t.textPrimary,
                                  fontSize: 12.5,
                                  fontWeight: '600',
                                }}
                              >
                                {c}
                              </Text>
                            </Pressable>
                          );
                        })}
                    </View>
                  </View>

                  {/* Lend/Borrow is an action, never an ordinary category. */}
                  <Pressable accessibilityRole="button"
                    onPress={() => chooseDebt(catTab === 'expense' ? 'lent' : 'borrowed')}
                    style={{backgroundColor:catTab === 'expense' ? '#FFD7A1' : '#A4F2BF',padding:11,borderRadius:10,flexDirection:'row',gap:8,alignItems:'center'}}>
                    <Ionicons name="people-outline" size={18} color="#101010" />
                    <Text style={{color:'#101010',fontWeight:'700'}}>{catTab === 'expense' ? 'Lend' : 'Borrow'} · Other</Text>
                  </Pressable>
                  {/* Optional subcategory chips when main category selected */}
                  {activeMainCat && activeSubList.length > 0 && (
                    <View style={{ gap: 6 }}>
                      <Text style={{ color: t.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                        Subcategory (optional) · {activeMainCat}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
                      >
                        {activeSubList.map((sub) => {
                          const active = activeSubCat === sub;
                          return (
                            <Pressable
                              key={sub}
                              accessibilityRole="button"
                              onPress={() =>
                                change({
                                  ...draft,
                                  category: active
                                    ? activeMainCat
                                    : formatCategoryValue(activeMainCat, sub),
                                })
                              }
                              style={{
                                paddingHorizontal: 11,
                                paddingVertical: 6,
                                borderRadius: 999,
                                backgroundColor: active ? t.accent : t.keyBg,
                                borderWidth: 1,
                                borderColor: active ? t.accent : t.border,
                              }}
                            >
                              <Text
                                style={{
                                  color: active ? t.onAccent : t.textPrimary,
                                  fontSize: 12,
                                  fontWeight: '600',
                                }}
                              >
                                {sub}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}

                  {/* Create custom category inline */}
                  {addingCustom ? (
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        accessibilityLabel="Custom category name"
                        style={[input, { flex: 1, minHeight: 42, paddingVertical: 8 }]}
                        value={customInput}
                        onChangeText={setCustomInput}
                        placeholder={`New ${catTab} category`}
                        placeholderTextColor={t.textMuted}
                        maxLength={40}
                      />
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => void handleCreateCustomCategory()}
                        style={{
                          paddingHorizontal: 14,
                          borderRadius: 12,
                          backgroundColor: t.accent,
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ color: t.onAccent, fontWeight: '700', fontSize: 13 }}>Add</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setAddingCustom(true)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderStyle: 'dashed',
                        borderColor: t.border,
                        alignSelf: 'flex-start',
                      }}
                    >
                      <Ionicons name="add-circle-outline" size={16} color={t.accent} />
                      <Text style={{ color: t.accent, fontSize: 13, fontWeight: '600' }}>
                        Create custom category
                      </Text>
                    </Pressable>
                  )}

                  {/* Selected status bar */}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      backgroundColor: t.keyBg,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                    }}
                  >
                    <Text style={{ color: t.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
                      Selected
                    </Text>
                    <Text style={{ color: t.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                      {draft.category.trim() || 'Uncategorized'}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: t.textSecondary, fontSize: 12 }}>
                  {wallets.find((w) => w.id === draft.walletId)?.timeZone ?? 'Local'} · YYYY-MM-DD HH:mm
                </Text>
                <TextInput
                  accessibilityLabel="Date and time"
                  style={input}
                  value={when}
                  onChangeText={(v) => {
                    mark(true);
                    setWhen(v);
                  }}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {wallets.map((w) => {
                    const active = draft.walletId === w.id;
                    return (
                      <Pressable
                        key={w.id}
                        onPress={() => handleSelectWallet(w.id)}
                        style={{
                          paddingHorizontal: 13,
                          paddingVertical: 9,
                          borderRadius: 12,
                          backgroundColor: active ? t.accent : t.keyBg,
                        }}
                      >
                        <Text
                          style={{
                            color: active ? t.onAccent : t.textPrimary,
                            fontSize: 13,
                            fontWeight: '600',
                          }}
                        >
                          {active ? '✓ ' : ''}
                          {w.name} · {w.currencyCode}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {!!error && (
                  <Text style={{ color: t.expense, fontSize: 13, fontWeight: '600' }}>{error}</Text>
                )}
              </>
            ) : (
              <MoneyTools section={section} onClose={close} onLoad={load} />
            )}
          </ScrollView>

          {section === 'Transfer' && sameCurrencyTargets.length > 0 && (
            <Pressable
              accessibilityRole="button"
              disabled={transferring}
              onPress={() => void commitTransfer()}
              style={{
                backgroundColor: '#A4F2BF',
                paddingVertical: 14,
                borderRadius: 14,
                marginTop: 8,
                alignItems: 'center',
                opacity: transferring ? 0.6 : 1,
              }}
            >
              <Text style={{ color: '#101010', fontWeight: '700', fontSize: 15 }}>
                {transferring ? 'Transferring…' : 'Confirm Transfer'}
              </Text>
            </Pressable>
          )}
          {section === 'Details' && debtDirection && (
            <Pressable accessibilityRole="button" disabled={debtBusy || !personName.trim() || amount <= 0}
              onPress={() => void commitDebt()}
              style={{backgroundColor:debtDirection==='lent'?'#FFD7A1':'#A4F2BF',paddingVertical:14,borderRadius:14,marginTop:8,alignItems:'center',opacity:debtBusy||!personName.trim()||amount<=0?0.5:1}}>
              <Text style={{color:'#101010',fontWeight:'700',fontSize:15}}>{debtBusy?'Saving…':(debtDirection==='lent'?'Lend':'Borrow')}</Text>
            </Pressable>
          )}
          {section === 'Details' && !debtDirection && (
            <Pressable
              onPress={save}
              style={{
                backgroundColor: '#A4F2BF',
                paddingVertical: 14,
                borderRadius: 14,
                marginTop: 8,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#101010', fontWeight: '700', fontSize: 15 }}>
                Apply details
              </Text>
            </Pressable>
          )}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}
