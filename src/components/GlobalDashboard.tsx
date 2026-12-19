import { resolveWalletCardConfig, usePreferences } from '@/components/Preferences';
import { getSyncMeta } from '@/data/sqlite';
import { isCashMovement } from '@/domain/effects';
import { computeWalletMetrics } from '@/domain/ledger';
import { formatMinor } from '@/domain/money';
import { outstanding, PlanningSchema } from '@/domain/planning';
import { categoryName } from '@/domain/reports';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import React, { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';

interface CurrencySummary {
  currency: string;
  totalBalanceMinor: number;
  totalIncomeMinor: number;
  totalExpenseMinor: number;
  receivablesMinor: number;
  payablesMinor: number;
  netPositionMinor: number;
  wallets: { id: string; name: string; balanceMinor: number; sharePct: number }[];
  budgetStats: {
    budgetedCount: number;
    totalDailyBudgetMinor: number;
    todaySpentMinor: number;
  };
  expenseCategories: { category: string; amountMinor: number; pct: number }[];
  incomeCategories: { category: string; amountMinor: number; pct: number }[];
}

export function GlobalDashboard() {
  const theme = useSpendlyTheme();
  const {
    value: { walletConfigs, mask },
  } = usePreferences();
  const { user, wallets, transactions, todayIso } = useSpendly();
  const [debtByCurrency, setDebtByCurrency] = useState<
    Record<string, { receivables: number; payables: number }>
  >({});

  useEffect(() => {
    let active = true;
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
          // Ignore malformed local plan entry
        }
      }
      if (active) setDebtByCurrency(map);
    }
    void loadDebts();
    return () => {
      active = false;
    };
  }, [user?.id, wallets, transactions.length]);

  const summaries = useMemo<CurrencySummary[]>(() => {
    const byCurr = new Map<string, typeof wallets>();
    for (const w of wallets) {
      const list = byCurr.get(w.currencyCode) ?? [];
      list.push(w);
      byCurr.set(w.currencyCode, list);
    }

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
        if (cfg.hasBudgetEnd) {
          budgetedCount += 1;
          totalDailyBudgetMinor += Math.max(0, m.avgDailyBudgetMinor);
          todaySpentMinor += m.todayExpenseMinor;
        }
        return { id: w.id, name: w.name, balanceMinor: m.balanceMinor };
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
      const expCatMap = new Map<string, number>();
      const incCatMap = new Map<string, number>();

      for (const tx of transactions) {
        if (tx.deletedAt !== null || !walletIds.has(tx.walletId)) continue;
        // Strictly exclude transfers, opening balance, balance adjustments, and loan principal/repayments
        if (tx.type === 'transfer' || isCashMovement(tx)) continue;

        const cat = categoryName(tx.category);
        if (tx.type === 'expense') {
          totalExpenseMinor += tx.amountMinor;
          expCatMap.set(cat, (expCatMap.get(cat) ?? 0) + tx.amountMinor);
        } else if (tx.type === 'income') {
          totalIncomeMinor += tx.amountMinor;
          incCatMap.set(cat, (incCatMap.get(cat) ?? 0) + tx.amountMinor);
        }
      }

      const debt = debtByCurrency[currency] ?? { receivables: 0, payables: 0 };
      const netPositionMinor = totalBalanceMinor + debt.receivables - debt.payables;

      const expenseCategories = Array.from(expCatMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([category, amountMinor]) => ({
          category,
          amountMinor,
          pct: totalExpenseMinor > 0 ? Math.round((amountMinor / totalExpenseMinor) * 100) : 0,
        }));

      const incomeCategories = Array.from(incCatMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([category, amountMinor]) => ({
          category,
          amountMinor,
          pct: totalIncomeMinor > 0 ? Math.round((amountMinor / totalIncomeMinor) * 100) : 0,
        }));

      return {
        currency,
        totalBalanceMinor,
        totalIncomeMinor,
        totalExpenseMinor,
        receivablesMinor: debt.receivables,
        payablesMinor: debt.payables,
        netPositionMinor,
        wallets: walletDist,
        budgetStats: { budgetedCount, totalDailyBudgetMinor, todaySpentMinor },
        expenseCategories,
        incomeCategories,
      };
    });
  }, [wallets, transactions, todayIso, walletConfigs, debtByCurrency]);

  const fmt = (minor: number, curr: string) =>
    mask ? '••••' : formatMinor(minor, curr, { hideZeroDecimals: true });

  if (summaries.length === 0) {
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
    <View style={{ gap: 14 }}>
      {summaries.map((s) => (
        <View key={s.currency} style={{ gap: 12 }}>
          {/* Hero Net Position + Core 4 Metrics */}
          <View
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 18,
              padding: 16,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
                NET FINANCIAL POSITION · {s.currency}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 11, fontWeight: '600' }}>
                {s.wallets.length} {s.wallets.length === 1 ? 'wallet' : 'wallets'}
              </Text>
            </View>

            <Text
              style={{
                color: theme.textPrimary,
                fontSize: 30,
                fontWeight: '800',
                fontVariant: ['tabular-nums'],
                letterSpacing: -0.6,
              }}
            >
              {fmt(s.netPositionMinor, s.currency)}
            </Text>

            <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
              Total Balances + Receivables − Payables (transfers & loans excluded from income/expense)
            </Text>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                  TOTAL BALANCES
                </Text>
                <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                  {fmt(s.totalBalanceMinor, s.currency)}
                </Text>
              </View>
              <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                  RECEIVABLES / PAYABLES
                </Text>
                <Text style={{ color: theme.income, fontSize: 13, fontWeight: '700', marginTop: 3 }}>
                  +{fmt(s.receivablesMinor, s.currency)}
                </Text>
                <Text style={{ color: theme.expense, fontSize: 13, fontWeight: '700' }}>
                  −{fmt(s.payablesMinor, s.currency)}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                  TOTAL INCOME
                </Text>
                <Text style={{ color: theme.income, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                  {fmt(s.totalIncomeMinor, s.currency)}
                </Text>
              </View>
              <View style={{ flex: 1, backgroundColor: theme.surfaceElevated, borderRadius: 12, padding: 10 }}>
                <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                  TOTAL EXPENSES
                </Text>
                <Text style={{ color: theme.expense, fontSize: 15, fontWeight: '700', marginTop: 3 }}>
                  {fmt(s.totalExpenseMinor, s.currency)}
                </Text>
              </View>
            </View>
          </View>

          {/* Wallet Distribution */}
          <View
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 18,
              padding: 16,
              gap: 10,
            }}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
              Wallet Distribution · {s.currency}
            </Text>
            {s.wallets.map((w) => (
              <View key={w.id} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
                    {w.name}
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 13, fontWeight: '600' }}>
                    {fmt(w.balanceMinor, s.currency)} · {w.sharePct}%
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
                      width: `${Math.max(4, w.sharePct)}%`,
                      borderRadius: 999,
                      backgroundColor: theme.accent,
                    }}
                  />
                </View>
              </View>
            ))}
          </View>

          {/* Budget Statistics */}
          {s.budgetStats.budgetedCount > 0 && (
            <View
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 18,
                padding: 16,
                gap: 8,
              }}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
                Budget Statistics · {s.budgetStats.budgetedCount} budgeted{' '}
                {s.budgetStats.budgetedCount === 1 ? 'wallet' : 'wallets'}
              </Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Combined Daily Budget</Text>
                <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                  {fmt(s.budgetStats.totalDailyBudgetMinor, s.currency)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Spent Today (Budgeted)</Text>
                <Text style={{ color: theme.expense, fontSize: 13, fontWeight: '700' }}>
                  {fmt(s.budgetStats.todaySpentMinor, s.currency)}
                </Text>
              </View>
            </View>
          )}

          {/* Category Analysis */}
          <View
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              borderWidth: 1,
              borderRadius: 18,
              padding: 16,
              gap: 10,
            }}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '700' }}>
              Category Analysis · {s.currency}
            </Text>
            {s.expenseCategories.length === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                No ordinary expenses recorded yet.
              </Text>
            ) : (
              s.expenseCategories.map((c) => (
                <View key={c.category} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '600' }}>
                      {c.category}
                    </Text>
                    <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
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
                        backgroundColor: theme.expense,
                      }}
                    />
                  </View>
                </View>
              ))
            )}
          </View>
        </View>
      ))}
    </View>
  );
}
