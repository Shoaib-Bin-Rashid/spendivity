import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { z } from 'zod';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import type { WalletKind } from '@/domain/types';
import { useSpendlyTheme } from '@/theme/tokens';
import { WALLET_COLOR_IDS, type WalletColorId } from '@/theme/walletColors';

export const WalletCardConfigSchema = z.object({
  hasBudgetEnd: z.boolean().default(true),
  accountNumber: z.string().max(40).default(''),
  leftStat: z.enum(['spent_today', 'spent_month', 'none']).default('spent_today'),
  rightStat: z.enum(['daily_budget', 'month_income', 'none']).default('daily_budget'),
});
export type WalletCardConfig = z.infer<typeof WalletCardConfigSchema>;

export function defaultWalletCardConfig(kind: WalletKind): WalletCardConfig {
  if (kind === 'main' || kind === 'cash') {
    return {
      hasBudgetEnd: true,
      accountNumber: '',
      leftStat: 'spent_today',
      rightStat: 'daily_budget',
    };
  }
  return {
    hasBudgetEnd: false,
    accountNumber: '',
    leftStat: 'spent_month',
    rightStat: 'month_income',
  };
}

export function resolveWalletCardConfig(
  walletId: string,
  kind: WalletKind,
  overrides?: Readonly<Record<string, WalletCardConfig>>
): WalletCardConfig {
  const custom = overrides?.[walletId];
  return custom ? { ...defaultWalletCardConfig(kind), ...custom } : defaultWalletCardConfig(kind);
}

export const PRIMARY_LANGUAGES = ['English', 'Bangla'] as const;
export const EXTRA_LANGUAGES = ['Hindi', 'Arabic', 'Spanish', 'French'] as const;
export const ALL_LANGUAGES = [...PRIMARY_LANGUAGES, ...EXTRA_LANGUAGES] as const;
export type AppLanguage = (typeof ALL_LANGUAGES)[number];

export const PRIMARY_CURRENCIES = ['USD', 'BDT', 'EUR'] as const;
export const EXTRA_CURRENCIES = ['GBP', 'INR', 'AED', 'SAR', 'CAD', 'AUD', 'SGD', 'MYR', 'JPY'] as const;

const languageSchema = z
  .string()
  .transform((val): AppLanguage => {
    if (val === 'Banglish') return 'Bangla';
    return (ALL_LANGUAGES as readonly string[]).includes(val) ? (val as AppLanguage) : 'English';
  })
  .default('English');

const currencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/)
  .default('USD');

const schema = z.object({
  haptics: z.boolean().default(true),
  keyHaptics: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  mask: z.boolean().default(false),
  currency: currencySchema,
  language: languageSchema,
  showPace: z.boolean().default(false),
  showEndDate: z.boolean().default(true),
  showSpentToday: z.boolean().default(true),
  showAvgBudget: z.boolean().default(true),
  showQuickCategories: z.boolean().default(true),
  walletColors: z.record(z.string(), z.enum(WALLET_COLOR_IDS)).default({}),
  walletConfigs: z.record(z.string(), WalletCardConfigSchema).default({}),
});

export type Settings = z.infer<typeof schema>;

const initial: Settings = {
  haptics: true,
  keyHaptics: true,
  reducedMotion: false,
  mask: false,
  currency: 'USD',
  language: 'English',
  showPace: false,
  showEndDate: true,
  showSpentToday: true,
  showAvgBudget: true,
  showQuickCategories: true,
  walletColors: {},
  walletConfigs: {},
};

function detectRegionDefaults(): { currency: string; language: AppLanguage; regionLabel: string } {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    if (tz === 'Asia/Dhaka') return { currency: 'BDT', language: 'English', regionLabel: 'Bangladesh (BDT)' };
    if (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return { currency: 'INR', language: 'English', regionLabel: 'India (INR)' };
    if (tz === 'Asia/Dubai') return { currency: 'AED', language: 'English', regionLabel: 'UAE (AED)' };
    if (tz === 'Asia/Riyadh') return { currency: 'SAR', language: 'English', regionLabel: 'Saudi Arabia (SAR)' };
    if (tz === 'Europe/London') return { currency: 'GBP', language: 'English', regionLabel: 'UK (GBP)' };
    if (tz.startsWith('Europe/')) return { currency: 'EUR', language: 'English', regionLabel: 'Europe (EUR)' };
    if (tz === 'Asia/Singapore') return { currency: 'SGD', language: 'English', regionLabel: 'Singapore (SGD)' };
    if (tz === 'Asia/Kuala_Lumpur') return { currency: 'MYR', language: 'English', regionLabel: 'Malaysia (MYR)' };
    if (tz === 'Asia/Tokyo') return { currency: 'JPY', language: 'English', regionLabel: 'Japan (JPY)' };
    if (tz.startsWith('Australia/')) return { currency: 'AUD', language: 'English', regionLabel: 'Australia (AUD)' };
    if (tz.startsWith('America/Toronto') || tz.startsWith('America/Vancouver')) {
      return { currency: 'CAD', language: 'English', regionLabel: 'Canada (CAD)' };
    }
    return { currency: 'USD', language: 'English', regionLabel: 'Global Default (USD)' };
  } catch {
    return { currency: 'USD', language: 'English', regionLabel: 'Global Default (USD)' };
  }
}

