import { resolveWalletCardConfig, usePreferences } from '@/components/Preferences';
import { getSyncMeta } from '@/data/sqlite';
import { localDay } from '@/domain/calendar';
import { getCategoryStyle, splitCategory } from '@/domain/categories';
import { isReserved } from '@/domain/effects';
import { computeWalletMetrics } from '@/domain/ledger';
import { addDaysToIsoDate, formatMinor } from '@/domain/money';
import { outstanding, PlanningSchema } from '@/domain/planning';
import { categoryName } from '@/domain/reports';
import type { Transaction } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { MOTION, useReducedMotion } from '@/theme/motion';
import { useSpendlyTheme } from '@/theme/tokens';
import { resolveWalletColor } from '@/theme/walletColors';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, Text, View } from 'react-native';

type DashRange = '7d' | '30d' | '90d' | 'all';

const RANGE_CHIPS: readonly { id: DashRange; label: string }[] = [
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: 'all', label: 'All' },
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

interface DayPoint {
  iso: string;
  label: string;
  amountMinor: number;
}

interface MonthBar {
  prefix: string;
  label: string;
  incomeMinor: number;
  expenseMinor: number;
}

interface CategoryItem {
  category: string;
  amountMinor: number;
  pct: number;
  color: string;
  icon: string;
  recentTxs: Transaction[];
}

interface CurrencySummary {
  currency: string;
  totalBalanceMinor: number;
  totalIncomeMinor: number;
  totalExpenseMinor: number;
  receivablesMinor: number;
  payablesMinor: number;
  netPositionMinor: number;
  wallets: { id: string; name: string; balanceMinor: number; sharePct: number; swatch: string }[];
  budgetStats: {
    budgetedCount: number;
    totalDailyBudgetMinor: number;
    todaySpentMinor: number;
    utilizationPct: number;
  };
  dailyTrend: DayPoint[];
  monthlyBars: MonthBar[];
  expenseCategories: CategoryItem[];
}

