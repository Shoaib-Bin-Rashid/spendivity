import { Ionicons } from '@expo/vector-icons';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { isReserved } from '@/domain/effects';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme, useThemePreference } from '@/theme/tokens';

const DesktopShellContext = createContext(false);

export function useDesktopShell(): boolean {
  return useContext(DesktopShellContext);
}

interface NavItem {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  pathname: '/' | '/history' | '/groups' | '/wallets' | '/analytics';
  section?: string;
  badge?: number;
}

const WEB_POLISH_CSS = `
[role="button"] { cursor: pointer; transition: opacity 150ms ease, background-color 150ms ease, border-color 150ms ease, transform 120ms ease; }
[role="button"]:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
input:focus-visible, textarea:focus-visible { outline: 2px solid currentColor; outline-offset: 1px; }
[data-testid^="key-"] { user-select: none; -webkit-user-select: none; }
::-webkit-scrollbar { width: 7px; height: 7px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.35); border-radius: 999px; }
::-webkit-scrollbar-thumb:hover { background: rgba(148, 163, 184, 0.55); }
`;

export function DesktopShell({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 900;
  const theme = useSpendlyTheme();
  const { preference, setPreference } = useThemePreference();
  const pathname = usePathname();
  const params = useGlobalSearchParams<{ section?: string }>();
  const currentSection = typeof params.section === 'string' ? params.section : '';
  const { user, syncState, pendingCount, lastSyncedAt, transactions } = useSpendly();

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById('spendly-web-polish')) return;
    const style = document.createElement('style');
    style.id = 'spendly-web-polish';
    style.textContent = WEB_POLISH_CSS;
    document.head.appendChild(style);
  }, []);

  const uncategorizedCount = useMemo(() => {
    let count = 0;
    for (const tx of transactions) {
      if (tx.deletedAt) continue;
      if (tx.type !== 'expense' && tx.type !== 'income') continue;
      if (isReserved(tx.category)) continue;
      const cat = (tx.category ?? '').trim();
      if (!cat || cat === 'General' || cat === 'Uncategorized') count += 1;
    }
    return count;
  }, [transactions]);

  const primaryNav: NavItem[] = [
    { id: 'calc', label: 'Calculator', icon: 'calculator-outline', activeIcon: 'calculator', pathname: '/' },
    {
      id: 'history',
      label: 'History',
      icon: 'time-outline',
      activeIcon: 'time',
      pathname: '/history',
      badge: uncategorizedCount > 0 ? uncategorizedCount : undefined,
    },
    {
      id: 'insights',
      label: 'Dashboard',
      icon: 'bar-chart-outline',
      activeIcon: 'bar-chart',
      pathname: '/analytics',
      section: 'dashboard',
    },
    {
      id: 'groups',
      label: 'Groups',
      icon: 'people-outline',
      activeIcon: 'people',
      pathname: '/groups',
    },
    { id: 'wallets', label: 'Wallets', icon: 'wallet-outline', activeIcon: 'wallet', pathname: '/wallets' },
  ];

  const toolsNav: NavItem[] = [
    { id: 'loans', label: 'Lend & Borrow', icon: 'swap-horizontal-outline', activeIcon: 'swap-horizontal', pathname: '/analytics', section: 'loans' },
    { id: 'goals', label: 'Savings Goals', icon: 'flag-outline', activeIcon: 'flag', pathname: '/analytics', section: 'goals' },
    { id: 'recurring', label: 'Recurring', icon: 'repeat-outline', activeIcon: 'repeat', pathname: '/analytics', section: 'recurring' },
    { id: 'templates', label: 'Templates', icon: 'copy-outline', activeIcon: 'copy', pathname: '/analytics', section: 'templates' },
    { id: 'categories', label: 'Categories', icon: 'pricetag-outline', activeIcon: 'pricetag', pathname: '/analytics', section: 'categories' },
    { id: 'export', label: 'Export & Backup', icon: 'download-outline', activeIcon: 'download', pathname: '/analytics', section: 'export' },
  ];

  const isActive = (item: NavItem): boolean => {
    if (item.pathname === '/') return pathname === '/' || pathname === '/index';
    if (item.pathname !== '/analytics') return pathname === item.pathname;
    if (pathname !== '/analytics') return false;
    if (item.section === 'dashboard') {
      return !currentSection || currentSection === 'dashboard' || currentSection === 'insights';
    }
    return currentSection === item.section;
  };

  const navigateItem = (item: NavItem) => {
    if (isActive(item)) return;
    if (item.pathname === '/analytics') {
      router.replace({ pathname: '/analytics', params: { section: item.section ?? 'insights' } });
    } else {
      router.replace(item.pathname);
    }
  };

  const sidebarBg = theme.isDark ? '#0B0C0F' : '#F8FAFC';
  const canvasBg = theme.isDark ? '#000000' : '#F3F5F8';
  const activeBg = theme.isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(5, 150, 105, 0.10)';
  const hoverBg = theme.isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.045)';

  const syncDotColor = !user
    ? theme.textMuted
    : syncState === 'error'
      ? theme.expense
      : syncState === 'syncing' || pendingCount > 0
        ? theme.warning
        : lastSyncedAt
          ? theme.accent
          : theme.textMuted;
  const syncLabel = !user
    ? 'Guest · Offline'
    : syncState === 'syncing'
      ? 'Syncing...'
      : syncState === 'error'
        ? 'Sync paused'
        : pendingCount > 0
          ? `Pending sync (${pendingCount})`
          : lastSyncedAt
            ? 'Cloud Synced'
            : 'Connecting...';

  const renderItem = (item: NavItem) => {
    const active = isActive(item);
    return (
      <Pressable
        key={item.id}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={() => navigateItem(item)}
        style={(state) => {
          const hovered = (state as { hovered?: boolean }).hovered;
          return [
            styles.navItem,
            {
              backgroundColor: active ? activeBg : hovered ? hoverBg : 'transparent',
            },
          ];
        }}
      >
        <Ionicons
          name={active ? item.activeIcon : item.icon}
          size={18}
          color={active ? theme.accent : theme.textSecondary}
        />
        <Text
          numberOfLines={1}
          style={[
            styles.navLabel,
            {
              color: active ? theme.accent : theme.textPrimary,
              fontWeight: active ? '700' : '500',
            },
          ]}
        >
          {item.label}
        </Text>
        {item.badge ? (
          <View style={[styles.badge, { backgroundColor: theme.warningBg }]}>
            <Text style={[styles.badgeText, { color: theme.warning }]}>
              {item.badge > 99 ? '99+' : item.badge}
            </Text>
          </View>
        ) : null}
      </Pressable>
    );
  };

  const toggleTheme = () => {
    if (preference === 'dark' || (preference === 'system' && theme.isDark)) {
      setPreference('light');
    } else {
      setPreference('dark');
    }
  };

  return (
    <DesktopShellContext.Provider value={isDesktop}>
      <View style={isDesktop ? [styles.root, { backgroundColor: canvasBg }] : { flex: 1 }}>
        {/* Persistent macOS / Web Sidebar (mounted only on desktop >= 900px without remounting children) */}
        {isDesktop ? (
          <View
            style={[
              styles.sidebar,
              {
                backgroundColor: sidebarBg,
                borderRightColor: theme.border,
              },
            ]}
          >
          {/* Brand Header */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (pathname !== '/' && pathname !== '/index') router.replace('/');
            }}
            style={styles.brandRow}
          >
            <View style={[styles.brandBadge, { backgroundColor: '#059669' }]}>
              <Ionicons name="wallet" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>Spendivity</Text>
              <View style={styles.syncRow}>
                <View style={[styles.syncDot, { backgroundColor: syncDotColor }]} />
                <Text numberOfLines={1} style={[styles.syncText, { color: theme.textMuted }]}>
                  {syncLabel}
                </Text>
              </View>
            </View>
          </Pressable>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.navScroll}
            showsVerticalScrollIndicator={false}
          >
            <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>WORKSPACE</Text>
            <View style={styles.navGroup}>{primaryNav.map(renderItem)}</View>

            <Text style={[styles.sectionLabel, { color: theme.textMuted, marginTop: 18 }]}>
              FINANCE TOOLS
            </Text>
            <View style={styles.navGroup}>{toolsNav.map(renderItem)}</View>
          </ScrollView>

          {/* Bottom Pinned Footer */}
          <View style={[styles.footer, { borderTopColor: theme.border }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (!(pathname === '/analytics' && currentSection === 'account')) {
                  router.replace({ pathname: '/analytics', params: { section: 'account' } });
                }
              }}
              style={(state) => {
                const hovered = (state as { hovered?: boolean }).hovered;
                const active = pathname === '/analytics' && currentSection === 'account';
                return [
                  styles.accountPill,
                  {
                    backgroundColor: active ? activeBg : hovered ? hoverBg : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ];
              }}
            >
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: user ? theme.accent : theme.surfaceElevated },
                ]}
              >
                <Text style={{ color: user ? theme.onAccent : theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                  {(user?.email?.[0] ?? 'G').toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: theme.textPrimary, fontSize: 12.5, fontWeight: '700' }}>
                  {user?.email ? user.email.split('@')[0] : 'Sign in to Sync'}
                </Text>
                <Text numberOfLines={1} style={{ color: theme.textMuted, fontSize: 11 }}>
                  {user?.email ?? 'Backup across devices'}
                </Text>
              </View>
            </Pressable>

            <View style={styles.footerActions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!(pathname === '/analytics' && currentSection === 'settings')) {
                    router.replace({ pathname: '/analytics', params: { section: 'settings' } });
                  }
                }}
                style={(state) => {
                  const hovered = (state as { hovered?: boolean }).hovered;
                  const active = pathname === '/analytics' && currentSection === 'settings';
                  return [
                    styles.footerBtn,
                    {
                      flex: 1,
                      backgroundColor: active ? activeBg : hovered ? hoverBg : 'transparent',
                    },
                  ];
                }}
              >
                <Ionicons
                  name="settings-outline"
                  size={17}
                  color={pathname === '/analytics' && currentSection === 'settings' ? theme.accent : theme.textSecondary}
                />
                <Text
                  style={{
                    color: pathname === '/analytics' && currentSection === 'settings' ? theme.accent : theme.textPrimary,
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  Settings
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle dark or light theme"
                onPress={toggleTheme}
                style={(state) => {
                  const hovered = (state as { hovered?: boolean }).hovered;
                  return [
                    styles.themeToggleBtn,
                    {
                      backgroundColor: hovered ? hoverBg : theme.surface,
                      borderColor: theme.border,
                    },
                  ];
                }}
              >
                <Ionicons
                  name={theme.isDark ? 'sunny-outline' : 'moon-outline'}
                  size={16}
                  color={theme.textPrimary}
                />
              </Pressable>
            </View>
          </View>
        </View>
        ) : null}

        {/* Main Workspace Content */}
        <View style={isDesktop ? [styles.main, { backgroundColor: canvasBg }] : { flex: 1 }}>
          {children}
        </View>
      </View>
    </DesktopShellContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    minHeight: '100%' as unknown as number,
  },
  sidebar: {
    width: 248,
    borderRightWidth: 1,
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 6,
    paddingBottom: 16,
  },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  syncRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  syncDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  syncText: {
    fontSize: 11,
    fontWeight: '600',
  },
  navScroll: {
    paddingTop: 4,
    paddingBottom: 12,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  navGroup: {
    gap: 2,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
  },
  navLabel: {
    fontSize: 13.5,
    flex: 1,
  },
  badge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  themeToggleBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    flex: 1,
    minWidth: 0,
  },
});
