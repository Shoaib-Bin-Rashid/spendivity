import type { WalletKind } from '@/domain/types';
import {blendColor,readableInk,type SpendlyPalette} from './tokens';

export const WALLET_COLOR_IDS = ['mint', 'sky', 'lavender', 'amber', 'rose', 'slate'] as const;
export type WalletColorId = (typeof WALLET_COLOR_IDS)[number];

export interface WalletColorTheme {
  id: WalletColorId;
  label: string;
  cardBg: string;
  ink: string;
  mutedInk: string;
  divider: string;
  pillBg: string;
  pillText: string;
  dotLight: string;
  dotDark: string;
  swatch: string;
}

export const WALLET_COLOR_THEMES: Record<WalletColorId, WalletColorTheme> = {
  mint: {
    id: 'mint',
    label: 'Mint',
    cardBg: '#E2F9EB',
    ink: '#0B1F14',
    mutedInk: 'rgba(11, 31, 20, 0.60)',
    divider: 'rgba(11, 31, 20, 0.11)',
    pillBg: 'rgba(8, 117, 75, 0.13)',
    pillText: '#065F3E',
    dotLight: '#08754B',
    dotDark: '#34D399',
    swatch: '#34D399',
  },
  sky: {
    id: 'sky',
    label: 'Sky',
    cardBg: '#E0F2FE',
    ink: '#0C2338',
    mutedInk: 'rgba(12, 35, 56, 0.60)',
    divider: 'rgba(12, 35, 56, 0.11)',
    pillBg: 'rgba(3, 105, 161, 0.13)',
    pillText: '#075985',
    dotLight: '#0369A1',
    dotDark: '#38BDF8',
    swatch: '#38BDF8',
  },
  lavender: {
    id: 'lavender',
    label: 'Violet',
    cardBg: '#F3E8FF',
    ink: '#230F3A',
    mutedInk: 'rgba(35, 15, 58, 0.60)',
    divider: 'rgba(35, 15, 58, 0.11)',
    pillBg: 'rgba(126, 34, 206, 0.13)',
    pillText: '#6B21A8',
    dotLight: '#7E22CE',
    dotDark: '#C084FC',
    swatch: '#C084FC',
  },
  amber: {
    id: 'amber',
    label: 'Amber',
    cardBg: '#FEF3C7',
    ink: '#2D1B06',
    mutedInk: 'rgba(45, 27, 6, 0.60)',
    divider: 'rgba(45, 27, 6, 0.11)',
    pillBg: 'rgba(180, 83, 9, 0.13)',
    pillText: '#92400E',
    dotLight: '#B45309',
    dotDark: '#FBBF24',
    swatch: '#FBBF24',
  },
  rose: {
    id: 'rose',
    label: 'Coral',
    cardBg: '#FFE4E6',
    ink: '#320D16',
    mutedInk: 'rgba(50, 13, 22, 0.60)',
    divider: 'rgba(50, 13, 22, 0.11)',
    pillBg: 'rgba(190, 18, 60, 0.13)',
    pillText: '#9F1239',
    dotLight: '#BE123C',
    dotDark: '#FB7185',
    swatch: '#FB7185',
  },
  slate: {
    id: 'slate',
    label: 'Slate',
    cardBg: '#E8ECF2',
    ink: '#0F172A',
    mutedInk: 'rgba(15, 23, 42, 0.60)',
    divider: 'rgba(15, 23, 42, 0.11)',
    pillBg: 'rgba(51, 65, 85, 0.13)',
    pillText: '#334155',
    dotLight: '#334155',
    dotDark: '#94A3B8',
    swatch: '#94A3B8',
  },
};

export function defaultColorForWalletKind(kind: WalletKind, index = 0): WalletColorId {
  switch (kind) {
    case 'main':
    case 'cash':
      return 'mint';
    case 'bank':
      return 'sky';
    case 'bkash':
      return 'lavender';
    case 'nagad':
      return 'amber';
    case 'custom':
    default:
      return WALLET_COLOR_IDS[(index + 4) % WALLET_COLOR_IDS.length] ?? 'rose';
  }
}

export function resolveWalletColor(
  walletId: string,
  kind: WalletKind,
  overrides: Readonly<Record<string, WalletColorId>> | undefined,
  index = 0
): WalletColorTheme {
  const picked = overrides?.[walletId];
  const id = picked && picked in WALLET_COLOR_THEMES ? picked : defaultColorForWalletKind(kind, index);
  return WALLET_COLOR_THEMES[id];
}

/** Preserve explicit wallet overrides and semantic bank/mobile wallet colors.
 * Only uncustomized Cash/Main follows the selected app palette. */
export function resolveAppearanceWalletColor(walletId:string,kind:WalletKind,overrides:Readonly<Record<string,WalletColorId>>|undefined,index:number,theme:SpendlyPalette):WalletColorTheme{
 const base=resolveWalletColor(walletId,kind,overrides,index);
 if(overrides?.[walletId]||theme.appearance.paletteId==='signature_emerald'||(kind!=='cash'&&kind!=='main'))return base;
 const cardBg=theme.walletBg,ink=readableInk(cardBg);
 return {...base,cardBg,ink,mutedInk:blendColor(ink,cardBg,0.20),divider:blendColor(cardBg,ink,0.14),
  pillBg:blendColor(cardBg,ink,0.09),pillText:ink,dotLight:theme.accent,dotDark:theme.accent,swatch:theme.accent};
}