function lastNMonthPrefixes(todayIso: string, count: number): { prefix: string; label: string }[] {
  const [yStr, mStr] = todayIso.split('-');
  let y = Number.parseInt(yStr ?? '2026', 10);
  let m = Number.parseInt(mStr ?? '12', 10);
  const out: { prefix: string; label: string }[] = [];
  for (let i = 0; i < count; i += 1) {
    out.unshift({
      prefix: `${y}-${String(m).padStart(2, '0')}`,
      label: SHORT_MONTHS[m - 1] ?? String(m),
    });
    m -= 1;
    if (m <= 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

function dayShortLabel(iso: string): string {
  const ms = Date.parse(iso + 'T12:00:00Z');
  if (!Number.isFinite(ms)) return iso.slice(8, 10);
  const d = new Date(ms);
  return SHORT_DAYS[d.getUTCDay()] ?? iso.slice(8, 10);
}

export function GlobalDashboard() {
  const theme = useSpendlyTheme();
  const reducedMotion = useReducedMotion();
  const {
    value: { walletConfigs, walletColors, mask },
  } = usePreferences();
  const { user, wallets, transactions, todayIso } = useSpendly();

  const [range, setRange] = useState<DashRange>('30d');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const [expandedCat, setExpandedCat] = useState<string>('');
  const [debtByCurrency, setDebtByCurrency] = useState<
    Record<string, { receivables: number; payables: number }>
  >({});

  // Smooth entrance opacity (GPU-only, respects reduced motion)
  const fade = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  useEffect(() => {
    if (reducedMotion) {
      fade.setValue(1);
      return;
    }
    fade.setValue(0);
    Animated.timing(fade, {
      toValue: 1,
      duration: MOTION.screenTransitionMs,
      easing: MOTION.easeOut,
      useNativeDriver: true,
    }).start();
  }, [reducedMotion, fade]);

  const activeFilter =
    walletFilter === 'all' || wallets.some((w) => w.id === walletFilter) ? walletFilter : 'all';

  useEffect(() => {
    let active = true;
    const owner = user?.id ?? 'guest';
    async function loadDebts() {
      const map: Record<string, { receivables: number; payables: number }> = {};
      const targetWallets =
        activeFilter === 'all' ? wallets : wallets.filter((w) => w.id === activeFilter);
      for (const w of targetWallets) {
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
          // Ignore malformed local plan entry
        }
      }
      if (active) setDebtByCurrency(map);
    }
    void loadDebts();
    return () => {
      active = false;
    };
  }, [user?.id, wallets, activeFilter, transactions.length]);

  const startDateCutoff = useMemo(() => {
    if (range === '7d') return addDaysToIsoDate(todayIso, -6);
    if (range === '30d') return addDaysToIsoDate(todayIso, -29);
    if (range === '90d') return addDaysToIsoDate(todayIso, -89);
    return null;
  }, [range, todayIso]);

  const summaries = useMemo<CurrencySummary[]>(() => {
    const scopedWallets =
      activeFilter === 'all' ? wallets : wallets.filter((w) => w.id === activeFilter);
    const byCurr = new Map<string, typeof wallets>();
    for (const w of scopedWallets) {
      const list = byCurr.get(w.currencyCode) ?? [];
      list.push(w);
      byCurr.set(w.currencyCode, list);
    }

    const trendDays = Array.from({ length: 7 }, (_, i) => addDaysToIsoDate(todayIso, -(6 - i)));
    const months3 = lastNMonthPrefixes(todayIso, 3);

    return Array.from(byCurr.entries()).map(([currency, currWallets]) => {
      const walletIds = new Set(currWallets.map((w) => w.id));
      let totalBalanceMinor = 0;
      let budgetedCount = 0;
      let totalDailyBudgetMinor = 0;
      let todaySpentMinor = 0;

      const rawWallets = currWallets.map((w) => {
        const m = computeWalletMetrics(w, transactions, todayIso);
        totalBalanceMinor += m.balanceMinor;
        const cfg = resolveWalletCardConfig(w.id, w.kind, walletConfigs);
        if (cfg.hasBudgetEnd && !m.isPeriodEnded) {
          budgetedCount += 1;
          totalDailyBudgetMinor += Math.max(0, m.avgDailyBudgetMinor);
          todaySpentMinor += m.todayExpenseMinor;
        }
        const colorTheme = resolveWalletColor(w.id, w.kind, walletColors);
        return {
          id: w.id,
          name: w.name,
          balanceMinor: m.balanceMinor,
          swatch: colorTheme.swatch,
        };
      });

      const positiveSum = rawWallets.reduce((s, item) => s + Math.max(0, item.balanceMinor), 0);
      const walletDist = rawWallets.map((item) => ({
        ...item,
        sharePct:
          positiveSum > 0 && item.balanceMinor > 0
            ? Math.round((item.balanceMinor / positiveSum) * 100)
            : 0,
      }));

      let totalIncomeMinor = 0;
      let totalExpenseMinor = 0;
      const expCatMap = new Map<string, { amount: number; txs: Transaction[] }>();
      const dailyMap = new Map<string, number>();
      const monthMap = new Map<string, { income: number; expense: number }>();

      for (const tx of transactions) {
        if (tx.deletedAt !== null || !walletIds.has(tx.walletId)) continue;
        // Strictly exclude transfers, opening balance, balance adjustments, and loan principal/repayments
        if (tx.type === 'transfer' || isReserved(tx.category)) continue;

        const txDay = localDay(tx);
        const txMonth = txDay.slice(0, 7);

        // 3-month grouped bar chart (always last 3 months)
        const mBucket = monthMap.get(txMonth) ?? { income: 0, expense: 0 };
        if (tx.type === 'income') mBucket.income += tx.amountMinor;
        if (tx.type === 'expense') mBucket.expense += tx.amountMinor;
        monthMap.set(txMonth, mBucket);

        // 7-day trend chart
        if (tx.type === 'expense' && trendDays.includes(txDay)) {
          dailyMap.set(txDay, (dailyMap.get(txDay) ?? 0) + tx.amountMinor);
        }

        // Date-filtered summary & category breakdown
        if (startDateCutoff && txDay < startDateCutoff) continue;

        if (tx.type === 'expense') {
          totalExpenseMinor += tx.amountMinor;
          const cat = categoryName(tx.category);
          const entry = expCatMap.get(cat) ?? { amount: 0, txs: [] };
          entry.amount += tx.amountMinor;
          if (entry.txs.length < 4) entry.txs.push(tx);
          expCatMap.set(cat, entry);
        } else if (tx.type === 'income') {
          totalIncomeMinor += tx.amountMinor;
        }
      }

      const debt = debtByCurrency[currency] ?? { receivables: 0, payables: 0 };
      const netPositionMinor = totalBalanceMinor + debt.receivables - debt.payables;

      const expenseCategories: CategoryItem[] = Array.from(expCatMap.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .slice(0, 6)
        .map(([category, info]) => {
          const main = splitCategory(category).main || category;
          const st = getCategoryStyle(main, 'expense', undefined);
          return {
            category,
            amountMinor: info.amount,
            pct: totalExpenseMinor > 0 ? Math.round((info.amount / totalExpenseMinor) * 100) : 0,
            color: st.color,
            icon: st.icon,
            recentTxs: info.txs,
          };
        });

      const dailyTrend: DayPoint[] = trendDays.map((iso) => ({
        iso,
        label: dayShortLabel(iso),
        amountMinor: dailyMap.get(iso) ?? 0,
      }));

      const monthlyBars: MonthBar[] = months3.map((m) => {
        const b = monthMap.get(m.prefix) ?? { income: 0, expense: 0 };
        return {
          prefix: m.prefix,
          label: m.label,
          incomeMinor: b.income,
          expenseMinor: b.expense,
        };
      });

      const utilizationPct =
        totalDailyBudgetMinor > 0
          ? Math.round((todaySpentMinor / totalDailyBudgetMinor) * 100)
          : 0;

      return {
        currency,
        totalBalanceMinor,
        totalIncomeMinor,
        totalExpenseMinor,
        receivablesMinor: debt.receivables,
        payablesMinor: debt.payables,
        netPositionMinor,
        wallets: walletDist,
        budgetStats: {
          budgetedCount,
          totalDailyBudgetMinor,
          todaySpentMinor,
          utilizationPct,
        },
        dailyTrend,
        monthlyBars,
        expenseCategories,
      };
    });
  }, [wallets, activeFilter, transactions, todayIso, walletConfigs, walletColors, debtByCurrency, startDateCutoff]);

  const fmt = (minor: number, curr: string) =>
    mask ? '••••' : formatMinor(minor, curr, { hideZeroDecimals: true });

  if (wallets.length === 0) {
    return (
      <View
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.border,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
        }}
      >
        <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
          Create a wallet to view your Global Financial Dashboard.
        </Text>
      </View>
    );
  }

  return (
    <Animated.View style={{ gap: 12, opacity: fade }}>
      {/* Date Range & Wallet Filters */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {RANGE_CHIPS.map((opt) => {
            const active = range === opt.id;
            return (
              <Pressable
                key={opt.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setRange(opt.id)}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: active ? theme.accent : theme.surface,
                  borderWidth: 1,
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
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {wallets.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6 }}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setWalletFilter('all')}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 999,
                backgroundColor: walletFilter === 'all' ? theme.accent : theme.surface,
                borderWidth: 1,
                borderColor: walletFilter === 'all' ? theme.accent : theme.border,
              }}
            >
              <Text
                style={{
                  color: walletFilter === 'all' ? theme.onAccent : theme.textSecondary,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                All Wallets
              </Text>
            </Pressable>
            {wallets.map((w) => {
              const active = walletFilter === w.id;
              return (
                <Pressable
                  key={w.id}
                  accessibilityRole="button"
                  onPress={() => setWalletFilter(w.id)}
                  style={{
                    paddingHorizontal: 12,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderWidth: 1,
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
                    {w.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      {summaries.map((s) => {
        const maxDay = Math.max(1, ...s.dailyTrend.map((d) => d.amountMinor));
        const activeDay =
          s.dailyTrend.find((d) => d.iso === selectedDayIso) ??
          s.dailyTrend[s.dailyTrend.length - 1];
        const maxMonth = Math.max(
          1,
          ...s.monthlyBars.flatMap((m) => [m.incomeMinor, m.expenseMinor])
        );

        return (
          <View key={s.currency} style={{ gap: 12 }}>
            {/* 1. Hero Net Financial Position Card */}
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 20,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700', letterSpacing: 0.6 }}>
                  NET FINANCIAL POSITION · {s.currency}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>
                  {range === 'all' ? 'All time' : `Last ${range.toUpperCase()}`}
                </Text>
              </View>

              <Text
                style={{
                  color: theme.textPrimary,
                  fontSize: 32,
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                  letterSpacing: -0.8,
                }}
              >
                {fmt(s.netPositionMinor, s.currency)}
              </Text>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 14, padding: 11 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                    TOTAL BALANCES
                  </Text>
                  <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                    {fmt(s.totalBalanceMinor, s.currency)}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 14, padding: 11 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                    RECEIVABLES / PAYABLES
                  </Text>
                  <Text style={{ color: theme.income, fontSize: 12.5, fontWeight: '700', marginTop: 3 }}>
                    +{fmt(s.receivablesMinor, s.currency)}
                  </Text>
                  <Text style={{ color: theme.expense, fontSize: 12.5, fontWeight: '700' }}>
                    −{fmt(s.payablesMinor, s.currency)}
                  </Text>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 14, padding: 11 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                    INCOME ({range.toUpperCase()})
                  </Text>
                  <Text style={{ color: theme.income, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                    {fmt(s.totalIncomeMinor, s.currency)}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 14, padding: 11 }}>
                  <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                    EXPENSES ({range.toUpperCase()})
                  </Text>
                  <Text style={{ color: theme.expense, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                    {fmt(s.totalExpenseMinor, s.currency)}
                  </Text>
                </View>
              </View>
            </View>

            {/* 2. Daily Spending Trends (Interactive 7-Day Bar Chart) */}
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 20,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View>
                  <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                    Daily Spending Trend
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                    Tap any day to inspect
                  </Text>
                </View>
                {activeDay ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: theme.expense, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                      {fmt(activeDay.amountMinor, s.currency)}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11 }}>{activeDay.iso}</Text>
                  </View>
                ) : null}
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  height: 110,
                  gap: 6,
                  paddingTop: 10,
                }}
              >
                {s.dailyTrend.map((pt) => {
                  const pct = Math.max(8, Math.round((pt.amountMinor / maxDay) * 100));
                  const isSel = activeDay?.iso === pt.iso;
                  return (
                    <Pressable
                      key={pt.iso}
                      accessibilityRole="button"
                      accessibilityLabel={`${pt.iso} ${fmt(pt.amountMinor, s.currency)}`}
                      onPress={() => setSelectedDayIso(pt.iso)}
                      style={{ flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 6 }}
                    >
                      <View
                        style={{
                          width: '72%',
                          height: `${pt.amountMinor > 0 ? pct : 6}%`,
                          borderRadius: 8,
                          backgroundColor:
                            pt.amountMinor === 0
                              ? theme.surfaceElevated
                              : isSel
                                ? theme.expense
                                : theme.accent + 'AA',
                        }}
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: isSel ? '800' : '600',
                          color: isSel ? theme.textPrimary : theme.textMuted,
                        }}
                      >
                        {pt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Income vs Expense (Last 3 Months Grouped Bar Chart) */}
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 20,
                padding: 16,
                gap: 12,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                  Income vs Expense
                </Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.income }} />
                    <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '600' }}>Income</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.expense }} />
                    <Text style={{ color: theme.textSecondary, fontSize: 11, fontWeight: '600' }}>Expense</Text>
                  </View>
                </View>
              </View>

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: 'space-around',
                  height: 110,
                  paddingTop: 8,
                }}
              >
                {s.monthlyBars.map((mb) => {
                  const incH = mb.incomeMinor > 0 ? Math.max(10, Math.round((mb.incomeMinor / maxMonth) * 100)) : 5;
                  const expH = mb.expenseMinor > 0 ? Math.max(10, Math.round((mb.expenseMinor / maxMonth) * 100)) : 5;
                  return (
                    <View key={mb.prefix} style={{ alignItems: 'center', gap: 6, flex: 1, height: '100%', justifyContent: 'flex-end' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, flex: 1, width: '100%', justifyContent: 'center' }}>
                        <View
                          style={{
                            width: 18,
                            height: `${incH}%`,
                            borderRadius: 6,
                            backgroundColor: mb.incomeMinor > 0 ? theme.income : theme.surfaceElevated,
                          }}
                        />
                        <View
                          style={{
                            width: 18,
                            height: `${expH}%`,
                            borderRadius: 6,
                            backgroundColor: mb.expenseMinor > 0 ? theme.expense : theme.surfaceElevated,
                          }}
                        />
                      </View>
                      <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>
                        {mb.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 4. Category Breakdown (Stacked Bar + Tap Drill-Down) */}
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 20,
                padding: 16,
                gap: 10,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                  Category Breakdown
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>Tap row to drill down</Text>
              </View>

              {s.expenseCategories.length === 0 ? (
                <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                  No ordinary expenses in this period.
                </Text>
              ) : (
                <>
                  {/* Multi-color stacked proportional bar */}
                  <View
                    style={{
                      flexDirection: 'row',
                      height: 10,
                      borderRadius: 999,
                      overflow: 'hidden',
                      backgroundColor: theme.surfaceElevated,
                      gap: 2,
                    }}
                  >
                    {s.expenseCategories.map((c) => (
                      <View
                        key={'seg-' + c.category}
                        style={{
                          flex: Math.max(1, c.pct),
                          backgroundColor: c.color,
                        }}
                      />
                    ))}
                  </View>

                  {s.expenseCategories.map((c) => {
                    const isOpen = expandedCat === `${s.currency}:${c.category}`;
                    return (
                      <View key={c.category} style={{ gap: 5 }}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setExpandedCat(isOpen ? '' : `${s.currency}:${c.category}`)
                          }
                          style={{ gap: 4, paddingVertical: 2 }}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                              <Ionicons
                                name={c.icon as keyof typeof Ionicons.glyphMap}
                                size={14}
                                color={c.color}
                              />
                              <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
                                {c.category}
                              </Text>
                            </View>
                            <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                              {fmt(c.amountMinor, s.currency)} · {c.pct}%
                            </Text>
                          </View>
                          <View
                            style={{
                              height: 6,
                              borderRadius: 999,
                              backgroundColor: theme.surfaceElevated,
                              overflow: 'hidden',
                            }}
                          >
                            <View
                              style={{
                                height: '100%',
                                width: `${Math.max(4, c.pct)}%`,
                                borderRadius: 999,
                                backgroundColor: c.color,
                              }}
                            />
                          </View>
                        </Pressable>

                        {isOpen && c.recentTxs.length > 0 && (
                          <View
                            style={{
                              backgroundColor: theme.surfaceElevated,
                              borderRadius: 10,
                              padding: 8,
                              gap: 4,
                            }}
                          >
                            {c.recentTxs.map((tx) => (
                              <View
                                key={tx.id}
                                style={{ flexDirection: 'row', justifyContent: 'space-between' }}
                              >
                                <Text
                                  numberOfLines={1}
                                  style={{ color: theme.textSecondary, fontSize: 12, flex: 1 }}
                                >
                                  {localDay(tx)} · {tx.note || c.category}
                                </Text>
                                <Text
                                  style={{
                                    color: theme.textPrimary,
                                    fontSize: 12,
                                    fontWeight: '700',
                                    fontVariant: ['tabular-nums'],
                                  }}
                                >
                                  {fmt(tx.amountMinor, s.currency)}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </>
              )}
            </View>

            {/* 5. Wallet Comparison */}
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 20,
                padding: 16,
                gap: 10,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                Wallet Comparison · {s.currency}
              </Text>
              {s.wallets.map((w) => (
                <View key={w.id} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: w.swatch }} />
                      <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
                        {w.name}
                      </Text>
                    </View>
                    <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
                      {fmt(w.balanceMinor, s.currency)} · {w.sharePct}%
                    </Text>
                  </View>
                  <View
                    style={{
                      height: 7,
                      borderRadius: 999,
                      backgroundColor: theme.surfaceElevated,
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        height: '100%',
                        width: `${Math.max(4, w.sharePct)}%`,
                        borderRadius: 999,
                        backgroundColor: w.swatch,
                      }}
                    />
                  </View>
                </View>
              ))}
            </View>

            {/* 6. Budget Performance */}
            {s.budgetStats.budgetedCount > 0 && (
              <View
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  borderWidth: 1,
                  borderRadius: 20,
                  padding: 16,
                  gap: 10,
                }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                    Budget Performance
                  </Text>
                  <View
                    style={{
                      paddingHorizontal: 8,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor:
                        s.budgetStats.utilizationPct > 100
                          ? '#EF444422'
                          : s.budgetStats.utilizationPct > 80
                            ? '#F59E0B22'
                            : '#10B98122',
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color:
                          s.budgetStats.utilizationPct > 100
                            ? theme.expense
                            : s.budgetStats.utilizationPct > 80
                              ? '#F59E0B'
                              : theme.income,
                      }}
                    >
                      {s.budgetStats.utilizationPct > 100
                        ? 'Over daily pace'
                        : s.budgetStats.utilizationPct > 80
                          ? 'Near limit'
                          : 'On track'}
                    </Text>
                  </View>
                </View>

                <View
                  style={{
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: theme.surfaceElevated,
                    overflow: 'hidden',
                  }}
                >
                  <View
                    style={{
                      height: '100%',
                      width: `${Math.min(100, Math.max(4, s.budgetStats.utilizationPct))}%`,
                      borderRadius: 999,
                      backgroundColor:
                        s.budgetStats.utilizationPct > 100 ? theme.expense : theme.accent,
                    }}
                  />
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.textSecondary, fontSize: 12.5 }}>
                    Spent today: {fmt(s.budgetStats.todaySpentMinor, s.currency)}
                  </Text>
                  <Text style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' }}>
                    Daily budget: {fmt(s.budgetStats.totalDailyBudgetMinor, s.currency)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        );
      })}
    </Animated.View>
  );
}
