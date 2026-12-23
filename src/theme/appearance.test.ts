import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native',()=>({useColorScheme:()=> 'light'}));
import {deriveSpendlyTheme,LIGHT_PALETTE,DARK_PALETTE,contrastRatio,historyTimeInk} from './tokens';
import {resolveAppearanceWalletColor,resolveWalletColor} from './walletColors';
import {
  APPEARANCE_MODES,
  DEFAULT_APPEARANCE,encodeAppearance,parseAppearance,
  buildLaunchAppearanceMatrix,
  COLOR_PALETTES,
  DEFERRED_STYLES,
  LAUNCH_STYLES,
} from './appearance';

describe('Appearance Matrix (DESIGN-02..04)', () => {
  it('defines 12 color palettes, 5 first-release styles, 3 deferred styles, and 5 modes', () => {
    expect(COLOR_PALETTES).toHaveLength(12);
    expect(LAUNCH_STYLES).toHaveLength(5);
    expect(DEFERRED_STYLES).toHaveLength(3);
    expect(APPEARANCE_MODES).toHaveLength(5);
  });

  it('preserves Signature Emerald + Classic Minimal as the first default pair', () => {
    expect(COLOR_PALETTES[0]?.id).toBe('signature_emerald');
    expect(LAUNCH_STYLES[0]?.id).toBe('classic_minimal');
  });

  it('generates exactly 300 unique launch configurations (12 x 5 x 5)', () => {
    const matrix = buildLaunchAppearanceMatrix();
    expect(matrix).toHaveLength(300);
    const keys = new Set(matrix.map((row) => `${row.palette}|${row.style}|${row.mode}`));
    expect(keys.size).toBe(300);
  });
});

describe('live appearance binding',()=>{
  it('decodes previous local selection with separate fallback and roundtrips the same metadata shape',()=>{
    const selected={paletteId:'nord' as const,styleId:'bento' as const};
    expect(parseAppearance(encodeAppearance(selected))).toEqual(selected);
    expect(parseAppearance('{ "paletteId":"nord","styleId":"unsupported" }')).toEqual({paletteId:'nord',styleId:'classic_minimal'});
    expect(parseAppearance('broken')).toEqual(DEFAULT_APPEARANCE);
    expect(()=>encodeAppearance({...selected,styleId:'bad' as never})).toThrow();
  });
  it('keeps default exact and derives all palette/style combinations with readable foregrounds',()=>{
    expect(deriveSpendlyTheme(false,DEFAULT_APPEARANCE)).toEqual(LIGHT_PALETTE);
    expect(deriveSpendlyTheme(true,DEFAULT_APPEARANCE)).toEqual(DARK_PALETTE);
    for(const dark of [false,true]){
      const palettes=new Set<string>();
      for(const palette of COLOR_PALETTES){
        const styles=new Set<string>();
        for(const style of LAUNCH_STYLES){
          const theme=deriveSpendlyTheme(dark,{paletteId:palette.id,styleId:style.id});
          expect(contrastRatio(theme.accent,theme.onAccent)).toBeGreaterThanOrEqual(4.5);
          expect(contrastRatio(theme.keyOpBg,theme.operatorInk)).toBeGreaterThanOrEqual(4.5);
          styles.add(JSON.stringify([theme.keyRadiusFactor,theme.keyBorderWidth,theme.keyBorderColor,theme.keyBg,theme.walletRadius]));
          if(style.id==='classic_minimal')palettes.add(JSON.stringify([theme.accent,theme.walletBg,theme.keyBg]));
        }
        expect(styles.size).toBe(5);
      }
      expect(palettes.size).toBe(12);
    }
  });
  it('uses a distinct subtly tinted History time ink with at least 4.5:1 contrast on all card/sheet themes',()=>{
    for(const dark of [false,true])for(const palette of COLOR_PALETTES)for(const style of LAUNCH_STYLES){
      const theme=deriveSpendlyTheme(dark,{paletteId:palette.id,styleId:style.id});
      const ink=historyTimeInk(theme);
      expect(ink).not.toBe(theme.textSecondary);
      expect(contrastRatio(ink,theme.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ink,theme.surfaceElevated)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('preserves explicit wallet color and bank semantic default, tints only uncustomized main/cash',()=>{
    const theme=deriveSpendlyTheme(true,{paletteId:'nord',styleId:'classic_minimal'});
    const tinted=resolveAppearanceWalletColor('w','cash',undefined,0,theme);
    expect(tinted.cardBg).toBe(theme.walletBg);
    expect(contrastRatio(tinted.cardBg,tinted.ink)).toBeGreaterThanOrEqual(4.5);
    expect(resolveAppearanceWalletColor('w','cash',{w:'rose'},0,theme)).toEqual(resolveWalletColor('w','cash',{w:'rose'},0));
    expect(resolveAppearanceWalletColor('w','bank',undefined,0,theme)).toEqual(resolveWalletColor('w','bank',undefined,0));
  });
});
