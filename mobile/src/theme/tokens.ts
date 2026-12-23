/**
 * Design System Tokens for HOT Recharge Mobile & Web
 * Enterprise-grade semantic palette, typography, spacing, and elevation
 */

export const Tokens = {
  colors: {
    // Brand Core
    // `primary` is the ONE filled call-to-action colour per screen (white text >= 4.5:1).
    // `hotRed` is the brand mark only (logo, decorative strokes). Never use it for text or borders.
    primary: '#C8102E',
    hotRed: '#E51937',
    primaryHover: '#A10F26',
    primarySubtle: 'rgba(200, 16, 46, 0.14)',
    onPrimary: '#FFFFFF',

    // Interaction accent: links, selected tabs/chips, focus ring. Never red, so selection never looks like an error.
    accent: '#60A5FA',
    accentSubtle: '#13284A',
    focusRing: '#93C5FD',
    controlBorder: '#718096',
    scrim: 'rgba(5, 8, 15, 0.7)',
    viewfinder: '#000000',
    backdropEnd: '#370E20',
    qrPaper: '#FFFFFF',

    // Status groups (text / background / border). Always pair with an icon and plain words.
    successText: '#6EE7B7',
    successBg: '#0E2A22',
    successBorder: '#2F8A66',
    warningText: '#FCD34D',
    warningBg: '#2E2208',
    warningBorder: '#9A6A14',
    dangerText: '#FCA5A5',
    dangerBg: '#341416',
    dangerBorder: '#A8433D',
    dangerFill: '#B91C1C',
    infoText: '#93C5FD',
    infoBg: '#0F2440',
    infoBorder: '#2F6FB0',

    secondary: '#F5A623',
    hotGold: '#F5A623',
    secondarySubtle: 'rgba(245, 166, 35, 0.12)',
    navy: '#0A2540',
    blue: '#0052CC',
    cszBlue: '#0052CC',

    // Utility Accents
    zesaAmber: '#FFB800',
    zesaAmberSubtle: 'rgba(255, 184, 0, 0.12)',
    zesaGreen: '#10B981',
    zesaGreenSubtle: 'rgba(16, 185, 129, 0.12)',
    alertRed: '#F87171',
    alertRedSubtle: 'rgba(248, 113, 113, 0.14)',

    // Carrier Colors
    econet: '#002B7F',
    econetBlue: '#002B7F',
    netOne: '#FF6600',
    netOneOrange: '#FF6600',
    telecel: '#ED1C24',
    telecelRed: '#ED1C24',
    ecoCash: '#0C2340',

    // Surfaces & Canvas (Dark OLED Midnight)
    canvas: '#07090E',
    background: '#07090E',
    surface: '#0F1420',
    surfaceElevated: '#171E2E',
    surfaceHighlight: '#1F293D',
    border: 'rgba(255, 255, 255, 0.08)',
    surfaceBorder: 'rgba(255, 255, 255, 0.08)',
    surfaceBorderStrong: 'rgba(255, 255, 255, 0.16)',

    // Typography
    textPrimary: '#FFFFFF',
    textSecondary: '#CBD5E1',
    textMuted: '#94A3B8',
    textInverse: '#0B0F19'
  },

  spacing: {
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
    xxl: 48,
    xxxl: 64
  },

  radii: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999
  },

  // Scale: 14 / 16 / 18 / 20 / 24 / 28 / 36. Body is 16; hints, labels and captions never go below 14.
  typography: {
    h1: { fontSize: 36, fontWeight: '800' as const, lineHeight: 44, letterSpacing: -0.5 },
    h2: { fontSize: 24, fontWeight: '800' as const, lineHeight: 32, letterSpacing: -0.3 },
    h3: { fontSize: 20, fontWeight: '700' as const, lineHeight: 28 },
    h4: { fontSize: 16, fontWeight: '700' as const, lineHeight: 24 },
    titleLarge: { fontSize: 22, fontWeight: '800' as const, lineHeight: 28, letterSpacing: -0.4 },
    titleMedium: { fontSize: 18, fontWeight: '700' as const, lineHeight: 24 },
    titleSmall: { fontSize: 16, fontWeight: '700' as const, lineHeight: 22 },
    body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24 },
    bodyMedium: { fontSize: 16, fontWeight: '600' as const, lineHeight: 24 },
    bodySmall: { fontSize: 14, fontWeight: '400' as const, lineHeight: 20 },
    labelSmall: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
    labelMedium: { fontSize: 14, fontWeight: '600' as const, lineHeight: 20 },
    caption: { fontSize: 14, fontWeight: '500' as const, lineHeight: 20 },
    mono: { fontSize: 14, fontWeight: '700' as const, letterSpacing: 1 }
  },

  shadows: {
    card: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      elevation: 4
    },
    modal: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.5,
      shadowRadius: 28,
      elevation: 8
    }
  }
} as const;

export type ThemeTokens = typeof Tokens;

/** Spread into any money, token, meter or count text so USD and ZiG digits line up. */
export const tabularNums: { fontVariant: 'tabular-nums'[] } = { fontVariant: ['tabular-nums'] };
