import { usePreferences } from '@/components/Preferences';
import { dayInZone } from '@/domain/calendar';
import { computeWalletMetrics } from '@/domain/ledger';
import { formatMinor } from '@/domain/money';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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
    value: { mask, language },
    save: savePref,
  } = usePreferences();
  const bn = language === 'Bangla';
  const rail = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const selected = Math.max(
    0,
    wallets.findIndex((w) => w.id === activeWallet?.id)
  );
  const multiple = wallets.length > 1;
  // Keep full normal wallet card width even when multiple wallets exist (zero shrinking!)
  const size = width;
  const stride = size + 12;
  // Active card uses crisp luminous mint (#E2F9EB) in both Light & Dark for effortless legibility
  const activeInk = '#0B1F14';
  const activeMutedInk = 'rgba(11, 31, 20, 0.62)';
  const activeDivider = 'rgba(11, 31, 20, 0.12)';
  const activePillBg = 'rgba(8, 117, 75, 0.13)';
  const activePillText = '#065F3E';

  const inactiveInk = theme.textPrimary;
  const inactiveMutedInk = theme.textMuted;
  const inactiveDivider = theme.border;
  const inactivePillBg = theme.isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)';
  const inactivePillText = theme.textSecondary;

  // Memoize per-wallet metrics so renders never allocate Date/Intl per frame
  const walletMetrics = useMemo(() => {
    const validToday =
      typeof todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)
        ? todayIso
        : dayInZone(new Date().toISOString());
    const nowRef = `${validToday}T12:00:00.000Z`;
    return wallets.map((w) =>
      computeWalletMetrics(
        w,
        transactions,
        w.timeZone ? dayInZone(nowRef, w.timeZone) : validToday
      )
    );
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
          const m = walletMetrics[i];
          if (!m) return null;
          const fmt = (n: number) =>
            mask ? '••••' : formatMinor(n, w.currencyCode, { hideZeroDecimals: true });
          const current = i === selected;
          const ink = current ? activeInk : inactiveInk;
          const subInk = current ? activeMutedInk : inactiveMutedInk;
          const cardDivider = current ? activeDivider : inactiveDivider;
          const cardPillBg = current ? activePillBg : inactivePillBg;
          const cardPillText = current ? activePillText : inactivePillText;

          return (
            <Pressable
              key={w.id}
              testID={'wallet-' + i}
              accessibilityRole="button"
              accessibilityState={{ selected: current }}
              accessibilityHint={current ? 'Open wallet details' : 'Select wallet'}
              disabled={disabled}
              onPress={() => (current ? open() : setActiveWalletId(w.id))}
              style={({ pressed }) => [
                styles.card,
                {
                  width: size,
                  opacity: pressed ? 0.92 : 1,
                  backgroundColor: current
                    ? theme.walletBg
                    : theme.isDark
                      ? '#1E2025'
                      : '#F2F3F5',
                  borderWidth: current ? 2 : 1,
                  borderColor: current
                    ? theme.isDark
                      ? '#34D399'
                      : '#148458'
                    : theme.isDark
                      ? 'rgba(255, 255, 255, 0.10)'
                      : '#DDE3EC',
                },
              ]}
            >
              {/* Top Row: Wallet Identity + 1-Tap Privacy Toggle + Days Pill */}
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
                    {m.isPeriodEnded
                      ? 'Ended · Renew'
                      : `${m.remainingDays}${m.remainingDays === 1 ? ' day left' : ' days left'}`}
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

              {/* Bottom: Clean 2-Column Spent Today / Avg per Day Strip */}
              <View style={[styles.statsRow, { borderTopColor: cardDivider }]}>
                <View style={styles.statCol}>
                  <Text style={[styles.statLabel, { color: subInk }]}>
                    {bn ? 'AJKER KHOROCH' : 'SPENT TODAY'}
                  </Text>
                  <Text numberOfLines={1} style={[styles.statValue, { color: ink }]}>
                    {fmt(m.todayExpenseMinor)}
                  </Text>
                </View>

                <View style={[styles.statDivider, { backgroundColor: cardDivider }]} />

                <View style={[styles.statCol, styles.statColRight]}>
                  <Text style={[styles.statLabel, { color: subInk }]}>
                    {m.balanceMinor < 0
                      ? 'SHORTFALL'
                      : m.isPeriodEnded
                        ? 'BUDGET'
                        : bn
                          ? 'PROTIDIN AVG'
                          : 'AVG / DAY'}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.statValue,
                      { color: m.balanceMinor < 0 ? '#D92D20' : ink },
                    ]}
                  >
                    {m.balanceMinor < 0
                      ? fmt(-m.balanceMinor)
                      : m.isPeriodEnded
                        ? 'Renew'
                        : fmt(m.avgDailyBudgetLeftMinor)}
                  </Text>
                </View>
              </View>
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
          {wallets.map((w, i) => (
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
                        ? '#30D158'
                        : '#08754B'
                      : theme.isDark
                        ? 'rgba(255, 255, 255, 0.36)'
                        : 'rgba(14, 36, 25, 0.24)',
                },
              ]}
            />
          ))}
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
    paddingTop: 14,
    paddingBottom: 12,
    borderRadius: 24,
    borderWidth: 1,
    gap: 6,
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
    fontSize: 34,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 10,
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
    height: 26,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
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
    paddingTop: 10,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
});
