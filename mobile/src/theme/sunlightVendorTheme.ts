import { Tokens } from './tokens';

export type HotPalette = { [Key in keyof typeof Tokens.colors]: string };

// Sunlight = high-contrast light theme for outdoor vendor use.
// Every colour that carries meaning is overridden here; the guard test fails if one is forgotten.
export const sunlightVendorTheme: HotPalette = {
  ...Tokens.colors,
  primary: '#C8102E', hotRed: '#E51937', primaryHover: '#A10F26', primarySubtle: '#FCE8ED', onPrimary: '#FFFFFF',
  accent: '#1D4ED8', accentSubtle: '#E3ECFE', focusRing: '#1D4ED8', controlBorder: '#64748B', scrim: 'rgba(15, 23, 42, 0.55)', qrPaper: '#FFFFFF', viewfinder: '#000000', backdropEnd: '#F8DDE3',
  successText: '#065F46', successBg: '#DEF7EC', successBorder: '#5BB88A',
  warningText: '#704900', warningBg: '#FFF4D5', warningBorder: '#C28A1E',
  dangerText: '#991B1B', dangerBg: '#FBE1E6', dangerBorder: '#D97080', dangerFill: '#991B1B',
  infoText: '#1E40AF', infoBg: '#E0EBFF', infoBorder: '#6B96E0',
  secondary: '#805008', hotGold: '#805008', secondarySubtle: '#FDEED8',
  zesaAmber: '#704900', zesaAmberSubtle: '#FFF4D5',
  zesaGreen: '#046C4E', zesaGreenSubtle: '#DEF7EC',
  alertRed: '#991B1B', alertRedSubtle: '#FBE1E6',
  canvas: '#F1F5F9', background: '#F1F5F9', surface: '#FFFFFF',
  surfaceElevated: '#E8EFF5', surfaceHighlight: '#DCE6EF',
  border: '#C3CDD8', surfaceBorder: '#C3CDD8', surfaceBorderStrong: '#64748B',
  textPrimary: '#090D16', textSecondary: '#334155', textMuted: '#475569', textInverse: '#FFFFFF'
};
