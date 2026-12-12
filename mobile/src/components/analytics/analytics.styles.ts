import { useMemo } from 'react';
import { useHotTheme } from '../../context/ThemeContext';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { StyleSheet } from 'react-native';
import { Tokens } from '../../theme/tokens';

const createAnalyticsStyles = (palette: HotPalette) => StyleSheet.create({
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.md,
    marginBottom: Tokens.spacing.lg
  },
  sectionCard: {
    marginBottom: Tokens.spacing.lg
  },
  barWrap: {
    marginBottom: Tokens.spacing.md
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6
  },
  barLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textPrimary
  },
  barVal: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textSecondary
  },
  track: {
    height: 6,
    backgroundColor: palette.surfaceElevated,
    borderRadius: 3,
    overflow: 'hidden'
  },
  fill: {
    height: '100%',
    borderRadius: 3
  },
  invoiceHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Tokens.spacing.sm
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary
  },
  tokenPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.xs,
    marginBottom: Tokens.spacing.sm
  },
  tokenPill: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.border
  },
  tokenPillActive: {
    borderColor: palette.hotGold,
    backgroundColor: 'rgba(245, 166, 35, 0.15)'
  },
  tokenPillText: {
    fontSize: 11,
    color: palette.textSecondary
  },
  tokenPillTextActive: {
    color: palette.hotGold,
    fontWeight: '700'
  },
  taxInvoiceCard: {
    borderColor: 'rgba(245, 166, 35, 0.35)',
    backgroundColor: '#0A0C10',
    borderWidth: 1.5
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start'
  },
  invoiceCompany: {
    fontSize: 13,
    fontWeight: '800',
    color: palette.textPrimary,
    letterSpacing: 0.5
  },
  invoiceTaxTag: {
    fontSize: 10,
    fontWeight: '900',
    color: palette.hotGold,
    letterSpacing: 1,
    marginTop: 2
  },
  invoiceRef: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: palette.textMuted
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    marginVertical: Tokens.spacing.sm
  },
  shareInvoiceBtn: {
    marginTop: Tokens.spacing.md
  }
});

export function useAnalyticsStyles() {
  const { colors } = useHotTheme();
  return useMemo(() => createAnalyticsStyles(colors), [colors]);
}