const ctx = createContext<{
  value: Settings;
  save: (next: Partial<Settings>) => void;
  error: string;
} | null>(null);

export function Preferences({ children, owner }: { children: React.ReactNode; owner: string }) {
  const [value, set] = useState<Settings>(initial);
  const [error, fail] = useState('');
  const [loaded, ready] = useState(false);
  const latestRef = useRef<Settings>(initial);
  const writingRef = useRef(false);
  const queuedRef = useRef(false);
  const key = 'settings_v1_' + owner;

  useEffect(() => {
    let mounted = true;
    void getSyncMeta(key)
      .then((raw) => {
        if (!mounted) return;
        const parsed = raw ? schema.parse(JSON.parse(raw)) : initial;
        latestRef.current = parsed;
        set(parsed);
        fail('');
      })
      .catch(() => {
        if (!mounted) return;
        const safe = { ...initial, mask: true };
        latestRef.current = safe;
        set(safe);
        fail('Preferences unavailable. Amounts hidden.');
      })
      .finally(() => {
        if (mounted) ready(true);
      });
    return () => {
      mounted = false;
    };
  }, [key]);

  const flushWrite = useCallback(async (storageKey: string) => {
    if (writingRef.current) {
      queuedRef.current = true;
      return;
    }
    writingRef.current = true;
    try {
      await setSyncMeta(storageKey, JSON.stringify(latestRef.current));
      fail('');
    } catch {
      fail('Could not save preferences. Retry.');
    } finally {
      writingRef.current = false;
      if (queuedRef.current) {
        queuedRef.current = false;
        void flushWrite(storageKey);
      }
    }
  }, []);

  const save = useCallback(
    (next: Partial<Settings>) => {
      const updated = { ...latestRef.current, ...next };
      latestRef.current = updated;
      set(updated);
      void flushWrite(key);
    },
    [flushWrite, key]
  );

  const providerValue = useMemo(() => ({ value, save, error }), [value, save, error]);

  if (!loaded) return null;
  return <ctx.Provider value={providerValue}>{children}</ctx.Provider>;
}

export function usePreferences() {
  const context = useContext(ctx);
  if (!context) throw Error('Preferences provider required');
  return context;
}

