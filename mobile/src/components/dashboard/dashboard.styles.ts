import { useMemo } from 'react';
import { useHotTheme } from '../../context/ThemeContext';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { StyleSheet } from 'react-native';
import { Tokens } from '../../theme/tokens';
import { Colors } from '../../theme/theme';

const createDashboardStyles = (palette: HotPalette) => StyleSheet.create({
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.md,
    paddingTop: 4
  },
  headerBrand: {
    flex: 1,
    minWidth: 160
  },
  appName: {
    fontSize: 22,
    fontWeight: '900',
    color: palette.hotRed,
    letterSpacing: -0.5
  },
  appSub: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: 2
  },
  currencyToggle: {
    backgroundColor: palette.surfaceElevated,
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: Tokens.radii.full,
    borderWidth: 1,
    borderColor: palette.controlBorder
  },
  currencyToggleText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: '700'
  },
  balanceCard: {
    backgroundColor: palette.surface,
    borderWidth: 1.5,
    borderColor: palette.border,
    borderRadius: Tokens.radii.lg,
    marginBottom: Tokens.spacing.lg
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  balanceLabel: {
    fontSize: 14,
    color: palette.textSecondary,
    fontWeight: '600'
  },
  balanceAmount: {
    fontSize: 28,
    fontWeight: '900',
    color: palette.textPrimary,
    marginTop: 4
  },
  currencyCode: {
    fontSize: 14,
    color: palette.hotGold,
    fontWeight: '700'
  },
  balanceMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: palette.surfaceBorder
  },
  balanceMeta: {
    fontSize: 14,
    color: palette.textMuted
  },
  balanceNetwork: {
    fontSize: 14,
    color: palette.zesaGreen,
    fontWeight: '600'
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.textPrimary,
    marginBottom: 10,
    marginTop: 8
  },
  tilesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.lg
  },
  tile: {
    flex: 1,
    minWidth: 140,
    minHeight: 48,
    backgroundColor: palette.surface,
    borderColor: palette.surfaceBorderStrong,
    borderWidth: 1,
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.md
  },
  tileEmoji: {
    fontSize: 24,
    marginBottom: 6
  },
  tileTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.textPrimary
  },
  tileSubtitle: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: 2
  },
  enterpriseRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.lg
  },
  entCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: palette.surfaceElevated,
    borderColor: palette.surfaceBorderStrong,
    borderWidth: 1,
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.md
  },
  entEmoji: {
    fontSize: 20,
    marginBottom: 4
  },
  entTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary
  },
  entSub: {
    fontSize: 14,
    color: palette.textMuted,
    marginTop: 2
  },
  favoritesRow: {
    flexDirection: 'row',
    marginBottom: Tokens.spacing.lg
  },
  chip: {
    marginRight: 8,
    backgroundColor: palette.surfaceElevated
  },
  recentHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.hotGold
  },
  txCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: Tokens.radii.md,
    marginBottom: Tokens.spacing.xs
  },
  txRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  txTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary
  },
  txTarget: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: 2
  },
  txToken: {
    fontSize: 14,
    color: palette.hotGold,
    fontFamily: 'monospace',
    marginTop: 2
  },
  txAmount: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.textPrimary
  },
  txKwh: {
    fontSize: 14,
    color: palette.zesaGreen,
    fontWeight: '700',
    marginTop: 2
  }
});

export function useDashboardStyles() {
  const { colors } = useHotTheme();
  return useMemo(() => createDashboardStyles(colors), [colors]);
}
