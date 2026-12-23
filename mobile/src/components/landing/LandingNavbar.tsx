import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import { ThemeToggle } from '../ThemeToggle';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Container, Button, Icon } from '../ui';
import { Tokens } from '../../theme/tokens';
import { useResponsive } from '../../hooks/useResponsive';

interface LandingNavbarProps {
  onSignInPress: () => void;
  onGetStartedPress: () => void;
  onNavLinkPress: () => void;
  onDownloadApkPress?: () => void;
}

export function LandingNavbar({
  onSignInPress,
  onGetStartedPress,
  onNavLinkPress,
  onDownloadApkPress
}: LandingNavbarProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { isWide } = useResponsive();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.navWrapper, { paddingTop: Math.max(insets.top + 10, 14) }]}>
      <Container style={styles.navContainer}>
        {/* Brand Mark */}
        <View style={styles.brandGroup}>
          <View style={styles.brandBadge}>
            <Icon name="zap" size={18} color={palette.onPrimary} />
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.brandName} numberOfLines={1}>
              HOT<Text style={{ color: palette.textPrimary }}>recharge</Text>
            </Text>
            {isWide && <Text style={styles.brandSubtitle}>Utility & Airtime Engine</Text>}
          </View>
        </View>

        {/* Desktop Navigation Links */}
        {isWide && (
          <View style={styles.navLinks}>
            <TouchableOpacity onPress={onNavLinkPress}>
              <Text style={styles.linkText}>ZETDC Electricity</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onNavLinkPress}>
              <Text style={styles.linkText}>Airtime & Bundles</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onNavLinkPress}>
              <Text style={styles.linkText}>TelOne & Nyaradzo</Text>
            </TouchableOpacity>
            {onDownloadApkPress && (
              <TouchableOpacity onPress={onDownloadApkPress} style={styles.apkNavPill}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Icon name="qr" size={18} color={palette.successText} />
                  <Text style={styles.apkNavText}>Android app QR</Text>
                </View>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionGroup}>
          <ThemeToggle compact />
          <Button variant="outline" size="sm" onPress={onSignInPress}>
            Sign In
          </Button>
          {isWide ? (
            <Button variant="secondary" size="sm" onPress={onGetStartedPress}>
              Get Started
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onPress={onGetStartedPress}>
              Register
            </Button>
          )}
        </View>
      </Container>
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  navWrapper: {
    backgroundColor: palette.surfaceElevated,
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder,
    paddingBottom: 12
  },
  navContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap'
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandIcon: {
    fontSize: 17
  },
  brandName: {
    fontSize: 17,
    fontWeight: '900',
    color: palette.hotRed, // logotype: the one place brand crimson is used as text
    letterSpacing: 0.3
  },
  brandSubtitle: {
    fontSize: Tokens.typography.caption.fontSize,
    color: palette.textSecondary,
    fontWeight: '500'
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.lg
  },
  linkText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.body.fontSize,
    fontWeight: '600'
  },
  apkNavPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: palette.zesaGreenSubtle,
    borderWidth: 1,
    borderColor: palette.zesaGreen
  },
  apkNavText: {
    color: palette.successText,
    fontSize: 14,
    fontWeight: '800'
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0
  }
});
