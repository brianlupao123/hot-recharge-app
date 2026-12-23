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
          <Badge variant="success" dot style={styles.statusBadge}>
            Service is running
          </Badge>

          <Text style={styles.headline}>
            Instant Electricity & Airtime.{'\n'}Zero Delays.
          </Text>

          <Text style={styles.subtitle}>
            Recharge ZETDC prepaid meters, purchase multi-carrier mobile airtime, and safeguard your
            20-digit tokens in an encrypted offline vault engineered to survive network blackouts.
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
            {['20-second delivery', 'Offline token vault', 'EcoCash and OneMoney'].map(item => (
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
              <Text style={styles.previewTitle}>Live Recharge Flow</Text>
              <Badge variant="success">VERIFIED</Badge>
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.accent }]}>
                <Text style={styles.stepNumber}>1</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Meter Lookup & Name Query</Text>
                <Text style={styles.stepSub}>Stand 448 Fairview · Verified</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.secondary }]}>
                <Text style={styles.stepNumber}>2</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Lifeline Tariff Calculation</Text>
                <Text style={styles.stepSub}>Subsidised domestic tier applied</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={styles.stepItem}>
              <View style={[styles.stepBullet, { backgroundColor: palette.zesaGreen }]}>
                <Text style={styles.stepNumber}>3</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={styles.stepTitle}>Mobile Money Settlement</Text>
                <Text style={styles.stepSub}>EcoCash USD $20.00</Text>
              </View>
              <Icon name="check" size={18} color={palette.successText} strokeWidth={3} />
            </View>

            <View style={[styles.stepItem, styles.stepHighlight]}>
              <View style={[styles.stepBullet, { backgroundColor: palette.primary }]}>
                <Text style={[styles.stepNumber, { color: palette.onPrimary }]}>4</Text>
              </View>
              <View style={styles.stepContent}>
                <Text style={[styles.stepTitle, { color: palette.hotGold }]}>20-Digit Token Delivered</Text>
                <Text style={styles.tokenCode}>4920 · 8371 · 9024 · 1823 · 4901</Text>
                <Text style={styles.stepSub}>Stored in Offline Vault</Text>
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
