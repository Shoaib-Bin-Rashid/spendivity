import React, { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import {COLOR_PALETTES,LAUNCH_STYLES,DEFAULT_APPEARANCE,type AppearancePreference} from './appearance';

export type ThemePreference = 'system' | 'dark' | 'light';

export interface SpendlyPalette {
  bg: string;
  surface: string;
  surfaceElevated: string;
  walletBg: string;
  keyBg: string;
  keyOpBg: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  onAccent: string;
  operatorInk: string;
  keyRadiusFactor: number;
  keyBorderWidth: number;
  keyBorderColor: string;
  walletRadius: number;
  appearance: AppearancePreference;
  income: string;
  incomeBg: string;
  expense: string;
  expenseBg: string;
  warning: string;
  warningBg: string;
  isDark: boolean;
}

export const DARK_PALETTE: SpendlyPalette = {
  bg: '#000000',
  surface: '#16171A',
  surfaceElevated: '#222429',
  walletBg: '#E2F9EB',
  keyBg: '#23252A',
  keyOpBg: '#14291F',
  border: 'rgba(255, 255, 255, 0.09)',
  textPrimary: '#F5F7FA',
  textSecondary: 'rgba(235, 235, 245, 0.65)',
  textMuted: 'rgba(235, 235, 245, 0.58)',
  accent: '#10B981',
  onAccent:'#101010',
  operatorInk:'#A4F2BF',
  keyRadiusFactor:0.5,keyBorderWidth:0,keyBorderColor:'transparent',walletRadius:24,
  appearance:DEFAULT_APPEARANCE,
  income: '#30D158',
  incomeBg: 'rgba(48, 209, 88, 0.14)',
  expense: '#FF6B6B',
  expenseBg: 'rgba(255, 107, 107, 0.14)',
  warning: '#F59E0B',
  warningBg: 'rgba(245, 158, 11, 0.14)',
  isDark: true,
};

export const LIGHT_PALETTE: SpendlyPalette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceElevated: '#EEF2F6',
  walletBg: '#E1F8E9',
  keyBg: '#EFEFEF',
  keyOpBg: '#D0F7E0',
  border: '#DDE3EC',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#596676',
  accent: '#08754B',
  onAccent:'#FFFFFF',
  operatorInk:'#08774A',
  keyRadiusFactor:0.5,keyBorderWidth:0,keyBorderColor:'transparent',walletRadius:24,
  appearance:DEFAULT_APPEARANCE,
  income: '#047857',
  incomeBg: 'rgba(5, 150, 105, 0.12)',
  expense: '#E11D48',
  expenseBg: 'rgba(225, 29, 72, 0.12)',
  warning: '#B45309',
  warningBg: 'rgba(217, 119, 6, 0.12)',
  isDark: false,
};

