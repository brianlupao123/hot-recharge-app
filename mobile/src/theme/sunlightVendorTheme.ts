import { Tokens } from './tokens';

export type HotPalette = { [Key in keyof typeof Tokens.colors]: string };

export const sunlightVendorTheme: HotPalette = {
  ...Tokens.colors,
  primary: '#C8102E', hotRed: '#C8102E', primaryHover: '#A10F26', primarySubtle: '#FCE8ED',
  secondary: '#805008', hotGold: '#805008', secondarySubtle: '#FDEED8',
  zesaAmber: '#704900', zesaAmberSubtle: '#FFF4D5',
  zesaGreen: '#047857', zesaGreenSubtle: '#DEF7EC',
  alertRed: '#A31529', alertRedSubtle: '#FBE1E6',
  canvas: '#F1F5F9', background: '#F1F5F9', surface: '#FFFFFF',
  surfaceElevated: '#E8EFF5', surfaceHighlight: '#DCE6EF',
  border: '#C3CDD8', surfaceBorder: '#C3CDD8', surfaceBorderStrong: '#64748B',
  textPrimary: '#090D16', textSecondary: '#334155', textMuted: '#475569', textInverse: '#FFFFFF'
};
