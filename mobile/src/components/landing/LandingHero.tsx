import { useMemo } from 'react';
import type { HotPalette } from '../../theme/sunlightVendorTheme';
import { useHotTheme } from '../../context/ThemeContext';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Container, Button, Badge, Icon } from '../ui';
import { Tokens } from '../../theme/tokens';
import { useResponsive } from '../../hooks/useResponsive';

interface LandingHeroProps {
  onSignInPress: () => void;
  onSignUpPress: () => void;
  onDownloadApkPress?: () => void;
}

export function LandingHero({ onSignInPress, onSignUpPress, onDownloadApkPress }: LandingHeroProps) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { isWide } = useResponsive();

  return (
    <View style={styles.heroWrapper}>
      <Container style={[styles.heroContainer, isWide ? styles.heroRow : styles.heroCol]}>
        {/* Left Column: Headlines & Call to Actions */}
        <View style={[styles.heroLeft, isWide && styles.flexHeroLeft]}>
          <Badge variant="info" dot style={styles.statusBadge}>
            Made for Zimbabwe
          </Badge>

          <Text style={styles.headline}>
            Electricity, airtime{'\n'}and bills from your phone.
          </Text>

          <Text style={styles.subtitle}>
            Buy ZETDC prepaid electricity and airtime, pay TelOne and Nyaradzo, and keep your 20-digit
            tokens and receipts in an offline vault on your phone.
          </Text>

          <View style={styles.ctaGroup}>
            <Button variant="primary" size="md" onPress={onSignInPress}>
              Sign In to Account
            </Button>
            <Button variant="outline" size="md" onPress={onSignUpPress}>
              Create Account
            </Button>
            {onDownloadApkPress && (
              <Button variant="secondary" size="md" iconName="qr" onPress={onDownloadApkPress}>
                Scan QR for Android APK
              </Button>
            )}
          </View>

          <View style={styles.trustBadges}>
            {['Check the meter before you pay', 'Offline token vault', 'USD and ZiG wallet balances'].map(item => (
              <View key={item} style={styles.trustRow}>
                <Icon name="check" size={16} color={palette.successText} strokeWidth={3} />
                <Text style={styles.trustItem}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Right Column: Live Flow Visual Card */}
        <View style={[styles.heroRight, isWide && styles.flexHeroRight]}>
          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>Example purchase</Text>
              <Badge variant="info">EXAMPLE</Badge>
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.accent }]}>
                <Text style={styles.stepNumber}>1</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Check the meter</Text>
                <Text style={styles.stepSub}>The name on the meter is shown first</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.secondary }]}>
                <Text style={styles.stepNumber}>2</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>See your units</Text>
                <Text style={styles.stepSub}>The estimate uses the subsidised first band</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.zesaGreen }]}>
                <Text style={styles.stepNumber}>3</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Confirm and pay</Text>
                <Text style={styles.stepSub}>Example: $20.00 from your wallet</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={[styles.stepItem, styles.stepHighlight]}>
              <View style={[styles.stepBullet, { backgroundColor: palette.primary }]}>
                <Text style={[styles.stepNumber, { color: palette.onPrimary }]}>4</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={[styles.stepTitle, { color: palette.hotGold }]}>20-digit token saved</Text>
                <Text style={styles.tokenCode}>XXXX · XXXX · XXXX · XXXX · XXXX</Text>
                <Text style={styles.stepSub}>Example token, kept in your Vault</Text>
              </View>
            </View>
          </View>
        </View>
      </Container>
    </View>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  heroWrapper: {
    backgroundColor: palette.surface,
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder,
    paddingVertical: Tokens.spacing.xxl
  },
  heroContainer: {
    gap: Tokens.spacing.xl
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  heroCol: {
    flexDirection: 'column'
  },
  heroLeft: {
    justifyContent: 'center'
  },
  flexHeroLeft: {
    flex: 1.15
  },
  flexHeroRight: {
    flex: 0.85
  },
  statusBadge: {
    marginBottom: Tokens.spacing.md
  },
  headline: {
    fontSize: Tokens.typography.h1.fontSize,
    fontWeight: Tokens.typography.h1.fontWeight,
    lineHeight: Tokens.typography.h1.lineHeight,
    color: palette.textPrimary,
    letterSpacing: Tokens.typography.h1.letterSpacing,
    marginBottom: Tokens.spacing.md
  },
  subtitle: {
    fontSize: Tokens.typography.body.fontSize,
    lineHeight: Tokens.typography.body.lineHeight,
    color: palette.textSecondary,
    marginBottom: Tokens.spacing.lg,
    maxWidth: 580
  },
  ctaGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.lg
  },
  trustBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Tokens.spacing.md
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  trustItem: {
    fontSize: Tokens.typography.caption.fontSize,
    color: palette.textMuted,
    fontWeight: '600'
  },

  // Preview Card
  heroRight: {
    width: '100%'
  },
  previewCard: {
    backgroundColor: palette.surface,
    borderRadius: Tokens.radii.lg,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    padding: Tokens.spacing.lg,
    ...Tokens.shadows.card
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder,
    paddingBottom: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.md
  },
  previewTitle: {
    color: palette.textPrimary,
    fontSize: Tokens.typography.h4.fontSize,
    fontWeight: Tokens.typography.h4.fontWeight
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    paddingVertical: Tokens.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: palette.surfaceBorder
  },
  stepHighlight: {
    borderBottomWidth: 0,
    backgroundColor: palette.primarySubtle,
    borderRadius: Tokens.radii.sm,
    padding: Tokens.spacing.sm,
    marginTop: Tokens.spacing.xs
  },
  stepBullet: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center'
  },
  stepNumber: {
    color: palette.textInverse,
    fontSize: 14,
    fontWeight: '800'
  },
  stepContent: {
    flex: 1
  },
  stepTitle: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: '700'
  },
  stepSub: {
    color: palette.textSecondary,
    fontSize: 14,
    marginTop: 2
  },
  stepCheck: {
    color: palette.zesaGreen,
    fontWeight: '800',
    fontSize: 14
  },
  tokenCode: {
    color: palette.hotGold,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
    marginVertical: 2
  }
});
