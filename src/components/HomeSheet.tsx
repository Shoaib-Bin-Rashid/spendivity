import { usePreferences } from '@/components/Preferences';
import { dayInZone, instantInZone, wallTime } from '@/domain/calendar';
import { suggestCategory } from '@/domain/categories';
import { isReserved } from '@/domain/effects';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CategoryEditor, useCatalog } from './CategoryEditor';
import { MoneyTools } from './MoneyTools';

export type Details = { walletId: string; note: string; category: string; occurredAt?: string };

const groups = [
  [
    'Money',
    ['Transfers', 'swap-horizontal-outline'],
    ['Budgets', 'pie-chart-outline'],
    ['Recurring payments', 'calendar-outline'],
    ['Goals', 'flag-outline'],
    ['Debt and lending', 'people-outline'],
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
  | 'Goals'
  | 'Templates'
  | 'Recurring payments'
  | 'Debt and lending';

export function HomeSheet({
  initial,
  details,
  apply,
  close,
  load,
  amount,
}: {
  amount: number;
  initial: 'Details' | 'More';
  details: Details;
  apply: (v: Details) => void;
  close: () => void;
  load: (expr: string) => void;
}) {
  const t = useSpendlyTheme();
  const {
    value: { reducedMotion },
  } = usePreferences();
  const { wallets, transactions } = useSpendly();
  const insets = useSafeAreaInsets();
  const [section, set] = useState<Section>(initial);
  const [draft, change] = useState(details);
  const [error, fail] = useState('');
  const date = details.occurredAt ? new Date(details.occurredAt) : new Date();
  const [when, setWhen] = useState(() =>
    wallTime(date.toISOString(), wallets.find((w) => w.id === details.walletId)?.timeZone)
  );
  const [manual, mark] = useState(Boolean(details.occurredAt));

  // Smooth native-driver entrance spring
  const progress = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    Animated.spring(progress, {
      toValue: 1,
      useNativeDriver: true,
      damping: 26,
      stiffness: 280,
      mass: 0.85,
    }).start();
  }, [reducedMotion, progress]);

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

  const dismiss = () => (section === initial ? close() : set(initial));
  const { names: categories } = useCatalog();
  const suggestion = suggestCategory(transactions, draft.walletId, draft.note, amount);

  const sheetTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [260, 0],
  });

  return (
    <Modal transparent animationType="none" onRequestClose={dismiss}>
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
          <Pressable accessibilityLabel="Dismiss" onPress={close} style={{ flex: 1 }} />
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
              {section}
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
                      color: t.isDark ? '#A4F2BF' : '#08754B',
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
                        if (
                          label === 'Categories' ||
                          label === 'Goals' ||
                          label === 'Templates' ||
                          label === 'Recurring payments' ||
                          label === 'Debt and lending'
                        ) {
                          return set(label);
                        }
                        close();
                        if (label === 'Transfers' || label === 'Budgets') {
                          router.navigate({ pathname: '/wallets', params: { action: label } });
                        } else {
                          router.navigate({
                            pathname: '/analytics',
                            params: {
                              section:
                                label === 'Settings'
                                  ? 'settings'
                                  : label === 'Export data'
                                    ? 'export'
                                    : 'account',
                            },
                          });
                        }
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
            ) : section === 'Details' ? (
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
                    <Text style={{ color: t.isDark ? '#A4F2BF' : '#08754B', fontWeight: '600' }}>
                      Suggested category · {suggestion}
                    </Text>
                  </Pressable>
                )}
                <TextInput
                  accessibilityLabel="Category"
                  style={input}
                  value={draft.category}
                  placeholder="Uncategorized"
                  placeholderTextColor={t.textMuted}
                  maxLength={40}
                  onChangeText={(category) => change({ ...draft, category })}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 7, paddingVertical: 2 }}
                >
                  {Array.from(categories)
                    .filter((c) => !isReserved(c))
                    .slice(0, 24)
                    .map((c) => {
                      const active = draft.category === c;
                      return (
                        <Pressable
                          key={c}
                          onPress={() => change({ ...draft, category: active ? '' : c })}
                          style={{
                            paddingHorizontal: 14,
                            paddingVertical: 8,
                            minHeight: 36,
                            borderRadius: 999,
                            backgroundColor: active ? t.accent : t.keyBg,
                            justifyContent: 'center',
                          }}
                        >
                          <Text
                            style={{
                              color: active ? '#FFFFFF' : t.textPrimary,
                              fontSize: 13,
                              fontWeight: '600',
                            }}
                          >
                            {c}
                          </Text>
                        </Pressable>
                      );
                    })}
                </ScrollView>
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
                            color: active ? '#FFFFFF' : t.textPrimary,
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

          {section === 'Details' && (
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
    </Modal>
  );
}
