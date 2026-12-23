import {
  COLOR_PALETTES,
  DEFAULT_APPEARANCE,
  DEFERRED_STYLES,
  LAUNCH_STYLES,
  type ColorPaletteId,
  type LaunchStyleId,
} from '@/theme/appearance';
import { useSpendlyTheme,useThemePreference } from '@/theme/tokens';
import React, { useRef,useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const STORAGE_KEY = 'spendly_appearance_v2_prefs';

/**
 * DESIGN-03 / DESIGN-04: Independent Color Palette (12) x Style (5 first-release) picker.
 * Keeps Signature Emerald + Classic Minimal as the default. 3 later styles listed read-only.
 */
export function AppearancePicker() {
  const theme = useSpendlyTheme();
  const {appearance=DEFAULT_APPEARANCE,setAppearance}=useThemePreference();
  const {paletteId,styleId}=appearance;
  const [savedNotice,setSavedNotice]=useState<string|null>(null);
  const [saving,setSaving]=useState(false);
  const lock=useRef(false);
  const persist=async(nextPalette:ColorPaletteId,nextStyle:LaunchStyleId,label:string)=>{
    if(lock.current||!setAppearance)return;
    lock.current=true;setSaving(true);
    try{
      await setAppearance({paletteId:nextPalette,styleId:nextStyle});
      setSavedNotice(label);
    }catch{setSavedNotice('Could not save preference.');}
    finally{setSaving(false);lock.current=false;}
  };

  const activePalette = COLOR_PALETTES.find((p) => p.id === paletteId) ?? COLOR_PALETTES[0];
  const activeStyle = LAUNCH_STYLES.find((s) => s.id === styleId) ?? LAUNCH_STYLES[0];
  const previewAccent = theme.isDark ? activePalette.darkAccent : activePalette.lightAccent;
  const previewBg = theme.isDark ? activePalette.walletDark : activePalette.walletLight;

  return (
    <View style={{ gap: 10 }}>
      {/* Live preview chip */}
      <View style={[styles.preview, { backgroundColor: previewBg, borderColor: previewAccent }]}>
        <View style={[styles.swatch, { backgroundColor: previewAccent }]} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '800' }}>
            {activePalette.name} · {activeStyle.name}
          </Text>
          <Text style={{ color: theme.textSecondary, fontSize: 11.5 }}>
            12 palettes × 5 launch styles ({DEFERRED_STYLES.length} later styles coming)
          </Text>
        </View>
        {(paletteId !== 'signature_emerald' || styleId !== 'classic_minimal') && (
          <Pressable
            accessibilityRole="button"
            disabled={saving}
              onPress={() => void persist('signature_emerald', 'classic_minimal', 'Reset to default')}
            style={[styles.resetBtn, { borderColor: theme.border, backgroundColor: theme.surface }]}
          >
            <Text style={{ color: theme.textPrimary, fontSize: 11.5, fontWeight: '700' }}>Reset</Text>
          </Pressable>
        )}
      </View>

      <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
        Color Theme ({COLOR_PALETTES.length})
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {COLOR_PALETTES.map((p) => {
          const active = p.id === paletteId;
          const dot = theme.isDark ? p.darkAccent : p.lightAccent;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              aria-pressed={active}
              disabled={saving}
              onPress={() => void persist(p.id, styleId, `${p.name} saved`)}
              style={[
                styles.chip,
                {
                  borderColor: active ? dot : theme.border,
                  backgroundColor: active ? previewBg : theme.surfaceElevated,
                },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: dot }]} />
              <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: active ? '800' : '600' }}>
                {p.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
        Theme Style ({LAUNCH_STYLES.length} launch)
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {LAUNCH_STYLES.map((s) => {
          const active = s.id === styleId;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              aria-pressed={active}
              disabled={saving}
              onPress={() => void persist(paletteId, s.id, `${s.name} saved`)}
              style={[
                styles.styleChip,
                {
                  borderColor: active ? previewAccent : theme.border,
                  backgroundColor: active ? previewBg : theme.surfaceElevated,
                },
              ]}
            >
              <Text style={{ color: theme.textPrimary, fontSize: 12, fontWeight: active ? '800' : '600' }}>
                {s.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {savedNotice && (
        <Text style={{ color: theme.accent, fontSize: 12, fontWeight: '700' }}>{savedNotice}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 10 },
  swatch: { width: 22, height: 22, borderRadius: 11 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 },
  styleChip: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 7 },
  resetBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
});
