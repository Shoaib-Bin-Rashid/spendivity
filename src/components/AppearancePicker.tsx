import {
  COLOR_PALETTES,
  DEFAULT_APPEARANCE,
  LAUNCH_STYLES,
  type ColorPaletteId,
  type LaunchStyleId,
} from '@/theme/appearance';
import {
  deriveSpendlyTheme,
  readableInk,
  useSpendlyTheme,
  useThemePreference,
} from '@/theme/tokens';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

/**
 * AppearancePicker: Independent Color Palette (12) x Key & Card Style (5).
 * Live mini wallet + keypad preview, 3-col scannable palette grid, >=44dp targets,
 * color-independent checkmarks, fixed status slot (zero layout jump), and error distinction.
 */
const STYLE_HINTS: Record<LaunchStyleId, string> = {
  classic_minimal: 'Circle · Calm',
  liquid_glass: 'Frosted · Glass',
  material_expressive: 'Pill · Tonal',
  precision_minimal: 'Hairline · Crisp',
  bento: 'Tile · Modular',
};

export function AppearancePicker() {
  const theme = useSpendlyTheme();
  const { appearance = DEFAULT_APPEARANCE, setAppearance } = useThemePreference();
  const { paletteId, styleId } = appearance;
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const showNotice = (text: string, isError = false) => {
    if (timer.current) clearTimeout(timer.current);
    setNotice({ text, isError });
    timer.current = setTimeout(() => setNotice(null), isError ? 4000 : 2000);
  };

  const persist = async (nextPalette: ColorPaletteId, nextStyle: LaunchStyleId, label: string) => {
    if (lock.current || !setAppearance) return;
    lock.current = true;
    setSaving(true);
    try {
      await setAppearance({ paletteId: nextPalette, styleId: nextStyle });
      showNotice(label, false);
    } catch {
      showNotice('Could not save appearance.', true);
    } finally {
      setSaving(false);
      lock.current = false;
    }
  };

  const previewTheme = useMemo(
    () => deriveSpendlyTheme(theme.isDark, { paletteId, styleId }),
    [theme.isDark, paletteId, styleId],
  );
  const activePalette = COLOR_PALETTES.find((p) => p.id === paletteId) ?? COLOR_PALETTES[0];
  const activeStyle = LAUNCH_STYLES.find((s) => s.id === styleId) ?? LAUNCH_STYLES[0];
  const isDefault =
    paletteId === DEFAULT_APPEARANCE.paletteId && styleId === DEFAULT_APPEARANCE.styleId;
  const walletInk = readableInk(previewTheme.walletBg);
  const miniKeyRadius = Math.round(32 * previewTheme.keyRadiusFactor);
  const previewSurface = previewTheme.isDark ? '#0B0C0E' : '#F4F6F9';

  return (
    <View style={{ gap: 12 }}>
      {/* Real mini wallet + 3-key live preview */}
      <View
        accessibilityLabel={`Previewing ${activePalette.name} with ${activeStyle.name}`}
        style={[
          styles.previewFrame,
          {
            backgroundColor: previewSurface,
            borderColor: theme.border,
          },
        ]}
      >
        <View
          style={[
            styles.miniWallet,
            {
              backgroundColor: previewTheme.walletBg,
              borderRadius: Math.max(10, Math.round(previewTheme.walletRadius * 0.6)),
            },
          ]}
        >
          <Text style={{ color: walletInk, fontSize: 10.5, fontWeight: '700', opacity: 0.78 }}>
            Cash
          </Text>
          <Text style={{ color: walletInk, fontSize: 16, fontWeight: '800' }}>Tk 3,000</Text>
        </View>

        <View style={{ flex: 1, gap: 6 }}>
          <View style={styles.miniKeyRow}>
            <View
              style={[
                styles.miniKey,
                {
                  backgroundColor: previewTheme.keyBg,
                  borderRadius: miniKeyRadius,
                  borderWidth: previewTheme.keyBorderWidth,
                  borderColor: previewTheme.keyBorderColor,
                },
              ]}
            >
              <Text style={{ color: previewTheme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                7
              </Text>
            </View>
            <View
              style={[
                styles.miniKey,
                {
                  backgroundColor: previewTheme.keyBg,
                  borderRadius: miniKeyRadius,
                  borderWidth: previewTheme.keyBorderWidth,
                  borderColor: previewTheme.keyBorderColor,
                },
              ]}
            >
              <Text style={{ color: previewTheme.textPrimary, fontSize: 12, fontWeight: '700' }}>
                8
              </Text>
            </View>
            <View
              style={[
                styles.miniKey,
                {
                  backgroundColor: previewTheme.keyOpBg,
                  borderRadius: miniKeyRadius,
                  borderWidth: previewTheme.keyBorderWidth,
                  borderColor: previewTheme.keyBorderColor,
                },
              ]}
            >
              <Text style={{ color: previewTheme.operatorInk, fontSize: 13, fontWeight: '800' }}>
                ÷
              </Text>
            </View>
          </View>
          <View style={styles.miniKeyRow}>
            <View
              style={[
                styles.miniKey,
                {
                  backgroundColor: '#A4F2BF',
                  borderRadius: miniKeyRadius,
                  height: 26,
                },
              ]}
            >
              <Text style={{ color: '#101010', fontSize: 10, fontWeight: '800' }}>Income</Text>
            </View>
            <View
              style={[
                styles.miniKey,
                {
                  backgroundColor: '#FF947F',
                  borderRadius: miniKeyRadius,
                  height: 26,
                },
              ]}
            >
              <Text style={{ color: '#101010', fontSize: 10, fontWeight: '800' }}>Spend</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '600' }}>
            {activePalette.name} · {activeStyle.name}
          </Text>
        </View>
      </View>

      {/* Fixed-height status + Reset bar (zero layout jump!) */}
      <View style={styles.statusBar}>
        <Text
          numberOfLines={1}
          style={{
            flex: 1,
            fontSize: 12,
            fontWeight: '700',
            color: notice?.isError ? theme.expense : theme.accent,
          }}
        >
          {notice ? notice.text : isDefault ? 'Default appearance' : 'Custom appearance active'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset appearance to default"
          disabled={saving || isDefault}
          onPress={() =>
            void persist(DEFAULT_APPEARANCE.paletteId, DEFAULT_APPEARANCE.styleId, 'Reset to default')
          }
          style={({ pressed }) => [
            styles.resetBtn,
            {
              borderColor: theme.border,
              backgroundColor: theme.surfaceElevated,
              opacity: isDefault ? 0.38 : pressed ? 0.72 : 1,
            },
          ]}
        >
          <Ionicons name="refresh-outline" size={14} color={theme.textPrimary} />
          <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: '700' }}>Reset</Text>
        </Pressable>
      </View>

      {/* Color Theme: 3-column scannable grid (all 12 visible at once!) */}
      <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>Color</Text>
      <View style={styles.grid}>
        {COLOR_PALETTES.map((p) => {
          const active = p.id === paletteId;
          const dot = theme.isDark ? p.darkAccent : p.lightAccent;
          const dotInk = readableInk(dot);
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={`${p.name} color theme`}
              accessibilityState={{ selected: active }}
              aria-pressed={active}
              disabled={saving}
              onPress={() => void persist(p.id, styleId, `${p.name} applied`)}
              style={({ pressed }) => [
                styles.paletteTile,
                {
                  borderColor: active ? previewTheme.accent : theme.border,
                  backgroundColor: active ? theme.surfaceElevated : theme.surface,
                  borderWidth: active ? 1.5 : 1,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View style={[styles.swatchCircle, { backgroundColor: dot }]}>
                {active && <Ionicons name="checkmark" size={12} color={dotInk} />}
              </View>
              <Text
                numberOfLines={1}
                style={{
                  color: theme.textPrimary,
                  fontSize: 11,
                  fontWeight: active ? '800' : '600',
                  flexShrink: 1,
                }}
              >
                {p.name.replace('Signature ', '').replace('Minimal ', 'Slate ')}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Key & Card Style: balanced visual shape cards */}
      <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
        Key &amp; Card Style
      </Text>
      <View style={styles.styleGrid}>
        {LAUNCH_STYLES.map((s) => {
          const active = s.id === styleId;
          const previewRadius = Math.round(18 * s.keyRadiusFactor);
          return (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.name} style`}
              accessibilityState={{ selected: active }}
              aria-pressed={active}
              disabled={saving}
              onPress={() => void persist(paletteId, s.id, `${s.name} applied`)}
              style={({ pressed }) => [
                styles.styleCard,
                {
                  borderColor: active ? previewTheme.accent : theme.border,
                  backgroundColor: active ? theme.surfaceElevated : theme.surface,
                  borderWidth: active ? 1.5 : 1,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <View
                style={[
                  styles.shapeIcon,
                  {
                    borderRadius: previewRadius,
                    borderColor: active ? previewTheme.accent : theme.textMuted,
                    backgroundColor: active ? previewTheme.keyOpBg : theme.keyBg,
                  },
                ]}
              >
                {active && <Ionicons name="checkmark" size={11} color={previewTheme.operatorInk} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.textPrimary,
                    fontSize: 12,
                    fontWeight: active ? '800' : '600',
                  }}
                >
                  {s.name}
                </Text>
                <Text numberOfLines={1} style={{ color: theme.textMuted, fontSize: 10.5 }}>
                  {STYLE_HINTS[s.id]}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  previewFrame: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
  },
  miniWallet: {
    width: 92,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 2,
  },
  miniKeyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniKey: {
    flex: 1,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  resetBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  paletteTile: {
    width: '31%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  swatchCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  styleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  styleCard: {
    width: '48%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  shapeIcon: {
    width: 18,
    height: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