export function PreferencesForm() {
  const { value, save, error } = usePreferences();
  const t = useSpendlyTheme();
  const track = { false: t.border, true: t.accent };

  const [moreLangs, setMoreLangs] = useState(
    () => !(PRIMARY_LANGUAGES as readonly string[]).includes(value.language)
  );
  const [moreCurrencies, setMoreCurrencies] = useState(
    () => !(PRIMARY_CURRENCIES as readonly string[]).includes(value.currency)
  );
  const [customCurrency, setCustomCurrency] = useState('');
  const [regionNote, setRegionNote] = useState<string | null>(null);

  const handleApplyCustomCurrency = () => {
    const code = customCurrency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) {
      setRegionNote('Enter a 3-letter ISO currency code (e.g. PKR, CHF, TRY).');
      return;
    }
    save({ currency: code });
    setCustomCurrency('');
    setRegionNote(`Default currency set to ${code}.`);
  };

  const handleAutoDetect = () => {
    const detected = detectRegionDefaults();
    save({ currency: detected.currency, language: detected.language });
    setRegionNote(`Detected ${detected.regionLabel}.`);
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Text
          style={{
            color: t.textMuted,
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.8,
            marginBottom: 4,
          }}
        >
          DISPLAY & PRIVACY
        </Text>
        {(
          [
            ['mask', 'Hide amounts on wallet cards'],
            ['showEndDate', 'Show budget end date on badge'],
            ['showSpentToday', 'Show Spent Today on card'],
            ['showAvgBudget', 'Show Avg Budget / Day on card'],
            ['showQuickCategories', 'Show Quick Category bar on Home'],
            ['reducedMotion', 'Reduce animations (instant snap)'],
            ['showPace', 'Show pace and streak in Insights'],
          ] as const
        ).map(([k, label]) => (
          <View
            key={k}
            style={{
              minHeight: 46,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: t.textPrimary, fontSize: 14, flex: 1, paddingRight: 12 }}>
              {label}
            </Text>
            <Switch
              value={value[k]}
              onValueChange={(v) => save({ [k]: v })}
              accessibilityLabel={label}
              trackColor={track}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </View>

      <View style={{ height: 1, backgroundColor: t.border }} />

      <View style={{ gap: 2 }}>
        <Text
          style={{
            color: t.textMuted,
            fontSize: 11,
            fontWeight: '700',
            letterSpacing: 0.8,
            marginBottom: 4,
          }}
        >
          CALCULATOR FEEDBACK
        </Text>
        {(
          [
            ['keyHaptics', 'Tactile keypad tap haptics'],
            ['haptics', 'Haptic confirmation after posting'],
          ] as const
        ).map(([k, label]) => (
          <View
            key={k}
            style={{
              minHeight: 46,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Text style={{ color: t.textPrimary, fontSize: 14, flex: 1, paddingRight: 12 }}>
              {label}
            </Text>
            <Switch
              value={value[k]}
              onValueChange={(v) => save({ [k]: v })}
              accessibilityLabel={label}
              trackColor={track}
              thumbColor="#FFFFFF"
            />
          </View>
        ))}
      </View>

      <View style={{ height: 1, backgroundColor: t.border }} />

      {/* Language Selector: English (default), Bangla, + More */}
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>
            LANGUAGE
          </Text>
          <Pressable onPress={handleAutoDetect} hitSlop={8}>
            <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>
              Auto-detect region
            </Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PRIMARY_LANGUAGES.map((language) => {
            const active = language === value.language;
            return (
              <Pressable
                key={language}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  minHeight: 44,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active ? t.accent : t.keyBg,
                }}
                onPress={() => save({ language })}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : t.textPrimary,
                    fontWeight: '700',
                    fontSize: 13,
                  }}
                >
                  {language}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => setMoreLangs((v) => !v)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 11,
              minHeight: 44,
              borderRadius: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: moreLangs ? t.surfaceElevated : t.keyBg,
              borderWidth: 1,
              borderColor: moreLangs ? t.accent : 'transparent',
            }}
          >
            <Text style={{ color: t.textPrimary, fontWeight: '700', fontSize: 13 }}>More</Text>
            <Ionicons
              name={moreLangs ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={t.textSecondary}
            />
          </Pressable>
        </View>

        {moreLangs ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {EXTRA_LANGUAGES.map((language) => {
              const active = language === value.language;
              return (
                <Pressable
                  key={language}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => save({ language })}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: active ? t.accent : t.keyBg,
                  }}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : t.textPrimary,
                      fontWeight: '600',
                      fontSize: 12,
                    }}
                  >
                    {language}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>

      {/* Currency Selector: USD, BDT, EUR, + More + Custom ISO */}
      <View style={{ gap: 8 }}>
        <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>
          DEFAULT CURRENCY ({value.currency})
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PRIMARY_CURRENCIES.map((currency) => {
            const active = currency === value.currency;
            return (
              <Pressable
                key={currency}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => save({ currency })}
                style={{
                  flex: 1,
                  paddingVertical: 11,
                  minHeight: 44,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: active ? t.accent : t.keyBg,
                }}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : t.textPrimary,
                    fontWeight: '700',
                    fontSize: 13,
                  }}
                >
                  {currency}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => setMoreCurrencies((v) => !v)}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 11,
              minHeight: 44,
              borderRadius: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: moreCurrencies ? t.surfaceElevated : t.keyBg,
              borderWidth: 1,
              borderColor: moreCurrencies ? t.accent : 'transparent',
            }}
          >
            <Text style={{ color: t.textPrimary, fontWeight: '700', fontSize: 13 }}>More</Text>
            <Ionicons
              name={moreCurrencies ? 'chevron-up' : 'chevron-down'}
              size={14}
              color={t.textSecondary}
            />
          </Pressable>
        </View>

        {moreCurrencies ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {EXTRA_CURRENCIES.map((currency) => {
                const active = currency === value.currency;
                return (
                  <Pressable
                    key={currency}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => save({ currency })}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 10,
                      backgroundColor: active ? t.accent : t.keyBg,
                    }}
                  >
                    <Text
                      style={{
                        color: active ? '#FFFFFF' : t.textPrimary,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {currency}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={customCurrency}
                onChangeText={setCustomCurrency}
                placeholder="Custom ISO (e.g. PKR)"
                placeholderTextColor={t.textMuted}
                autoCapitalize="characters"
                maxLength={3}
                style={{
                  flex: 1,
                  backgroundColor: t.surfaceElevated,
                  color: t.textPrimary,
                  borderColor: t.border,
                  borderWidth: 1,
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 9,
                  fontSize: 13,
                }}
              />
              <Pressable
                onPress={handleApplyCustomCurrency}
                style={{
                  backgroundColor: t.accent,
                  borderRadius: 10,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>Add</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {regionNote ? (
          <Text style={{ color: t.textSecondary, fontSize: 12 }}>{regionNote}</Text>
        ) : null}
      </View>

      {!!error && (
        <Text accessibilityRole="alert" style={{ color: t.expense, fontSize: 12, fontWeight: '600' }}>
          {error}
        </Text>
      )}
    </View>
  );
}