function rgb(hex:string){
  return [1,3,5].map(i=>Number.parseInt(hex.slice(i,i+2),16));
}
export function blendColor(base:string,tint:string,factor:number){
  const a=rgb(base),b=rgb(tint);
  return '#'+a.map((v,i)=>Math.round(v*(1-factor)+b[i]!*factor).toString(16).padStart(2,'0')).join('').toUpperCase();
}
function luminance(hex:string){
  const [r,g,b]=rgb(hex).map(v=>{const s=v/255;return s<=0.04045?s/12.92:((s+0.055)/1.055)**2.4;});
  return 0.2126*r!+0.7152*g!+0.0722*b!;
}
export function contrastRatio(a:string,b:string){
  const x=luminance(a),y=luminance(b);
  return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
export function readableInk(bg:string){
  return contrastRatio(bg,'#FFFFFF')>=4.5?'#FFFFFF':'#000000';
}
function accentAgainst(accent:string,bg:string,dark:boolean){
  for(let i=0;i<=20;i++){
    const next=blendColor(accent,dark?'#FFFFFF':'#000000',i/20);
    if(contrastRatio(next,bg)>=4.5)return next;
  }
  return dark?'#FFFFFF':'#000000';
}
/** Quiet accent for logged metadata; small text must remain readable on both cards and sheets. */
export function historyTimeInk(theme:SpendlyPalette):string {
  const neutral=theme.isDark?'#A3A9B2':'#475569';
  const muted=blendColor(neutral,theme.accent,0.55);
  for(let i=0;i<=20;i++){
    const color=blendColor(muted,theme.isDark?'#FFFFFF':'#000000',i/20);
    if(contrastRatio(color,theme.surface)>=4.5&&contrastRatio(color,theme.surfaceElevated)>=4.5)return color;
  }
  return theme.isDark?'#FFFFFF':'#000000';
}
export function deriveSpendlyTheme(dark:boolean,appearance:AppearancePreference):SpendlyPalette{
  const base=dark?DARK_PALETTE:LIGHT_PALETTE;
  if(appearance.paletteId===DEFAULT_APPEARANCE.paletteId&&appearance.styleId===DEFAULT_APPEARANCE.styleId)return base;
  const palette=COLOR_PALETTES.find(p=>p.id===appearance.paletteId)??COLOR_PALETTES[0];
  const style=LAUNCH_STYLES.find(s=>s.id===appearance.styleId)??LAUNCH_STYLES[0];
  const custom=palette.id!==DEFAULT_APPEARANCE.paletteId;
  const tint=dark?palette.darkAccent:palette.lightAccent;
  const bg=custom?(dark?blendColor(base.bg,tint,0.03):blendColor(base.bg,tint,0.015)):base.bg;
  let surface=custom?blendColor(base.surface,tint,dark?0.055:0.03):base.surface;
  let surfaceElevated=custom?blendColor(base.surfaceElevated,tint,dark?0.07:0.045):base.surfaceElevated;
  const accent=custom?accentAgainst(tint,surface,dark):base.accent;
  const keyBase=custom?blendColor(base.keyBg,tint,dark?0.09:0.06):base.keyBg;
  let keyBg=keyBase;
  let keyOpBg=custom?blendColor(base.surface,tint,dark?0.20:0.16):base.keyOpBg;
  let border=base.border;
  let keyBorderWidth=0,keyBorderColor='transparent',walletRadius=24;
  switch(style.id){
    case 'liquid_glass':
      // Apple Liquid Glass: luminous frosted rim, airy glass fill, generous rounded silhouette
      surface=blendColor(surface,tint,dark?0.08:0.045);
      surfaceElevated=blendColor(surfaceElevated,dark?'#FFFFFF':'#FFFFFF',dark?0.08:0.45);
      keyBg=blendColor(surface,dark?'#FFFFFF':tint,dark?0.11:0.085);
      keyOpBg=blendColor(surface,tint,dark?0.26:0.20);
      keyBorderWidth=1;
      keyBorderColor=blendColor(surface,dark?'#FFFFFF':tint,dark?0.28:0.30);
      border=dark?'rgba(255, 255, 255, 0.16)':blendColor('#CBD5E1',tint,0.28);
      walletRadius=30;
      break;
    case 'material_expressive':
      // Sculptural tonal surfaces with bold squircle radius & expressive operator pill
      keyBg=blendColor(keyBase,tint,dark?0.14:0.10);
      keyOpBg=blendColor(surface,tint,dark?0.30:0.24);
      keyBorderWidth=1;
      keyBorderColor=blendColor(keyBg,tint,dark?0.24:0.22);
      walletRadius=28;
      break;
    case 'precision_minimal':
      // Swiss-watch architectural hairlines: flat recessed keys, sharp corners
      keyBg=surface;
      keyOpBg=blendColor(surface,tint,dark?0.15:0.10);
      keyBorderWidth=1;
      keyBorderColor=blendColor(surface,dark?'#FFFFFF':'#0F172A',dark?0.20:0.18);
      border=dark?'rgba(255, 255, 255, 0.15)':'#CBD5E1';
      walletRadius=12;
      break;
    case 'bento':
      // Modular stepped tiles with distinct soft-card separation
      surface=blendColor(bg,dark?'#FFFFFF':'#0F172A',dark?0.075:0.025);
      keyBg=blendColor(surface,dark?'#FFFFFF':tint,dark?0.10:0.08);
      keyOpBg=blendColor(surface,tint,dark?0.24:0.18);
      keyBorderWidth=1;
      keyBorderColor=blendColor(keyBg,tint,dark?0.26:0.22);
      walletRadius=18;
      break;
  }
  return {...base,bg,appearance,accent,onAccent:readableInk(accent),surface,surfaceElevated,border,
    walletBg:custom?(dark?palette.walletDark:palette.walletLight):base.walletBg,
    keyBg,keyOpBg,operatorInk:custom||style.id!=='classic_minimal'?accentAgainst(accent,keyOpBg,dark):base.operatorInk,
    keyRadiusFactor:style.keyRadiusFactor,keyBorderWidth,keyBorderColor,walletRadius};
}

interface ThemePreferenceContextValue {
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
  appearance?: AppearancePreference;
  setAppearance?: (value:AppearancePreference)=>Promise<void>;
}

export const ThemePreferenceContext = createContext<ThemePreferenceContextValue>({
  preference: 'system',
  setPreference: () => {},
});

export function useThemePreference(): ThemePreferenceContextValue {
  return useContext(ThemePreferenceContext);
}

export function useSpendlyTheme(): SpendlyPalette {
  const systemScheme = useColorScheme();
  const { preference,appearance=DEFAULT_APPEARANCE } = useContext(ThemePreferenceContext);
  const dark=preference==='dark'||(preference==='system'&&systemScheme!=='light');
  return React.useMemo(()=>deriveSpendlyTheme(dark,appearance),[dark,appearance]);
}
