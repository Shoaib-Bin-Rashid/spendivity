import {useDesktopShell} from '@/components/DesktopShell';
import {assignCategory as assignRows} from '@/data/sqlite';
import {localDay,dayInZone,instantInZone} from '@/domain/calendar';
import {isReserved} from '@/domain/effects';
import { router, useLocalSearchParams } from 'expo-router';
import { evaluatePost } from '@/domain/calculator';
import { emptyFilters, matchLedger, categoryName, ledgerDateRangeError, historyLoggedTime } from '@/domain/reports';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCatalog } from '@/components/CategoryEditor';
import { isLinkedTransferRow, LINKED_TRANSFER_EDIT_MESSAGE } from '@/domain/transfer';
import { usePreferences } from '@/components/Preferences';
import {
  formatCategoryValue,
  getCategoryStyle,
  getSubcategories,
  splitCategory,
} from '@/domain/categories';
import {
  addDaysToIsoDate,
  formatMinor,
  isoTimestampToLocalDate,
  isValidCalendarIsoDate,
} from '@/domain/money';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Transaction,
  type TransactionType,
} from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme, historyTimeInk } from '@/theme/tokens';

type FilterType = 'all' | TransactionType;

function minorToInputString(minor: number): string {
  const major = Math.floor(Math.abs(minor) / 100);
  const rem = Math.abs(minor) % 100;
  return rem === 0 ? String(major) : `${major}.${String(rem).padStart(2, '0')}`;
}

