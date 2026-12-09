import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Container, Button } from '../ui';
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
  const { isWide } = useResponsive();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.navWrapper, { paddingTop: Math.max(insets.top + 10, 14) }]}>
      <Container style={styles.navContainer}>
        {/* Brand Mark */}
        <View style={styles.brandGroup}>
          <View style={styles.brandBadge}>
            <Text style={styles.brandIcon}>⚡</Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.brandName} numberOfLines={1}>
              HOT<Text style={{ color: Tokens.colors.textPrimary }}>recharge</Text>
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
                <Text style={styles.apkNavText}>📲 Android APK QR</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Action Buttons */}
        <View style={styles.actionGroup}>
          <Button variant="outline" size="sm" onPress={onSignInPress}>
            Sign In
          </Button>
          {isWide ? (
            <Button variant="primary" size="sm" onPress={onGetStartedPress}>
              Get Started
            </Button>
          ) : (
            <Button variant="primary" size="sm" onPress={onGetStartedPress}>
              Register
            </Button>
          )}
        </View>
      </Container>
    </View>
  );
}

const styles = StyleSheet.create({
  navWrapper: {
    backgroundColor: '#090D16',
    borderBottomWidth: 1,
    borderBottomColor: Tokens.colors.surfaceBorder,
    paddingBottom: 12
  },
  navContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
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
    backgroundColor: Tokens.colors.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  brandIcon: {
    fontSize: 17
  },
  brandName: {
    fontSize: 17,
    fontWeight: '900',
    color: Tokens.colors.primary,
    letterSpacing: 0.3
  },
  brandSubtitle: {
    fontSize: Tokens.typography.caption.fontSize,
    color: Tokens.colors.textSecondary,
    fontWeight: '500'
  },
  navLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.lg
  },
  linkText: {
    color: Tokens.colors.textSecondary,
    fontSize: Tokens.typography.body.fontSize,
    fontWeight: '600'
  },
  apkNavPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)'
  },
  apkNavText: {
    color: '#34D399',
    fontSize: 12,
    fontWeight: '800'
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0
  }
});
