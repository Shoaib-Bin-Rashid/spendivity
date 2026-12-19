import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { z } from 'zod';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import { useSpendlyTheme } from '@/theme/tokens';

const schema = z.object({
  haptics: z.boolean().default(true),
  keyHaptics: z.boolean().default(true),
  reducedMotion: z.boolean().default(false),
  mask: z.boolean().default(false),
  currency: z.enum(['BDT', 'USD', 'EUR', 'GBP']).default('BDT'),
  language: z.enum(['English', 'Banglish']).default('English'),
  showPace: z.boolean().default(false),
});

export type Settings = z.infer<typeof schema>;

const initial: Settings = {
  haptics: true,
  keyHaptics: true,
  reducedMotion: false,
  mask: false,
  currency: 'BDT',
  language: 'English',
  showPace: false,
};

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

  const flushWrite = useCallback(
    async (storageKey: string) => {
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
    },
    []
  );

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

  return (
    <View style={{ gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginBottom: 4 }}>
          DISPLAY & PRIVACY
        </Text>
        {(
          [
            ['mask', 'Hide amounts on wallet cards'],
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
        <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginBottom: 4 }}>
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

      <View style={{ gap: 8 }}>
        <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>
          CALCULATOR LABELS
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['English', 'Banglish'] as const).map((language) => {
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
                <Text style={{ color: active ? '#FFFFFF' : t.textPrimary, fontWeight: '700', fontSize: 13 }}>
                  {language}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Text style={{ color: t.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.8 }}>
          DEFAULT NEW WALLET CURRENCY
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['BDT', 'USD', 'EUR', 'GBP'] as const).map((currency) => {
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
                <Text style={{ color: active ? '#FFFFFF' : t.textPrimary, fontWeight: '700', fontSize: 13 }}>
                  {currency}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {!!error && (
        <Text accessibilityRole="alert" style={{ color: t.expense, fontSize: 12, fontWeight: '600' }}>
          {error}
        </Text>
      )}
    </View>
  );
}
