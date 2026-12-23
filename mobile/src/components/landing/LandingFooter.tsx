import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Container } from '../ui';
import { Tokens } from '../../theme/tokens';
import { useResponsive } from '../../hooks/useResponsive';

export function LandingFooter() {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { isWide } = useResponsive();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.footerWrapper, { paddingBottom: Math.max(insets.bottom + 28, Tokens.spacing.xxl) }]}>
      <Container style={[styles.footerContainer, isWide ? styles.footerRow : styles.footerCol]}>
        <View style={styles.brandCol}>
          <Text style={styles.brandTitle}>
            HOT<Text style={{ color: palette.textPrimary }}>recharge</Text>
          </Text>
          <Text style={styles.brandSub}>
            Electricity, airtime and bill payments for Zimbabwe
          </Text>
        </View>

        <View style={styles.metaCol}>
          <Text style={styles.metaText}>Need help? Contact support from the Settings screen after you sign in.</Text>
          <Text style={styles.copyText}>© {new Date().getFullYear()} HOT Recharge. All rights reserved.</Text>
        </View>
      </Container>
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  footerWrapper: {
    paddingVertical: Tokens.spacing.xxl,
    borderTopWidth: 1,
    borderTopColor: palette.surfaceBorder,
    backgroundColor: palette.surface
  },
  footerContainer: {
    justifyContent: 'space-between',
    gap: Tokens.spacing.lg
  },
  footerRow: {
    flexDirection: 'row'
  },
  footerCol: {
    flexDirection: 'column'
  },
  brandCol: {
    maxWidth: 420
  },
  brandTitle: {
    fontSize: Tokens.typography.h3.fontSize,
    fontWeight: '900',
    color: palette.hotRed, // logotype
    marginBottom: Tokens.spacing.xs
  },
  brandSub: {
    color: palette.textMuted,
    fontSize: Tokens.typography.caption.fontSize,
    lineHeight: 18
  },
  metaCol: {
    gap: Tokens.spacing.xs
  },
  metaText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.caption.fontSize
  },
  copyText: {
    color: palette.textMuted,
    fontSize: 14,
    marginTop: Tokens.spacing.xs
  }
});
