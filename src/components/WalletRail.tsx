import { resolveWalletCardConfig, usePreferences } from '@/components/Preferences';
import { syncHomeWidget } from '@/data/widgetBridge';
import { dayInZone, localDay } from '@/domain/calendar';
import { isReserved } from '@/domain/effects';
import { computeWalletMetrics } from '@/domain/ledger';
import { formatMinor } from '@/domain/money';
import { WALLET_KIND_LABELS } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import { resolveWalletColor } from '@/theme/walletColors';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function formatShortIsoDate(iso: string): string {
  const parts = iso.split('-');
  const m = Number.parseInt(parts[1] ?? '0', 10);
  const d = Number.parseInt(parts[2] ?? '0', 10);
  const month = SHORT_MONTHS[m - 1];
  if (!month || !Number.isFinite(d) || d <= 0) return iso;
  return `${month} ${d}`;
}

function formatCompactAccount(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 12) return trimmed;
  return `···${trimmed.slice(-4)}`;
}

export const WalletRail = React.memo(function WalletRail({
  width,
  open,
  lock,
  disabled,
}: {
  width: number;
  open: () => void;
  lock: (busy: boolean) => void;
  disabled: boolean;
}) {
  const { wallets, activeWallet, transactions, todayIso, setActiveWalletId } = useSpendly();
  const theme = useSpendlyTheme();
  const {
    value: {
      mask,
      language,
      showEndDate,
      showSpentToday,
      showAvgBudget,
      walletColors,
      walletConfigs,
    },
    save: savePref,
  } = usePreferences();
  const bn = language === 'Bangla';
  const rail = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selected = Math.max(
    0,
    wallets.findIndex((w) => w.id === activeWallet?.id)
  );
  const multiple = wallets.length > 1;
  const size = width;
  const stride = size + 12;

  const inactiveInk = theme.textPrimary;
  const inactiveMutedInk = theme.textMuted;
  const inactiveDivider = theme.border;
  const inactivePillBg = theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)';
  const inactivePillText = theme.textSecondary;

  const walletStats = useMemo(() => {
    const validToday =
      typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
        ? todayIso
        : dayInZone(new Date().toISOString());
    const nowIso = new Date().toISOString();

    return wallets.map((w) => {
      const walletToday =
        w.id === activeWallet?.id
          ? validToday
          : w.timeZone
            ? dayInZone(nowIso, w.timeZone)
            : validToday;
      const monthPrefix = walletToday.slice(0, 7);
      const metrics = computeWalletMetrics(w, transactions, walletToday);

      let monthExpenseMinor = 0;
      let monthIncomeMinor = 0;
      for (const tx of transactions) {
        if (tx.deletedAt !== null || tx.walletId !== w.id) continue;
        if (tx.type === 'transfer' || isReserved(tx.category)) continue;
        const txDay = localDay(tx);
        if (!txDay.startsWith(monthPrefix)) continue;
        if (tx.type === 'expense') monthExpenseMinor += tx.amountMinor;
        if (tx.type === 'income') monthIncomeMinor += tx.amountMinor;
      }

      return { metrics, monthExpenseMinor, monthIncomeMinor };
    });
  }, [wallets, transactions, todayIso]);

  useEffect(() => {
    lock(false);
    rail.current?.scrollTo({ x: selected * stride, animated: false });
  }, [selected, stride, lock, multiple]);

  function commitIndex(offset: number) {
    const index = Math.min(wallets.length - 1, Math.max(0, Math.round(offset / stride)));
    const wallet = wallets[index];
    if (wallet && !disabled && index !== selected) {
      setActiveWalletId(wallet.id);
    }
    lock(false);
  }

  const globalShowLeft = showSpentToday !== false;
  const globalShowRight = showAvgBudget !== false;
  const globalShowDate = showEndDate !== false;

  useEffect(() => {
    const w = wallets[selected];
    const entry = walletStats[selected];
    if (!w || !entry) return;
    const { metrics: m, monthExpenseMinor, monthIncomeMinor } = entry;
    const fmt = (n: number) =>
      mask ? '••••' : formatMinor(n, w.currencyCode, { hideZeroDecimals: true });
    const cfg = resolveWalletCardConfig(w.id, w.kind, walletConfigs);
    const badgeText = cfg.hasBudgetEnd
      ? m.isPeriodEnded
        ? 'Ended'
        : `${m.remainingDays}d left`
      : cfg.accountNumber.trim()
        ? formatCompactAccount(cfg.accountNumber)
        : WALLET_KIND_LABELS[w.kind];
    const leftLabel =
      cfg.leftStat === 'spent_month'
        ? 'SPENT MONTH'
        : bn
          ? 'AJKER KHOROCH'
          : 'SPENT TODAY';
    const leftValue =
      cfg.leftStat === 'none'
        ? '—'
        : cfg.leftStat === 'spent_month'
          ? fmt(monthExpenseMinor)
          : fmt(m.todayExpenseMinor);
    const rightLabel =
      cfg.rightStat === 'month_income'
        ? 'MONTH INCOME'
        : m.balanceMinor < 0
          ? 'SHORTFALL'
          : m.isPeriodEnded
            ? 'BUDGET'
            : 'DAILY BUDGET';
    const rightValue =
      cfg.rightStat === 'none' || (cfg.rightStat === 'daily_budget' && !cfg.hasBudgetEnd)
        ? '—'
        : cfg.rightStat === 'month_income'
          ? fmt(monthIncomeMinor)
          : m.balanceMinor < 0
            ? fmt(-m.balanceMinor)
            : m.isPeriodEnded
              ? 'Renew'
              : fmt(m.avgDailyBudgetLeftMinor);

    syncHomeWidget({
      walletName: w.name,
      balanceText: fmt(m.balanceMinor),
      badgeText,
      leftLabel,
      leftValue,
      rightLabel,
      rightValue,
    });
  }, [wallets, selected, walletStats, mask, walletConfigs, bn]);

  return (
    <View>
      <ScrollView
        ref={rail}
        horizontal
        scrollEnabled={multiple && !disabled}
        snapToInterval={stride}
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        style={{ width, flexGrow: 0 }}
        contentContainerStyle={{ gap: 12 }}
        onScrollBeginDrag={() => {
          if (multiple && !disabled) lock(true);
        }}
        onMomentumScrollEnd={(event) => commitIndex(event.nativeEvent.contentOffset.x)}
        onScrollEndDrag={(event) => {
          const vx = Math.abs(event.nativeEvent.velocity?.x ?? 0);
          if (vx < 0.05) {
            commitIndex(event.nativeEvent.contentOffset.x);
          }
        }}
      >
        {wallets.map((w, i) => {
          const entry = walletStats[i];
          if (!entry) return null;
          const { metrics: m, monthExpenseMinor, monthIncomeMinor } = entry;
          const fmt = (n: number) =>
            mask ? '••••' : formatMinor(n, w.currencyCode, { hideZeroDecimals: true });
          const current = i === selected;
          const wColor = resolveWalletColor(w.id, w.kind, walletColors, i);
          const cfg = resolveWalletCardConfig(w.id, w.kind, walletConfigs);

          const ink = current ? wColor.ink : inactiveInk;
          const subInk = current ? wColor.mutedInk : inactiveMutedInk;
          const cardDivider = current ? wColor.divider : inactiveDivider;
          const cardPillBg = current ? wColor.pillBg : inactivePillBg;
          const cardPillText = current ? wColor.pillText : inactivePillText;

          const badgeText = cfg.hasBudgetEnd
            ? m.isPeriodEnded
              ? 'Ended · Renew'
              : `${m.remainingDays}${m.remainingDays === 1 ? ' day left' : ' days left'}${globalShowDate ? ` · ${formatShortIsoDate(w.budgetEndDate)}` : ''}`
            : cfg.accountNumber.trim()
              ? formatCompactAccount(cfg.accountNumber)
              : WALLET_KIND_LABELS[w.kind];

          const showLeft = globalShowLeft && cfg.leftStat !== 'none';
          const showRight =
            globalShowRight &&
            cfg.rightStat !== 'none' &&
            (cfg.rightStat !== 'daily_budget' || cfg.hasBudgetEnd);
          const showStatsRow = showLeft || showRight;

          const leftLabel =
            cfg.leftStat === 'spent_month'
              ? 'SPENT THIS MONTH'
              : bn
                ? 'AJKER KHOROCH'
                : 'SPENT TODAY';
          const leftValue =
            cfg.leftStat === 'spent_month' ? fmt(monthExpenseMinor) : fmt(m.todayExpenseMinor);

          const rightLabel =
            cfg.rightStat === 'month_income'
              ? 'MONTH INCOME'
              : m.balanceMinor < 0
                ? 'SHORTFALL'
                : m.isPeriodEnded
                  ? 'BUDGET'
                  : bn
                    ? 'DAILY BUDGET'
                    : 'DAILY BUDGET';
          const rightValue =
            cfg.rightStat === 'month_income'
              ? fmt(monthIncomeMinor)
              : m.balanceMinor < 0
                ? fmt(-m.balanceMinor)
                : m.isPeriodEnded
                  ? 'Renew'
                  : fmt(m.avgDailyBudgetLeftMinor);

          return (
            <Pressable
              key={w.id}
              testID={'wallet-' + i}
              accessibilityRole={Platform.OS === 'web' ? undefined : 'button'}
              accessibilityState={{ selected: current }}
              accessibilityHint={current ? 'Open wallets list' : 'Select wallet'}
              disabled={disabled}
              onPress={() => (current ? open() : setActiveWalletId(w.id))}
              style={({ pressed }) => [
                styles.card,
                {
                  width: size,
                  opacity: pressed ? 0.93 : 1,
                  backgroundColor: current
                    ? wColor.cardBg
                    : theme.isDark
                      ? '#1C1E23'
                      : '#F2F3F5',
                  borderWidth: 1,
                  borderColor: current
                    ? 'rgba(0, 0, 0, 0.06)'
                    : theme.isDark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : '#E2E8F0',
                },
              ]}
            >
              {/* Top Row: Wallet Identity + 1-Tap Privacy Toggle + Smart Badge */}
              <View style={styles.topRow}>
                <Ionicons
                  name={w.kind === 'bank' ? 'business-outline' : 'wallet-outline'}
                  size={19}
                  color={ink}
                />
                <Text numberOfLines={1} style={[styles.walletName, { color: ink }]}>
                  {w.name}
                </Text>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={mask ? 'Show amounts' : 'Hide amounts'}
                  hitSlop={10}
                  onPress={(e) => {
                    e.stopPropagation();
                    savePref({ mask: !mask });
                  }}
                  style={styles.eyeBtn}
                >
                  <Ionicons
                    name={mask ? 'eye-off-outline' : 'eye-outline'}
                    size={16}
                    color={subInk}
                  />
                </Pressable>

                <View style={[styles.daysPill, { backgroundColor: cardPillBg }]}>
                  <Text style={[styles.daysPillText, { color: cardPillText }]}>
                    {badgeText}
                  </Text>
                </View>
              </View>

              {/* Center: Balance Figure */}
              <Text
                testID={'balance-' + i}
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.balance, { color: ink }]}
              >
                {fmt(m.balanceMinor)}
              </Text>

              {/* Bottom: Per-Wallet Configurable 2-Column Strip */}
              {showStatsRow ? (
                <View style={[styles.statsRow, { borderTopColor: cardDivider }]}>
                  {showLeft ? (
                    <View style={styles.statCol}>
                      <Text style={[styles.statLabel, { color: subInk }]}>{leftLabel}</Text>
                      <Text numberOfLines={1} style={[styles.statValue, { color: ink }]}>
                        {leftValue}
                      </Text>
                    </View>
                  ) : null}

                  {showLeft && showRight ? (
                    <View style={[styles.statDivider, { backgroundColor: cardDivider }]} />
                  ) : null}

                  {showRight ? (
                    <View style={[styles.statCol, showLeft && styles.statColRight]}>
                      <Text style={[styles.statLabel, { color: subInk }]}>{rightLabel}</Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.statValue,
                          {
                            color:
                              cfg.rightStat === 'daily_budget' && m.balanceMinor < 0
                                ? '#D92D20'
                                : ink,
                          },
                        ]}
                      >
                        {rightValue}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>

      {multiple && (
        <View
          accessible
          accessibilityLabel={`${activeWallet?.name}, wallet ${selected + 1} of ${wallets.length}`}
          style={styles.dotsRow}
        >
          {wallets.map((w, i) => {
            const wColor = resolveWalletColor(w.id, w.kind, walletColors, i);
            return (
              <Pressable
                key={w.id}
                hitSlop={8}
                onPress={() => !disabled && setActiveWalletId(w.id)}
                style={[
                  styles.dot,
                  {
                    width: i === selected ? 24 : 7,
                    backgroundColor:
                      i === selected
                        ? theme.isDark
                          ? wColor.dotDark
                          : wColor.dotLight
                        : theme.isDark
                          ? 'rgba(255, 255, 255, 0.34)'
                          : 'rgba(14, 36, 25, 0.22)',
                  },
                ]}
              />
            );
          })}
          <Text
            style={{
              marginLeft: 6,
              fontSize: 11,
              fontWeight: '600',
              color: theme.isDark ? 'rgba(235, 235, 245, 0.55)' : 'rgba(14, 36, 25, 0.50)',
              fontVariant: ['tabular-nums'],
            }}
          >
            {selected + 1}/{wallets.length}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 10,
    borderRadius: 24,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  walletName: {
    flex: 1,
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: -0.2,
  },
  eyeBtn: {
    padding: 4,
  },
  daysPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  daysPillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  balance: {
    letterSpacing: -1,
    fontSize: 33,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 1,
    marginBottom: 3,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 12,
  },
  statCol: {
    flex: 1,
    gap: 2,
  },
  statColRight: {
    alignItems: 'flex-end',
  },
  statDivider: {
    width: 1,
    height: 24,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.65,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    paddingTop: 8,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
});
