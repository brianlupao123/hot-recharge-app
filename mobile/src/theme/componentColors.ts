import type { HotPalette } from './sunlightVendorTheme';

/**
 * Colour roles for shared components, as pure functions of the palette.
 * The components draw exactly these pairs and the contrast guard test checks exactly these pairs,
 * so a failing pair cannot ship unnoticed. No React or React Native imports here.
 */

export type Tone = 'success' | 'warning' | 'danger' | 'info';
export type BadgeVariant = 'success' | 'warning' | 'danger' | 'error' | 'info' | 'neutral' | 'brand';
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';

export const TONES: Tone[] = ['success', 'warning', 'danger', 'info'];
export const BADGE_VARIANTS: BadgeVariant[] = ['success', 'warning', 'danger', 'error', 'info', 'neutral', 'brand'];
export const BUTTON_VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'outline', 'ghost', 'danger'];

/** `text` is drawn on `bg`. `border` is decorative. Used by Badge now and Notice, Toast and Pill later. */
export function toneColors(palette: HotPalette, tone: Tone) {
  switch (tone) {
    case 'success': return { text: palette.successText, bg: palette.successBg, border: palette.successBorder };
    case 'warning': return { text: palette.warningText, bg: palette.warningBg, border: palette.warningBorder };
    case 'danger': return { text: palette.dangerText, bg: palette.dangerBg, border: palette.dangerBorder };
    default: return { text: palette.infoText, bg: palette.infoBg, border: palette.infoBorder };
  }
}

export function badgeColors(palette: HotPalette, variant: BadgeVariant) {
  switch (variant) {
    case 'success': return { ...toneColors(palette, 'success'), dot: palette.successText };
    case 'warning': return { ...toneColors(palette, 'warning'), dot: palette.warningText };
    case 'danger':
    case 'error': return { ...toneColors(palette, 'danger'), dot: palette.dangerText };
    case 'info': return { ...toneColors(palette, 'info'), dot: palette.infoText };
    // The brand variant stays neutral; crimson appears only as a small dot (the brand mark).
    case 'brand': return { text: palette.textPrimary, bg: palette.surfaceElevated, border: palette.surfaceBorderStrong, dot: palette.primary };
    default: return { text: palette.textSecondary, bg: palette.surfaceElevated, border: palette.surfaceBorderStrong, dot: palette.textMuted };
  }
}

/**
 * `text` is drawn on `bg` (the button fill, or the surface the button sits on for outline and ghost).
 * `edge` is the outline that identifies the control and must reach 3:1 against the surface it sits on.
 */
export function buttonColors(palette: HotPalette, variant: ButtonVariant) {
  switch (variant) {
    case 'primary': return { text: palette.onPrimary, bg: palette.primary, edge: palette.primary, spinner: palette.onPrimary };
    case 'danger': return { text: palette.onPrimary, bg: palette.dangerFill, edge: palette.dangerFill, spinner: palette.onPrimary };
    case 'secondary': return { text: palette.textPrimary, bg: palette.surfaceElevated, edge: palette.controlBorder, spinner: palette.accent };
    case 'outline': return { text: palette.textPrimary, bg: palette.surface, edge: palette.controlBorder, spinner: palette.accent };
    default: return { text: palette.accent, bg: palette.surface, edge: palette.surface, spinner: palette.accent };
  }
}