export default function HistoryScreen() {
  const theme = useSpendlyTheme();
  const timeInk = historyTimeInk(theme);
  const inDesktopShell = useDesktopShell();
  const actionText = theme.isDark ? theme.operatorInk : theme.accent;
  const {
    value: { mask },
  } = usePreferences();
  const { catalog, expenseNames, incomeNames } = useCatalog();
  const {
    user,
    todayIso,
    allWallets:wallets,
    transactions,
    updateTransaction,
    deleteTransaction,
    undoDeleteTransaction,refreshLocal,syncNow,
  } = useSpendly();

  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [deleted, setDeleted] = useState<string[]>([]);
  const deletedId = deleted[deleted.length - 1];

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const saveRef = useRef(false);

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);

  const { editId, categories } = useLocalSearchParams<{ editId?: string; categories?: string }>();
  const categoryNames = useMemo(
    () =>
      Array.from(
        new Set(
          [
            'Uncategorized',
            ...EXPENSE_CATEGORIES,
            ...INCOME_CATEGORIES,
            ...transactions.map((tx) => tx.category),
          ].map(categoryName),
        ),
      )
        .filter((c) => !isReserved(c))
        .sort(),
    [transactions],
  );
  const [filters, setFilters] = useState(emptyFilters);
  const [draftFilters, setDraftFilters] = useState(emptyFilters);
  const dateRangeError = ledgerDateRangeError(draftFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [editWallet, setEditWallet] = useState('');
  const [actionError, setActionError] = useState('');
  const [selection, setSelection] = useState<Map<string, string> | null>(null);
  const [bulkName, setBulkName] = useState('');
  const [reviewMode, setReviewMode] = useState(false);
  const [assigningChip, setAssigningChip] = useState<string | null>(null);
  const quickAssignRef = useRef(false);
  const actionLock = useRef(false);

  const isUncategorizedReviewable = (tx: Transaction) =>
    tx.deletedAt === null &&
    tx.type !== 'transfer' &&
    !isReserved(tx.category) &&
    categoryName(tx.category) === 'Uncategorized';

  const uncategorizedCount = useMemo(
    () => transactions.filter(isUncategorizedReviewable).length,
    [transactions],
  );

  const filtered = useMemo(
    () =>
      transactions
        .filter((tx) => {
          if (reviewMode && !isUncategorizedReviewable(tx)) return false;
          return matchLedger(tx, filters, filterType, query.trim(), walletMap);
        })
        .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt)),
    [transactions, filters, filterType, query, walletMap, reviewMode],
  );

  const draftResultCount = useMemo(
    () => showFilters && !dateRangeError ? transactions.filter(tx =>
      (!reviewMode || isUncategorizedReviewable(tx)) &&
      matchLedger(tx, draftFilters, filterType, query.trim(), walletMap)
    ).length : 0,
    [showFilters,dateRangeError,transactions,draftFilters,filterType,query,walletMap,reviewMode],
  );
  const openFilters = () => {
    setDraftFilters(filters);
    setShowFilters(true);
  };
  const cancelFilters = () => {
    setDraftFilters(filters);
    setShowFilters(false);
  };
  const applyFilters = () => {
    if(ledgerDateRangeError(draftFilters))return;
    setFilters(draftFilters);
    setShowFilters(false);
  };

  const quickAssignCategory = async (tx: Transaction, nextCategory: string) => {
    if (quickAssignRef.current || actionLock.current) return;
    quickAssignRef.current = true;
    const chipKey = `${tx.id}:${nextCategory}`;
    setAssigningChip(chipKey);
    try {
      await new Promise((r) => setTimeout(r, 110));
      await runAction(async () => {
        await updateTransaction(tx.id, {
          amountMinor: tx.amountMinor,
          walletId: tx.walletId,
          expectedUpdatedAt: tx.updatedAt,
          expression: tx.expression,
          category: nextCategory,
          note: tx.note,
          occurredAt: tx.occurredAt,
        });
      });
    } finally {
      quickAssignRef.current = false;
      setAssigningChip((curr) => (curr === chipKey ? null : curr));
    }
  };

  const toggleSelection = (tx: Transaction) => {
    if (tx.type === 'transfer' || isReserved(tx.category) || actionLock.current) return;
    if(isLinkedTransferRow(tx,transactions)){setActionError(LINKED_TRANSFER_EDIT_MESSAGE);return;}
    setSelection((existing) => {
      const next = new Map(existing);
      if (next.has(tx.id)) next.delete(tx.id);
      else next.set(tx.id, tx.updatedAt);
      return next;
    });
  };

  const runAction = async (work: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setActionError('');
    try {
      await work();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save changes. Retry.');
    } finally {
      actionLock.current = false;
    }
  };

  const assignCategory = () =>
    runAction(async () => {
      const name = bulkName.trim();
      if (!selection?.size || !name || isReserved(name))
        throw new Error('Select rows and enter a valid category.');
      await assignRows(user?.id??null,selection,name);
      await refreshLocal();void syncNow();
      setSelection(null);
      setBulkName('');
    });

  const openEditModal = (tx: Transaction) => {
    if (isReserved(tx.category)) return;
    if(isLinkedTransferRow(tx,transactions)){setActionError(LINKED_TRANSFER_EDIT_MESSAGE);return;}
    setEditWallet(tx.walletId);
    setEditingTx(tx);
    setEditAmount(minorToInputString(tx.amountMinor));
    setEditCategory(tx.category);
    setEditNote(tx.note);
    setEditDate(localDay(tx));
    setEditError(null);
  };

  useEffect(() => {
    setEditingTx(null);
    setDeleted([]);
    setQuery('');
    setFilters(emptyFilters);
    setDraftFilters(emptyFilters);
    setSelection(null);
    setShowFilters(false);
    setBulkName('');
    setActionError('');
  }, [user?.id]);

  useEffect(() => {
    if (categories === '1') {
      openFilters();
      router.setParams({ categories: '' });
    }
    if (editId) {
      const tx = transactions.find((t) => t.id === editId && !t.deletedAt);
      if (tx) openEditModal(tx);
      else setActionError('Transaction no longer available.');
      router.setParams({ editId: '' });
    }
  }, [editId, categories, transactions]);

  const handleSaveEdit = async () => {
    if (!editingTx || saveRef.current) return;
    setEditError(null);

    const evaluated = evaluatePost(editAmount);
    if (!evaluated.ok) {
      setEditError('Enter a valid amount greater than zero.');
      return;
    }

    const amountMinor = evaluated.minor;
    const trimmedCat =
      editingTx.type === 'transfer' ? 'Transfer' : editCategory.trim() || 'Uncategorized';
    if (isReserved(trimmedCat)) {
      setEditError('Opening Balance is reserved.');
      return;
    }

    const trimmedDate = editDate.trim();
    if (!isValidCalendarIsoDate(trimmedDate)) {
      setEditError('Enter a real calendar date (YYYY-MM-DD).');
      return;
    }

    const destination = walletMap.get(editWallet);
    if (
      !destination ||
      trimmedDate < dayInZone(destination.createdAt,destination.timeZone) ||
      trimmedDate > dayInZone(new Date().toISOString(),destination.timeZone)
    ) {
      setEditError('Use a date between wallet creation and today.');
      return;
    }
    const midday=instantInZone(trimmedDate+' 12:00',destination.timeZone);
    if(!midday){setEditError('Invalid local date.');return}
    if (editingTx.transferWalletId) {
      const receiving = walletMap.get(editingTx.transferWalletId);
      if (!receiving || trimmedDate < dayInZone(receiving.createdAt,receiving.timeZone)) {
        setEditError('Select a date when both wallets exist.');
        return;
      }
    }
    const originalDate = localDay(editingTx);
    const nextOccurredAt =
      trimmedDate === originalDate && editWallet===editingTx.walletId
        ? editingTx.occurredAt
        : new Date(Math.min(Date.now(), Date.parse(midday))).toISOString();

    saveRef.current = true;
    setSavingEdit(true);
    try {
      await updateTransaction(editingTx.id, {
        amountMinor,
        walletId: editWallet,
        expectedUpdatedAt: editingTx.updatedAt,
        expression:
          editAmount === minorToInputString(editingTx.amountMinor)
            ? editingTx.expression
            : editAmount,
        category: trimmedCat,
        note: editNote,
        occurredAt: nextOccurredAt,
      });
      setEditingTx(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update transaction.');
    } finally {
      saveRef.current = false;
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteTransaction(id);
    setDeleted((prev) => [...prev, id]);
  };

  const handleUndo = async () => {
    if (!deletedId) return;
    await undoDeleteTransaction(deletedId);
    setDeleted((prev) => prev.slice(0, -1));
  };

  const renderItem = ({ item, index }: { item: Transaction; index: number }) => {
    const wallet = walletMap.get(item.walletId);
    const targetWallet = item.transferWalletId ? walletMap.get(item.transferWalletId) : null;
    const currency = wallet?.currencyCode ?? 'BDT';
    const isIncome = item.type === 'income';
    const isTransfer = item.type === 'transfer';

    const opening = isReserved(item.category);
    const selected = selection?.has(item.id);
    const date = localDay(item);
    const loggedTime = historyLoggedTime(item,wallet?.timeZone);
    const previous = filtered[index - 1];
    return (
      <View>
        {(!previous || localDay(previous) !== date) && (
          <Text
            accessibilityRole="header"
            style={{ color: theme.textSecondary, marginVertical: 8, fontWeight: '600' }}
          >
            {date}
          </Text>
        )}
        <View
          style={[
            styles.rowCard,
            { backgroundColor: theme.surface, borderColor: selected ? theme.accent : theme.border },
          ]}
        >
          <Pressable
            disabled={opening || (!!selection && isTransfer)}
            onPress={() => (selection ? toggleSelection(item) : openEditModal(item))}
            style={styles.rowLeft}
          >
            <Text style={[styles.rowTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              {selected ? '✓ ' : ''}
              {item.note || categoryName(item.category)}
            </Text>
            <Text style={[styles.rowSub, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.note ? `${categoryName(item.category)} · ` : ''}
              {isTransfer
                ? `${wallet?.name ?? 'Wallet'} → ${targetWallet?.name ?? 'Wallet'}`
                : (wallet?.name ?? 'Wallet')}
            </Text>
            {loggedTime ? <Text style={[styles.exprTag,{color:timeInk}]}>{loggedTime}</Text> : null}
            {!mask && item.expression && /[+\-−×÷*/]/.test(item.expression) ? (
              <Text style={[styles.exprTag, { color: theme.textMuted }]}>
                Calc: {item.expression}
              </Text>
            ) : null}
          </Pressable>

          <View style={styles.rowRight}>
            <Text
              style={[
                styles.rowAmount,
                {
                  color: isTransfer ? actionText : isIncome ? theme.income : theme.expense,
                },
              ]}
            >
              {mask
                ? '••••'
                : `${isTransfer ? '' : isIncome ? '+' : '-'}${formatMinor(item.amountMinor, currency, { hideZeroDecimals: true })}`}
            </Text>
            {!opening && !selection && (
              <View style={styles.rowActions}>
                {!isTransfer && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Repeat as draft"
                    onPress={() =>
                      router.navigate({ pathname: '/', params: { repeatId: item.id } })
                    }
                    style={styles.iconActionBtn}
                  >
                    <Ionicons name="repeat-outline" size={20} color={theme.textSecondary} />
                  </Pressable>
                )}
                <Pressable
                  onPress={() => openEditModal(item)}
                  accessibilityRole="button"
                  accessibilityLabel="Edit transaction"
                  style={styles.iconActionBtn}
                >
                  <Ionicons name="create-outline" size={16} color={theme.textMuted} />
                </Pressable>
                <Pressable
                  onPress={() => void runAction(() => handleDelete(item.id))}
                  accessibilityRole="button"
                  accessibilityLabel={isLinkedTransferRow(item,transactions)?"Delete transfer and charge":"Delete transaction"}
                  style={styles.iconActionBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                </Pressable>
              </View>
            )}
          </View>
        </View>
        {reviewMode && !opening && !isTransfer && !selection ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingTop: 8 }}
          >
            {(isIncome
              ? (['Salary', 'Freelancing', 'Business', 'Family Support', 'Refund', 'Other Income'] as const)
              : (['Food', 'Transport', 'Shopping', 'Bills', 'Personal', 'Other'] as const)
            ).filter(cat=>(isIncome?incomeNames:expenseNames).includes(cat)).map((cat) => {
              const st = getCategoryStyle(cat, isIncome ? 'income' : 'expense', catalog);
              const isSelected = assigningChip === `${item.id}:${cat}`;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  disabled={assigningChip !== null}
                  onPress={() => void quickAssignCategory(item, cat)}
                  style={({ pressed }) => {
                    const active = pressed || isSelected;
                    return {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderWidth: 1,
                      borderColor: active ? theme.accent : theme.border,
                      transform: [{ scale: pressed ? 0.95 : 1 }],
                    };
                  }}
                >
                  {({ pressed }) => {
                    const active = pressed || isSelected;
                    return (
                      <>
                        <Ionicons
                          name={st.icon as keyof typeof Ionicons.glyphMap}
                          size={12.5}
                          color={active ? '#FFFFFF' : st.color}
                        />
                        <Text
                          style={{
                            color: active ? '#FFFFFF' : theme.textPrimary,
                            fontSize: 12,
                            fontWeight: active ? '700' : '600',
                          }}
                        >
                          {cat}
                        </Text>
                      </>
                    );
                  }}
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => openEditModal(item)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 11,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: theme.surface,
                borderWidth: 1,
                borderColor: theme.accent,
              }}
            >
              <Ionicons name="options-outline" size={12.5} color={theme.accent} />
              <Text style={{ color: actionText, fontSize: 12, fontWeight: '700' }}>More…</Text>
            </Pressable>
          </ScrollView>
        ) : null}
      </View>
    );
  };

  const suggestedCategories =
    editingTx?.type === 'transfer'
      ? (['Transfer'] as const)
      : editingTx?.type === 'income'
        ? incomeNames
        : expenseNames;
  const parsedEditCat = splitCategory(editCategory);
  const editSubcategories =
    editingTx?.type !== 'transfer' && parsedEditCat.main
      ? getSubcategories(
          parsedEditCat.main,
          editingTx?.type === 'income' ? 'income' : 'expense',
          catalog
        )
      : [];

  const editingLoggedTime = editingTx ? historyLoggedTime(editingTx,walletMap.get(editingTx.walletId)?.timeZone) : null;
  const pageBg = inDesktopShell ? (theme.isDark ? '#000000' : '#F3F5F8') : theme.bg;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: pageBg }]} edges={['top', 'bottom']}>
      <View
        style={[
          styles.container,
          inDesktopShell && { maxWidth: 920, width: '100%', alignSelf: 'center', paddingHorizontal: 28, paddingTop: 22 },
        ]}
      >
        <View style={styles.toolbar}>
          {!inDesktopShell ? (
            <Pressable
              accessibilityLabel="Back to calculator"
              onPress={() => router.navigate('/')}
              style={styles.iconActionBtn}
            >
              <Ionicons name="arrow-back" size={24} color={theme.textPrimary} />
            </Pressable>
          ) : null}
          <Text style={[styles.heading, { color: theme.textPrimary, flex: 1 }]}>History</Text>
          <Pressable
            style={styles.iconActionBtn}
            onPress={() => !actionLock.current && setSelection(selection ? null : new Map())}
          >
            <Text style={{ color: actionText }}>{selection ? 'Cancel' : 'Select'}</Text>
          </Pressable>
          <Pressable style={styles.iconActionBtn} onPress={openFilters}>
            <Text style={{ color: actionText }}>
              {Object.values(filters).some(Boolean) ? 'Filters •' : 'Filters'}
            </Text>
          </Pressable>
        </View>
        {!!actionError && (
          <Text accessibilityRole="alert" style={{ color: theme.expense }}>
            {actionError}
          </Text>
        )}
        {selection && (
          <View style={styles.toolbar}>
            <TextInput
              placeholder="Category for selected rows"
              placeholderTextColor={theme.textSecondary}
              value={bulkName}
              onChangeText={setBulkName}
              maxLength={40}
              style={[
                styles.modalInput,
                { flex: 1, color: theme.textPrimary, borderColor: theme.border },
              ]}
            />
            <Pressable style={styles.iconActionBtn} onPress={() => void assignCategory()}>
              <Text style={{ color: actionText }}>Apply ({selection.size})</Text>
            </Pressable>
          </View>
        )}
        <Modal visible={showFilters} transparent onRequestClose={cancelFilters}>
          <KeyboardAvoidingView
            style={styles.modalBackdrop}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View
              style={[
                styles.modalCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10 }}>
                <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>Filters</Text>
                <ScrollView horizontal contentContainerStyle={{ gap: 12 }}>
                  {[{ name: 'All wallets', id: '' }, ...wallets].map((w) => (
                    <Pressable
                      key={w.id}
                      style={styles.iconActionBtn}
                      onPress={() => setDraftFilters({ ...draftFilters, wallet: w.id })}
                    >
                      <Text
                        style={{
                          color: draftFilters.wallet === w.id ? actionText : theme.textSecondary,
                        }}
                      >
                        {draftFilters.wallet === w.id ? '✓ ' : ''}
                        {w.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                {(['from', 'to', 'amount', 'category'] as const).map((key) => {
                  const label =
                    key === 'amount'
                      ? 'Exact amount'
                      : key === 'category'
                        ? 'Exact category'
                        : key + ' (YYYY-MM-DD)';
                  return (
                    <TextInput
                      key={key}
                      value={draftFilters[key]}
                      onChangeText={(v) => setDraftFilters({ ...draftFilters, [key]: v })}
                      placeholder={label}
                      accessibilityLabel={label}
                      placeholderTextColor={theme.textMuted}
                      style={[
                        styles.modalInput,
                        { color: theme.textPrimary, borderColor: theme.border },
                      ]}
                    />
                  );
                })}
                {dateRangeError ? <Text accessibilityRole="alert" style={{ color: theme.expense }}>
                  {dateRangeError} Previous filters are unchanged.
                </Text> : null}
                <Text style={{ color: theme.textPrimary, fontWeight: '600' }}>Categories</Text>
                <Text style={{ color: theme.textSecondary }}>
                  Filter by category, then use Select to reassign entries or create a new category.
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {categoryNames.map((name) => (
                    <Pressable
                      key={name}
                      style={[
                        styles.catChip,
                        { borderColor: draftFilters.category === name ? theme.accent : theme.border },
                      ]}
                      onPress={() =>
                        setDraftFilters({ ...draftFilters, category: draftFilters.category === name ? '' : name })
                      }
                    >
                      <Text
                        style={{
                          color: draftFilters.category === name ? actionText : theme.textSecondary,
                        }}
                      >
                        {draftFilters.category === name ? '✓ ' : ''}
                        {name}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.toolbar}>
                  <Pressable style={styles.iconActionBtn} onPress={() => setDraftFilters(emptyFilters)}>
                    <Text style={{ color: theme.textPrimary }}>Reset</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={styles.iconActionBtn} onPress={cancelFilters}>
                    <Text style={{ color: theme.textSecondary }}>Cancel</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" accessibilityState={{disabled: Boolean(dateRangeError)}}
                    disabled={Boolean(dateRangeError)} style={styles.iconActionBtn} onPress={applyFilters}>
                    <Text style={{ color: dateRangeError ? theme.textMuted : actionText }}>{dateRangeError ? 'Fix date range' : `Show ${draftResultCount} results`}</Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        <View
          style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search category, note, wallet, or calc..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.filterRow}>
          {(['all', 'expense', 'income', 'transfer'] as const).map((f) => {
            const active = filterType === f;
            return (
              <Pressable
                key={f}
                accessibilityRole="button"
                accessibilityLabel={f.charAt(0).toUpperCase()+f.slice(1)+' transactions'}
                accessibilityState={{selected:active}}
                aria-pressed={active}
                onPress={() => setFilterType(f)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[styles.filterText, { color: active ? theme.onAccent : theme.textSecondary }]}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {(uncategorizedCount > 0 || reviewMode) && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setReviewMode((v) => !v)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 14,
              backgroundColor: reviewMode ? theme.accent : theme.surface,
              borderWidth: 1,
              borderColor: reviewMode ? theme.accent : theme.border,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons
                name="albums-outline"
                size={16}
                color={reviewMode ? '#FFFFFF' : theme.accent}
              />
              <Text
                style={{
                  color: reviewMode ? '#FFFFFF' : theme.textPrimary,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                {reviewMode
                  ? `Review Inbox (${uncategorizedCount} left)`
                  : `Review Inbox · ${uncategorizedCount} uncategorized`}
              </Text>
            </View>
            <Text
              style={{
                color: reviewMode ? '#FFFFFF' : actionText,
                fontSize: 12.5,
                fontWeight: '700',
              }}
            >
              {reviewMode ? 'Done' : 'Categorize →'}
            </Text>
          </Pressable>
        )}

        {deletedId ? (
          <View
            style={[
              styles.undoBanner,
              { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
              Transaction deleted
            </Text>
            <Pressable onPress={() => void runAction(handleUndo)}>
              <Text style={{ color: actionText, fontWeight: '700', fontSize: 13 }}>Undo</Text>
            </Pressable>
          </View>
        ) : null}

        <FlatList
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews={Platform.OS === 'android'}
          initialNumToRender={14}
          maxToRenderPerBatch={12}
          windowSize={7}
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                {reviewMode
                  ? 'All caught up! Every transaction is categorized.'
                  : 'No matching transactions yet.'}
              </Text>
              {reviewMode ? (
                <Pressable
                  onPress={() => setReviewMode(false)}
                  style={{ marginTop: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: theme.surfaceElevated }}
                >
                  <Text style={{ color: actionText, fontWeight: '700', fontSize: 13 }}>
                    Show all transactions
                  </Text>
                </Pressable>
              ) : null}
            </View>
          }
        />
      </View>

      {/* Edit Transaction Modal */}
      <Modal
        visible={editingTx !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingTx(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ gap: 12, paddingBottom: 8 }}
            >
              {/* Header with Type badge & Close */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                    Transaction Details
                  </Text>
                  {editingTx ? (
                    <View
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 3,
                        borderRadius: 999,
                        backgroundColor:
                          editingTx.type === 'transfer'
                            ? theme.surfaceElevated
                            : editingTx.type === 'income'
                              ? '#10B98122'
                              : '#EF444422',
                      }}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color:
                            editingTx.type === 'transfer'
                              ? actionText
                              : editingTx.type === 'income'
                                ? theme.income
                                : theme.expense,
                        }}
                      >
                        {editingTx.type === 'transfer'
                          ? 'Transfer'
                          : editingTx.type === 'income'
                            ? 'Income'
                            : 'Expense'}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Pressable
                  accessibilityLabel="Close"
                  onPress={() => setEditingTx(null)}
                  hitSlop={8}
                  style={{ padding: 4 }}
                >
                  <Ionicons name="close" size={22} color={theme.textSecondary} />
                </Pressable>
              </View>

              {/* Wallet selector */}
              {editingTx?.type === 'transfer' ? (
                <View
                  style={{
                    backgroundColor: theme.surfaceElevated,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                  }}
                >
                  <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
                    Transfer route
                  </Text>
                  <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                    {walletMap.get(editingTx.walletId)?.name ?? 'Wallet'} →{' '}
                    {editingTx.transferWalletId
                      ? (walletMap.get(editingTx.transferWalletId)?.name ?? 'Wallet')
                      : 'Wallet'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Wallet</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {wallets
                      .filter(
                        (w) =>
                          (!w.archived || w.id === editingTx?.walletId) &&
                          w.currencyCode === walletMap.get(editingTx?.walletId ?? '')?.currencyCode,
                      )
                      .map((w) => {
                        const active = w.id === editWallet;
                        return (
                          <Pressable
                            key={w.id}
                            onPress={() => setEditWallet(w.id)}
                            style={{
                              paddingHorizontal: 13,
                              paddingVertical: 8,
                              borderRadius: 12,
                              backgroundColor: active ? theme.accent : theme.surfaceElevated,
                              borderWidth: 1,
                              borderColor: active ? theme.accent : theme.border,
                            }}
                          >
                            <Text
                              style={{
                                color: active ? '#FFFFFF' : theme.textPrimary,
                                fontSize: 13,
                                fontWeight: '700',
                              }}
                            >
                              {active ? '✓ ' : ''}
                              {w.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </ScrollView>
                </View>
              )}

              {/* Amount */}
              <View style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                    Amount ({walletMap.get(editWallet || editingTx?.walletId || '')?.currencyCode ?? 'BDT'})
                  </Text>
                  {editingTx?.expression && editingTx.expression !== editAmount ? (
                    <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                      Calc: {editingTx.expression}
                    </Text>
                  ) : null}
                </View>
                <TextInput
                  value={editAmount}
                  onChangeText={setEditAmount}
                  maxLength={120}
                  autoCapitalize="none"
                  placeholder="Amount or math (e.g. 60+20)"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.surfaceElevated,
                      color: theme.textPrimary,
                      borderColor: theme.border,
                      fontSize: 20,
                      fontWeight: '700',
                    },
                  ]}
                />
              </View>

              {/* Category & Subcategory visual selector */}
              {editingTx?.type !== 'transfer' ? (
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                      Category ·{' '}
                      <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>
                        {categoryName(editCategory.trim())}
                      </Text>
                    </Text>
                    {editCategory.trim() && editCategory.trim() !== 'Uncategorized' ? (
                      <Pressable onPress={() => setEditCategory('')}>
                        <Text style={{ color: actionText, fontSize: 12, fontWeight: '700' }}>
                          Clear
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {suggestedCategories.map((cat) => {
                      const active = parsedEditCat.main === cat;
                      const st = getCategoryStyle(
                        cat,
                        editingTx?.type === 'income' ? 'income' : 'expense',
                        catalog
                      );
                      return (
                        <Pressable
                          key={cat}
                          onPress={() => setEditCategory(active ? '' : cat)}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            paddingHorizontal: 10,
                            paddingVertical: 7,
                            borderRadius: 999,
                            backgroundColor: active ? theme.accent : theme.surfaceElevated,
                            borderWidth: 1,
                            borderColor: active ? theme.accent : theme.border,
                          }}
                        >
                          <Ionicons
                            name={st.icon as keyof typeof Ionicons.glyphMap}
                            size={13}
                            color={active ? '#FFFFFF' : st.color}
                          />
                          <Text
                            style={{
                              color: active ? '#FFFFFF' : theme.textPrimary,
                              fontSize: 12,
                              fontWeight: '600',
                            }}
                          >
                            {cat}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {editSubcategories.length > 0 && (
                    <View style={{ gap: 5 }}>
                      <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                        SUBCATEGORY (OPTIONAL)
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 6 }}
                      >
                        {editSubcategories.map((sub) => {
                          const active = parsedEditCat.sub === sub;
                          return (
                            <Pressable
                              key={sub}
                              onPress={() =>
                                setEditCategory(
                                  active
                                    ? parsedEditCat.main
                                    : formatCategoryValue(parsedEditCat.main, sub)
                                )
                              }
                              style={[
                                styles.catChip,
                                {
                                  backgroundColor: active ? theme.accent : theme.surface,
                                  borderColor: active ? theme.accent : theme.border,
                                },
                              ]}
                            >
                              <Text
                                style={{
                                  color: active ? '#FFFFFF' : theme.textSecondary,
                                  fontSize: 11.5,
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
                </View>
              ) : null}

              {/* Note */}
              <View style={{ gap: 4 }}>
                <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>Note</Text>
                <TextInput
                  value={editNote}
                  onChangeText={setEditNote}
                  placeholder="Add a note (e.g. Lunch with friends)"
                  placeholderTextColor={theme.textMuted}
                  maxLength={240}
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.surfaceElevated,
                      color: theme.textPrimary,
                      borderColor: theme.border,
                    },
                  ]}
                />
              </View>

              {/* Date with Today / Yesterday quick buttons */}
              <View style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
                    Date (YYYY-MM-DD)
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable onPress={() => setEditDate(todayIso)}>
                      <Text style={{ color: actionText, fontSize: 12, fontWeight: '700' }}>
                        Today
                      </Text>
                    </Pressable>
                    <Pressable onPress={() => setEditDate(addDaysToIsoDate(todayIso, -1))}>
                      <Text style={{ color: actionText, fontSize: 12, fontWeight: '700' }}>
                        Yesterday
                      </Text>
                    </Pressable>
                  </View>
                </View>
                <TextInput
                  value={editDate}
                  onChangeText={setEditDate}
                  placeholder="2026-12-20"
                  placeholderTextColor={theme.textMuted}
                  maxLength={10}
                  style={[
                    styles.modalInput,
                    {
                      backgroundColor: theme.surfaceElevated,
                      color: theme.textPrimary,
                      borderColor: theme.border,
                    },
                  ]}
                />
                {editingLoggedTime && editingTx && editDate===localDay(editingTx) ? (
                  <Text style={{ color: timeInk, fontSize: 12 }}>{editingLoggedTime} · original saved time</Text>
                ) : null}
              </View>

              {editError ? (
                <Text style={{ color: theme.expense, fontSize: 13, fontWeight: '600' }}>
                  {editError}
                </Text>
              ) : null}

              <View style={styles.modalBtnRow}>
                <Pressable
                  onPress={() => setEditingTx(null)}
                  style={[styles.modalBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Text style={{ color: theme.textPrimary, fontWeight: '700' }}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleSaveEdit()}
                  disabled={savingEdit}
                  style={[
                    styles.modalBtn,
                    { backgroundColor: theme.accent, opacity: savingEdit ? 0.6 : 1 },
                  ]}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                    {savingEdit ? 'Saving...' : 'Save Changes'}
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
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  heading: { fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    height: 48,
  },
  searchInput: { flex: 1, fontSize: 14 },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: { fontSize: 12, fontWeight: '700' },
  undoBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  listContent: { gap: 8, paddingBottom: 24 },
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  rowLeft: { minHeight: 48, justifyContent: 'center', flex: 1, gap: 3 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12 },
  exprTag: { fontSize: 11, fontVariant: ['tabular-nums'] },
  rowRight: { maxWidth: '58%', alignItems: 'flex-end', gap: 6 },
  rowAmount: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  rowActions: { flexDirection: 'row' },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  iconActionBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  emptyBox: { paddingVertical: 48, alignItems: 'center' },
  emptyText: { fontSize: 14 },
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
  modalInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 48,
    fontSize: 15,
  },
  catChip: {
    paddingHorizontal: 10,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
  },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  modalBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
});
