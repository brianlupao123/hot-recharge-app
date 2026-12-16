import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import { AuthBackdrop } from '../components/AuthBackdrop';
import { HelperBanner } from '../components/ui/HelperBanner';
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity
} from 'react-native';
import {
  Container,
  Card,
  Tabs,
  Input,
  Button,
  Badge,
  KeyboardSafeScroll
} from '../components/ui';
import { Tokens } from '../theme/tokens';
import { useResponsive } from '../hooks/useResponsive';
import { useAuthViewModel } from '../viewmodels/useAuthViewModel';

export default function LoginScreen({ navigation, route }: any) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { isWide } = useResponsive();
  const vm = useAuthViewModel(route?.params?.initialTab, () => navigation.replace('MainTabs'));

  const brandPanel = (
    <View style={[styles.brandPanel, isWide && styles.flexBrandPanel]}>
      <View>
        <View style={styles.brandRow}>
          <View style={styles.brandIconBox}>
            <Text style={styles.brandIcon}>⚡</Text>
          </View>
          <Text style={styles.brandTitle}>
            HOT<Text style={{ color: palette.textPrimary }}>recharge</Text>
          </Text>
        </View>

        <Text style={styles.panelHeading}>
          {vm.activeTab === 'signin'
            ? 'Welcome back to your utility account.'
            : 'Join Zimbabwe’s resilient recharge network.'}
        </Text>

        <Text style={styles.panelSubtitle}>
          Manage ZETDC electricity, Product #100 pinless airtime, TelOne, Nyaradzo, and 4 regulatory
          StockAccounts with offline vault security.
        </Text>

        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>⚡</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>Direct HOT V3 Gateway</Text>
              <Text style={styles.featureDesc}>30-min JWT refresh, 20-digit tokens & 16-digit PINs</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>🔒</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>4 Regulatory StockAccounts</Text>
              <Text style={styles.featureDesc}>ZiG, ZiG Utility, USD & USD Utility (IMTT / 0% VAT)</Text>
            </View>
          </View>

          <View style={styles.featureItem}>
            <Text style={styles.featureEmoji}>📱</Text>
            <View style={styles.featureText}>
              <Text style={styles.featureTitle}>All Carriers & Utilities</Text>
              <Text style={styles.featureDesc}>Econet, NetOne, Telecel, TelOne, ZESA & Nyaradzo</Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.panelFooter}>
        <Badge variant="brand">HOT Recharge V3 API Certified • MVVM</Badge>
      </View>
    </View>
  );

  const formPanel = (
    <View style={[styles.formPanel, isWide && styles.flexFormPanel]}>
      <Card elevated style={styles.authCard}>
        <Tabs
          tabs={[
            { id: 'signin', label: 'Sign In' },
            { id: 'signup', label: 'Create Account' }
          ]}
          activeTab={vm.activeTab}
          onTabChange={(id) => vm.setActiveTab(id as any)}
        />

        {vm.activeTab === 'signin' ? (
          <View style={styles.formContainer}>
            <Card.Title>Sign in to your account</Card.Title>
            <Card.Description>Enter your mobile number or email and 4-digit security PIN.</Card.Description>

            <View style={styles.inputsBlock}>
              <Input
                label="Mobile Phone or Email"
                required
                error={vm.signInProblem("identifier")}
                helperText="Use your registered mobile number or email address."
                placeholder="e.g. 0784529134 or lupaob@africau.edu"
                value={vm.signInIdentifier}
                onChangeText={vm.setSignInIdentifier}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Input
                label="Security PIN"
                required
                error={vm.signInProblem("pin")}
                helperText="Use the PIN for your account."
                placeholder="••••"
                value={vm.signInPin}
                onChangeText={vm.setSignInPin}
                keyboardType="numeric"
                maxLength={12}
                isPassword

              />

              <Button
                variant="primary"
                size="lg"
                loading={vm.signInLoading}
                onPress={vm.handleSignIn}
                fullWidth
              >
                Sign In
              </Button>

              <Button
                variant="secondary"
                size="md"
                onPress={vm.handleBiometricUnlock}
                fullWidth
              >
                🔐 Biometric Instant Unlock
              </Button>
              {vm.signInError ? <Text accessibilityRole="alert" style={styles.globalError}>{vm.signInError}</Text> : null}
            </View>
          </View>
        ) : (
          <View style={styles.formContainer}>
            <Card.Title>Create HOT Recharge Account</Card.Title>
            <Card.Description>Aligned with hot.co.zw/register onboarding, WAF bot guard, and rate limits.</Card.Description>

            <View style={styles.inputsBlock}>
              <Text style={styles.fieldLabel}>Account Type</Text>
              <View style={styles.chipRow}>
                {(['Individuals', 'Retail', 'Corporates', 'API Users'] as const).map((type) => (
                  <TouchableOpacity
                    key={type}
                    onPress={() => vm.setAccountType(type)}
                    style={[styles.chip, vm.accountType === type && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, vm.accountType === type && styles.chipTextActive]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <HelperBanner>Individuals are personal accounts. Retail is for shops and vendors. Corporates is for organisations. API Users is for system integrations.</HelperBanner>
              <Input
                label="Account Name (Full Name / Business)"
                required
                error={vm.signUpProblem("name")}
                helperText="Enter your personal or registered business name."
                placeholder="e.g. Brian Lupao"
                value={vm.signUpName}
                onChangeText={vm.setSignUpName}
              />

              <Input
                label="National ID"
                required
                error={vm.signUpProblem("nationalId")}
                helperText="Format 63-2019482-F-42."
                placeholder="e.g. 63-2019482-F-42"
                value={vm.nationalId}
                onChangeText={vm.setNationalId}
                autoCapitalize="characters"
              />

              <Input
                label="Mobile Phone Number"
                required
                error={vm.signUpProblem("phone")}
                helperText="Enter a Zimbabwean mobile number."
                placeholder="e.g. 0784529134"
                value={vm.signUpPhone}
                onChangeText={vm.setSignUpPhone}
                keyboardType="phone-pad"
              />

              <Input
                label="Email Address"
                required
                error={vm.signUpProblem("email")}
                helperText="Use an email address you can access."
                placeholder="e.g. lupaobrian98@gmail.com"
                value={vm.signUpEmail}
                onChangeText={vm.setSignUpEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <Text style={styles.fieldLabel}>Referred By</Text>
              <View style={styles.chipRow}>
                {['CSZ Hackathon', 'Friend', 'Social Media', 'Search'].map((refOpt) => (
                  <TouchableOpacity
                    key={refOpt}
                    onPress={() => vm.setReferredBy(refOpt)}
                    style={[styles.chip, vm.referredBy === refOpt && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, vm.referredBy === refOpt && styles.chipTextActive]}>
                      {refOpt}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.pinRow}>
                <View style={styles.pinCol}>
                  <Input
                    label="Security PIN"
                required
                error={vm.signUpProblem("pin")}
                helperText="Use 4 to 12 digits."
                    placeholder="••••"
                    value={vm.signUpPin}
                    onChangeText={vm.setSignUpPin}
                    keyboardType="numeric"
                    maxLength={12}
                    isPassword
                  />
                </View>
                <View style={styles.pinCol}>
                  <Input
                    label="Confirm PIN"
                required
                error={vm.signUpProblem("confirmation")}
                helperText="Re-enter your chosen PIN."
                    placeholder="••••"
                    value={vm.signUpConfirmPin}
                    onChangeText={vm.setSignUpConfirmPin}
                    keyboardType="numeric"
                    maxLength={12}
                    isPassword
                  />
                </View>
              </View>

              <Input
                label="Human verification · What is 4 + 3?"
                required
                error={vm.signUpProblem("captcha")}
                helperText="Answer the arithmetic question to continue."
                placeholder="Enter your answer"
                value={vm.captchaInput}
                onChangeText={vm.setCaptchaInput}
                keyboardType="numeric"
              />

              <TouchableOpacity style={styles.termsRow} onPress={vm.toggleTerms}>
                <Text style={styles.termsText}>
                  {vm.termsAccepted ? '☑' : '☐'} I accept the HOT Recharge Terms & Privacy Policy
                </Text>
              </TouchableOpacity>

              {vm.signUpProblem('terms') ? <Text accessibilityRole="alert" style={styles.globalError}>{vm.signUpProblem('terms')}</Text> : null}
              {vm.signUpError ? <Text style={styles.globalError}>{vm.signUpError}</Text> : null}

              <Button
                variant="primary"
                size="lg"
                loading={vm.signUpLoading}
                onPress={vm.handleSignUp}
                fullWidth
              >
                Create Account
              </Button>

              <TouchableOpacity style={styles.switchLink} onPress={() => vm.setActiveTab('signin')}>
                <Text style={styles.switchText}>
                  Already have an account?{' '}
                  <Text style={{ color: palette.primary, fontWeight: '700' }}>Sign In</Text>
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </Card>
    </View>
  );

  return (
    <KeyboardSafeScroll
      includeTopInset
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
    >
      <AuthBackdrop />
      <Container>
        {/* Top Mobile Bar — Safely Padded Below Status Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backLink} onPress={() => navigation.navigate('Landing')}>
            <Text style={styles.backLinkText}>← Home</Text>
          </TouchableOpacity>
          {!isWide && (
            <View style={styles.mobileBrandCompact}>
              <Text style={styles.mobileBrandText}>
                ⚡ HOT<Text style={{ color: '#FFF' }}>recharge</Text>
              </Text>
            </View>
          )}
        </View>

        {/* On phones (!isWide), put the Form Card FIRST so inputs sit above the keyboard! */}
        <View style={[styles.splitLayout, isWide ? styles.splitRow : styles.splitCol]}>
          {isWide ? (
            <>
              {brandPanel}
              {formPanel}
            </>
          ) : (
            <>
              {formPanel}
              {brandPanel}
            </>
          )}
        </View>
      </Container>
    </KeyboardSafeScroll>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.canvas
  },
  scrollContent: {
    paddingBottom: Tokens.spacing.xxl
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Tokens.spacing.md
  },
  backLink: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Tokens.radii.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  backLinkText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.caption.fontSize,
    fontWeight: '700'
  },
  mobileBrandCompact: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(229, 25, 55, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 25, 55, 0.35)'
  },
  mobileBrandText: {
    color: palette.primary,
    fontSize: 13,
    fontWeight: '900'
  },
  splitLayout: {
    gap: Tokens.spacing.lg
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'stretch'
  },
  splitCol: {
    flexDirection: 'column'
  },
  brandPanel: {
    backgroundColor: palette.surface,
    borderRadius: Tokens.radii.lg,
    borderWidth: 1,
    borderColor: palette.surfaceBorderStrong,
    padding: Tokens.spacing.lg,
    justifyContent: 'space-between'
  },
  flexBrandPanel: {
    flex: 1.05
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    marginBottom: Tokens.spacing.md
  },
  brandIconBox: {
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
  brandTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: palette.primary,
    letterSpacing: 0.4
  },
  panelHeading: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
    color: palette.textPrimary,
    marginBottom: Tokens.spacing.xs
  },
  panelSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: palette.textSecondary,
    marginBottom: Tokens.spacing.md
  },
  featureList: {
    gap: Tokens.spacing.sm
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Tokens.spacing.sm,
    backgroundColor: palette.surfaceElevated,
    borderRadius: Tokens.radii.md,
    padding: Tokens.spacing.sm,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  featureEmoji: {
    fontSize: 18
  },
  featureText: {
    flex: 1
  },
  featureTitle: {
    color: palette.textPrimary,
    fontSize: 13,
    fontWeight: '700'
  },
  featureDesc: {
    color: palette.textSecondary,
    fontSize: 11,
    marginTop: 2
  },
  panelFooter: {
    marginTop: Tokens.spacing.md,
    paddingTop: Tokens.spacing.sm,
    borderTopWidth: 1,
    borderTopColor: palette.surfaceBorder
  },
  formPanel: {
    justifyContent: 'center'
  },
  flexFormPanel: {
    flex: 0.95
  },
  authCard: {
    padding: Tokens.spacing.lg
  },
  formContainer: {
    gap: Tokens.spacing.xs
  },
  inputsBlock: {
    marginTop: Tokens.spacing.sm,
    gap: Tokens.spacing.xs
  },
  pinRow: {
    flexDirection: 'row',
    gap: Tokens.spacing.sm
  },
  pinCol: {
    flex: 1
  },
  globalError: {
    color: palette.alertRed,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: Tokens.spacing.sm
  },
  switchLink: {
    alignItems: 'center',
    paddingVertical: Tokens.spacing.sm,
    marginTop: Tokens.spacing.xs
  },
  switchText: {
    color: palette.textSecondary,
    fontSize: Tokens.typography.caption.fontSize
  },
  fieldLabel: {
    color: palette.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 4
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.surfaceBorder
  },
  chipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary
  },
  chipText: {
    color: palette.textSecondary,
    fontSize: 11,
    fontWeight: '600'
  },
  chipTextActive: {
    color: palette.textInverse,
    fontWeight: '800'
  },
  termsRow: {
    paddingVertical: 8
  },
  termsText: {
    color: palette.textSecondary,
    fontSize: 12,
    fontWeight: '600'
  }
});
