import { useMemo } from 'react';
import { useHotTheme } from '../../context/ThemeContext';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { StyleSheet } from 'react-native';
import { Tokens } from '../../theme/tokens';

const createAirtimeStyles = (palette: HotPalette) => StyleSheet.create({
  tabsBox: {
    marginBottom: Tokens.spacing.lg
  },
  sectionCard: {
    marginBottom: Tokens.spacing.lg
  },
  cardHeaderBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  carrierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.xs,
    marginTop: Tokens.spacing.xs
  },
  carrierDot: {
    width: 8,
    height: 8,
    borderRadius: 4
  },
  carrierText: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.xs,
    marginTop: Tokens.spacing.xs
  },
  amountChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: Tokens.radii.full,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.border
  },
  amountChipActive: {
    borderColor: palette.accent,
    borderWidth: 2,
    backgroundColor: palette.accentSubtle
  },
  amountChipText: {
    fontSize: 14,
    color: palette.textSecondary,
    fontWeight: '600'
  },
  amountChipTextActive: {
    color: palette.accent,
    fontWeight: '800'
  },
  bundleItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Tokens.spacing.md,
    borderRadius: Tokens.radii.md,
    backgroundColor: palette.surfaceElevated,
    borderWidth: 1,
    borderColor: palette.border,
    marginBottom: Tokens.spacing.sm
  },
  bundleItemActive: {
    borderColor: palette.accent,
    borderWidth: 2,
    backgroundColor: palette.accentSubtle
  },
  bundleName: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textPrimary
  },
  bundleNameActive: {
    color: palette.accent
  },
  bundleValidity: {
    fontSize: 14,
    color: palette.textSecondary,
    marginTop: 2
  },
  bundlePrice: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.textPrimary,
    marginBottom: 2
  },
  bundlePriceActive: {
    color: palette.hotGold
  }
});

export function useAirtimeStyles() {
  const { colors } = useHotTheme();
  return useMemo(() => createAirtimeStyles(colors), [colors]);
}
