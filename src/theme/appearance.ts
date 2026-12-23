export const COLOR_PALETTES = [
  { id: 'signature_emerald', name: 'Signature Emerald', lightAccent: '#08754B', darkAccent: '#10B981', walletLight: '#E1F8E9', walletDark: '#12221C' },
  { id: 'minimal_light', name: 'Minimal Light', lightAccent: '#1E293B', darkAccent: '#E2E8F0', walletLight: '#F1F5F9', walletDark: '#1E2228' },
  { id: 'amoled_black', name: 'AMOLED Black', lightAccent: '#0F172A', darkAccent: '#34D399', walletLight: '#F1F5F9', walletDark: '#0D0E10' },
  { id: 'catppuccin', name: 'Catppuccin', lightAccent: '#8839EF', darkAccent: '#CBA6F7', walletLight: '#F3EFFF', walletDark: '#1E1B29' },
  { id: 'nord', name: 'Nord', lightAccent: '#4C566A', darkAccent: '#88C0D0', walletLight: '#ECEFF4', walletDark: '#1E242E' },
  { id: 'tokyo_night', name: 'Tokyo Night', lightAccent: '#3B5BDB', darkAccent: '#7AA2F7', walletLight: '#EDF2FF', walletDark: '#1A1E2E' },
  { id: 'rose_pine', name: 'Rosé Pine', lightAccent: '#B4637A', darkAccent: '#EBBCBA', walletLight: '#FDF2F4', walletDark: '#261C22' },
  { id: 'dracula', name: 'Dracula', lightAccent: '#6D28D9', darkAccent: '#BD93F9', walletLight: '#F5F3FF', walletDark: '#211D2C' },
  { id: 'gruvbox', name: 'Gruvbox', lightAccent: '#AF3A03', darkAccent: '#FE8019', walletLight: '#FBF1C7', walletDark: '#28221D' },
  { id: 'ocean_blue', name: 'Ocean Blue', lightAccent: '#0369A1', darkAccent: '#38BDF8', walletLight: '#E0F2FE', walletDark: '#0F2230' },
  { id: 'royal_purple', name: 'Royal Purple', lightAccent: '#7E22CE', darkAccent: '#C084FC', walletLight: '#F3E8FF', walletDark: '#231630' },
  { id: 'champagne_gold', name: 'Champagne Gold', lightAccent: '#92400E', darkAccent: '#FBBF24', walletLight: '#FEF3C7', walletDark: '#262013' },
] as const;

export type ColorPaletteId = (typeof COLOR_PALETTES)[number]['id'];

export const LAUNCH_STYLES = [
  { id: 'classic_minimal', name: 'Classic Minimal', release: 'first', keyRadiusFactor: 0.5, borderWidth: 1 },
  { id: 'liquid_glass', name: 'Liquid Glass', release: 'first', keyRadiusFactor: 0.5, borderWidth: 1 },
  { id: 'material_expressive', name: 'Material Expressive', release: 'first', keyRadiusFactor: 0.36, borderWidth: 1 },
  { id: 'precision_minimal', name: 'Precision Minimal', release: 'first', keyRadiusFactor: 0.28, borderWidth: 1 },
  { id: 'bento', name: 'Bento', release: 'first', keyRadiusFactor: 0.24, borderWidth: 1 },
] as const;

export const DEFERRED_STYLES = [
  { id: 'neo_brutalism', name: 'Neo-Brutalism', release: 'later' },
  { id: 'soft_ui', name: 'Soft UI', release: 'later' },
  { id: 'retro_calculator', name: 'Retro Calculator', release: 'later' },
] as const;

export type LaunchStyleId = (typeof LAUNCH_STYLES)[number]['id'];

export const APPEARANCE_STORAGE_KEY='spendly_appearance_v2_prefs';
export type AppearancePreference={paletteId:ColorPaletteId;styleId:LaunchStyleId};
export const DEFAULT_APPEARANCE:AppearancePreference={paletteId:'signature_emerald',styleId:'classic_minimal'};
export function parseAppearance(raw:string|null):AppearancePreference{
  try{
    const value=JSON.parse(raw??'null') as Partial<AppearancePreference>|null;
    return {
      paletteId:COLOR_PALETTES.find(p=>p.id===value?.paletteId)?.id??DEFAULT_APPEARANCE.paletteId,
      styleId:LAUNCH_STYLES.find(s=>s.id===value?.styleId)?.id??DEFAULT_APPEARANCE.styleId,
    };
  }catch{return {...DEFAULT_APPEARANCE};}
}
export function encodeAppearance(value:AppearancePreference):string{
  if(!COLOR_PALETTES.some(p=>p.id===value.paletteId)||!LAUNCH_STYLES.some(s=>s.id===value.styleId))throw Error('Invalid appearance selection.');
  return JSON.stringify(value);
}

export const APPEARANCE_MODES = [
  'system_light',
  'system_dark',
  'forced_light',
  'forced_dark',
  'forced_amoled',
] as const;
export type AppearanceMode = (typeof APPEARANCE_MODES)[number];

/** First-release coverage matrix: 12 × 5 × 5 = 300 combinations. */
export function buildLaunchAppearanceMatrix(): Array<{
  palette: ColorPaletteId;
  style: LaunchStyleId;
  mode: AppearanceMode;
}> {
  const out: Array<{ palette: ColorPaletteId; style: LaunchStyleId; mode: AppearanceMode }> = [];
  for (const p of COLOR_PALETTES) {
    for (const s of LAUNCH_STYLES) {
      for (const m of APPEARANCE_MODES) {
        out.push({ palette: p.id, style: s.id, mode: m });
      }
    }
  }
  return out;
}
